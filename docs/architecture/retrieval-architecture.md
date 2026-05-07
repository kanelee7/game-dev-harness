# Retrieval Architecture

## Design Philosophy

The retrieval layer is a composable query engine, not a monolithic search pipeline. Each query mode is a separately addressable primitive. The natural language orchestrator selects and combines them based on detected intent.

Every query response exposes its provenance chain — not just the answer, but which decision events were used, their epistemic confidence, and what artifacts evidence them. The provenance chain is the authority layer. Generated text is a presentation of the chain, not a source of truth.

**The system must be able to say "I found nothing."**

A provenance system that speculates when it has no canonical evidence is worse than useless — it generates false institutional memory. Provenance gap disclosure is first-class behavior, not an error case.

---

## Four Query Modes

### Mode 1: Lookup (structured filter)

Backing mechanism: SQL against `decision_events` with structured predicates.

Use when: the user knows what they're looking for — a specific system, date range, trigger type, actor, or event ID.

No LLM involvement. Fast. Returns a filtered, ordered list of canonical decision events.

Example intents:
- "Show all balance decisions from Q1 2024"
- "What decisions were made by [actor] on [system]?"
- "Find all incident-driven decisions in the last 3 months"
- "Show decisions that mention the economy system"

Filters applicable: `trigger_type`, `event_at` range, `affected_systems` (JSONB containment), actor (confirmed_by / canonized_by), `epistemic_state`, lineage edge type.

---

### Mode 2: Semantic Search (vector similarity)

Backing mechanism: pgvector cosine similarity against decision event summary embeddings. State-filtered post-retrieval.

Use when: the user is searching by concept, situation, or analogy rather than exact metadata.

Example intents:
- "Find decisions similar to this balance situation"
- "What have we done before when player retention was dropping?"
- "Are there prior decisions relevant to this incident?"

State filter applied after vector retrieval (not at embedding time):

| State | Behavior in semantic search |
|---|---|
| `canonical` + `active` | Primary results, full weight |
| `canonical` + `superseded` | Included but labeled "superseded [date]" |
| `canonical` + `retracted` | Excluded |
| `canonical` + `contested` | Included, labeled "disputed" |
| `reviewed` (not canonical) | Excluded |
| `draft`, `raw`, `rejected` | Excluded |

Embeddings are created only for confirmed decision event summaries — unconfirmed candidates are never embedded. This eliminates the need for runtime filtering of unreviewed AI drafts.

---

### Mode 3: Lineage Traversal (recursive CTE)

Backing mechanism: recursive SQL over `lineage_edges`.

Use when: the user wants to trace history, understand what led to a decision, or follow a supersession chain.

Two traversal directions:

**Backward traversal** (following `precedes` and `responds_to` edges backward from a known event): answers "what led to this decision?"

**Forward traversal** (following `supersedes` edges forward from a known event): answers "what replaced this decision?"

Example intents:
- "What decisions led to the current state of weapon balance?"
- "Trace the history of the economy system"
- "What did this rollback replace?"
- "Show me the full supersession chain for this decision"

Confidence-filtered: edges with confidence below 0.4 are excluded from standard lineage traversal. They appear only in investigation mode.

---

### Mode 4: Temporal Reconstruction

Backing mechanism: SQL with `state_transitions` join. Never against current-state columns alone.

Use when: the user needs to know what was operationally believed at a specific date — not what is currently canonical.

This is the most architecturally important mode. See [temporal-reconstruction.md](temporal-reconstruction.md) for the full algorithm.

Example intents:
- "What did we believe about weapon balance in March 2024?"
- "What was the canonical understanding of this mechanic before the incident?"
- "What context existed when this decision was made?"
- "What were the active canonical decisions in the week before this patch?"

Returns: the set of decision events that were `canonical` + `active` (epistemic) as of the specified date.

---

## State Interaction Matrix

Summary of how lifecycle and epistemic state combinations affect retrieval behavior:

| Lifecycle | Epistemic | Default query | Temporal reconstruction | Investigation mode |
|---|---|---|---|---|
| `canonical` | `active` | Included (primary) | Included if active on date | Included |
| `canonical` | `superseded` | Excluded | Included if active before supersession | Included, labeled superseded |
| `canonical` | `retracted` | Excluded | Excluded entirely | Included, labeled retracted |
| `canonical` | `contested` | Included, labeled disputed | Included if active on date, labeled disputed | Included |
| `reviewed` | — | Excluded | Excluded | Included, labeled uncanonized |
| `draft`, `raw` | — | Excluded | Excluded | Excluded (triage UI only) |
| `rejected` | — | Excluded | Excluded | Excluded |

---

## Query Composition

Some intents require multiple modes composed in sequence. The orchestrator handles this transparently.

**"What context existed before the incident on March 15?"**
1. Temporal reconstruction → active canonical decisions as of March 15
2. Filter: prioritize events with `responds_to` edges pointing toward the March 15 timeframe
3. Merge and rank by temporal proximity and semantic relevance

**"What led to the current state of weapon balance?"**
1. Semantic search → find most recent canonical decisions touching weapon balance
2. Lineage traversal backward from those events through `precedes` and `supersedes` edges
3. Render as chronological chain with epistemic state labels at each step

**"Was this change intentional or drift?"**
1. Lookup by affected system + date range
2. Temporal reconstruction for the relevant date
3. If no canonical event found: surface as provenance gap ("no recorded decision for this change")
4. If found: return trigger type and rationale confidence

The absence-of-evidence result in case 3 is first-class output — not an error, not empty results. It means: this appears to be unrecorded drift. That is operationally meaningful.

---

## Natural Language Query Orchestration

The NL layer sits above the four modes. It performs three functions: classify intent, construct a query plan, generate a grounded response.

### Intent Classification

A lightweight structured classification prompt determines query intent. Output:

```json
{
  "intent_type": "historical_reconstruction",
  "extracted_entities": ["weapon_balance"],
  "date_reference": "2024-03-15",
  "system_reference": ["weapon_balance"]
}
```

Five intent types:

| Intent | Primary mode | Secondary mode |
|---|---|---|
| Direct lookup | Lookup | — |
| Historical reconstruction | Temporal reconstruction | Lineage |
| Similarity / analogy | Semantic search | Lookup |
| History trace | Lineage traversal | Temporal |
| Investigation | All modes | All modes |

### Query Plan Construction

From classified intent and extracted entities, the orchestrator constructs structured queries. Date references are resolved to absolute timestamps. System references are matched against known `affected_systems` values in the canonical layer.

### Grounded Response Generation

The LLM generates a response grounded exclusively in retrieved canonical records. The prompt specifies: use only the provided evidence, cite decision event IDs and canonical dates, do not speculate beyond the evidence.

Response format:
- Answer text (2–4 sentences)
- Evidence chain: cited events with lifecycle state, epistemic state, rationale confidence, and source artifact link
- Confidence qualifier: "based on high-confidence canonical records from [period]" vs "based on records with unknown rationale"
- Gap disclosure: if no relevant canonical records exist, the response explicitly states this rather than generating an answer from general knowledge

---

## Evidence Surfacing

Every query response in the dedicated UI exposes the evidence chain:

**Answer:** Direct response to the query.

**Evidence chain** (expandable per cited event):
- Decision event summary, canonical date, confirmer
- Lifecycle + epistemic state with human-readable label
- `rationale_confidence` indicator
- Trigger type
- → Source artifact deep link (back to Jira/Linear)
- → Extraction span quotes if available ("show source quote" — from `extraction_metadata` JSONB)

**Query metadata** (visible at bottom):
- Which query modes were used
- Whether temporal reconstruction was applied and for what date
- Provenance gaps found (systems queried that returned no canonical records)

The gap list is surfaced as actionable information, not empty space. Each gap is a prompt: "No canonical decision recorded for [system] in [period] — propose one?"

---

## Architectural Risks

**Entity resolution quality affects retrieval quality.** False merges produce corroboration scores that look authoritative but represent corrupted evidence. The conservative entity resolution bias is the primary defense.

**Sparse lineage degrades lineage traversal.** Early in the system's lifetime, before many decisions are canonized, lineage traversal will return short chains that may appear to show "this decision came from nowhere." This is accurate — the provenance is genuinely sparse — but may mislead users expecting a dense history. The UI should communicate lineage sparsity explicitly.

**NL intent classification errors compound.** If the orchestrator misclassifies "what did we believe in March 2024?" as a semantic search instead of a temporal reconstruction query, it returns the current canonical state rather than the historically accurate state. These two results may differ, and the user may not notice the difference. Intent classification must be monitored and improved iteratively.

---

## NL Query Guardrails

Intent classification is a single point of failure for temporal queries. If the orchestrator misclassifies "what did we believe about weapon balance in March 2024?" as a semantic search, it returns the current canonical state rather than the historically accurate state. These two results may differ and the user may not notice. Guardrails prevent the most consequential class of misclassification.

### Rule-Based Temporal Language Detection

Before the LLM intent classifier runs, a rule-based check detects temporal query language. If temporal language is detected, temporal reconstruction is included in the query plan **unconditionally** — even if the classifier would not select it.

Temporal language patterns include:
- Temporal prepositions: "before", "after", "as of", "during", "prior to", "at the time of", "when", "in [month/year]"
- Relative date references: "last week", "in Q1", "before the incident", "before patch [version]"
- Historical framing: "what did we believe", "what existed", "what was the canonical understanding", "what context"
- Date literals: `YYYY-MM-DD`, `Month YYYY`, `Q[N] YYYY`

The rule-based check is fast (regex + keyword list) and runs before any LLM inference. A false positive (including temporal reconstruction when it wasn't needed) is a minor cost. A false negative (missing temporal reconstruction for a temporal query) produces a factually incorrect response. The asymmetry favors inclusion.

### Classifier Confidence Disclosure

The intent classifier returns a `classifierConfidence` score (0.0–1.0) alongside its `intentType` classification. If `classifierConfidence < 0.70`, the query response includes an ambiguity disclosure:

> "I interpreted this as a [mode] query. If you were asking about [alternate interpretation], try rephrasing as: [example rephrasing]."

This disclosure appears below the main response, not as an error. The system answers first, discloses uncertainty second.

### Guardrail Non-Goals

These are NOT guardrails in MVP:
- Multi-turn query refinement (user asks follow-up to correct the interpretation) — v2
- User feedback on intent classification ("this answer was wrong") — v2
- Learning from prior query corrections — v2
