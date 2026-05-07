# Lineage Model

## Design Choice: Event-Centric Lineage

Lineage links connect decision events, not artifacts. This follows directly from the event-centric data model. When a rollback decision supersedes a prior balance change, the lineage edge connects the two decision events — the artifacts are evidence of those events, not the events themselves.

Benefits:
- Lineage survives tool migration (events persist when Jira is decommissioned)
- Lineage is queryable without reconstructing which artifact contains which decision
- The same event can have multiple artifact witnesses without multiplying lineage edges

## MVP Edge Types

Three edge types for MVP. Additional types are deferred to v2 when data density makes the distinctions meaningful.

### `precedes`

Generic temporal or causal predecessor. Used when a relationship between two decisions is evident but the specific nature is not clear enough to classify more precisely.

Example: A balance reduction decision preceded a rollback decision. The rollback clearly came after and in some relation to the reduction, but whether it was a direct response or a coincidental revision is uncertain.

`precedes` is the "honest uncertainty" edge type. Forcing a more specific type when the relationship is ambiguous produces a lineage graph that appears precise but is not.

### `supersedes`

This decision explicitly replaces the prior one. The prior decision is no longer the operational understanding.

The `supersedes` edge is created as part of the supersession workflow: when a new event is canonized and the user declares it supersedes an existing canonical event, this edge is created simultaneously with the epistemic state transition of the prior event.

Directionality: source = new event, target = prior event. ("This decision supersedes that one.")

Temporal reconstruction traverses supersedes edges to determine which decision was canonical at any given date.

### `responds_to`

This decision was made directly in reaction to a specific incident, event, or prior decision.

Example: A hotfix balance change responds_to a production incident. An emergency rollback responds_to a player-facing bug report. A compensatory buff responds_to a prior nerf that proved too severe.

This edge type is particularly valuable for incident correlation queries: "show me all decisions that were made in response to incidents in this period."

**`responds_to` as the manual deduplication path:** When a user determines that two candidate records appear to refer to the same underlying decision, they can link one to the other with a `responds_to` edge and canonize only the more complete record. The other enters `ARCHIVED` lifecycle state. This is the safe alternative to auto-merge: it preserves both records as evidence while making the relationship explicit. See ingestion-pipeline.md for possible-duplicate surfacing.

## Edge Record Structure

```
id              uuid
source_event_id uuid FK — the more recent / reactive event
target_event_id uuid FK — the predecessor / cause
edge_type       text — 'precedes', 'supersedes', 'responds_to'
confidence      float — 1.0 if human-confirmed, 0.0–1.0 if inferred
confirmed_by    text — null if inferred, set if human-confirmed
created_at      timestamptz
```

All lineage changes (creation, confidence update, retraction) are logged in `state_transitions` rather than silently overwritten.

## Entity Resolution and the Conservative Bias

Entity resolution is the process of determining whether a new artifact references an existing decision event or represents a new one. This is the central technical risk of the event-centric model.

**Why false merges are worse than false splits:**

A fragmented graph (false split) is visible and correctable. A human reviewing the provenance UI will notice two separate events that look related and can manually link them. The data is wrong in a recoverable way.

A corrupted merge (false merge) is invisible. Two distinct decisions with different rationales, trigger types, and contexts appear as one event with blended semantics. The corroboration score reads as high-confidence. Nobody knows to question it because the record looks complete. The corruption silently propagates into every query that uses that event as context.

**Conservative bias rule:** When entity resolution is uncertain, create a separate candidate. Do not auto-merge.

**Permitted auto-linking (no human confirmation required):**

Explicit cross-references only — Jira issue links, Linear related issues, direct ticket ID mentions in text. These are structural, not semantic.

**Requires human confirmation:**

Semantic similarity, temporal proximity, or keyword overlap. The system may surface "these two events appear related — would you like to link them?" but the link is not created until a human confirms it.

**Human-linking flow:**

From the dedicated UI, a user can propose a lineage link between any two decision events. The proposed link is created with `confidence: 0.0` and surfaced as a suggestion. When confirmed, `confidence` is updated to 1.0 and `confirmed_by` is populated.

## Lineage Confidence

Lineage confidence is typed by how the edge was established:

| How established | Confidence |
|---|---|
| Human-created or human-confirmed | 1.0 |
| AI-inferred, human not yet engaged | 0.5–0.8 (depends on signal strength) |
| Speculative (keyword/temporal overlap only) | 0.1–0.3 |

Confidence below 0.4 is retrieval-context-only — shown in investigation mode, not surfaced in standard lineage queries.

**Lineage confidence is static after edge creation in MVP.** Revised values:
- 1.0: human-created or human-confirmed
- 0.7: AI-inferred with meaningful supporting evidence
- 0.4: speculative (temporal proximity, keyword overlap only)

Confidence decay (gradual downweighting of long-unconfirmed AI-inferred edges) is explicitly deferred to v2. The lineage graph must reach meaningful density before decay has observable effect. See future-directions.md.

**False-inference records:** When a human rejects a proposed lineage link, the rejection is stored. The system learns which patterns produce false lineage proposals and avoids re-proposing them.

## MVP Lineage Limitations

- **One-artifact-to-one-candidate rule:** The pipeline does not extract multiple decision events from a single artifact thread. Multi-event extraction from a single thread requires a confidence model not present in v1.
- **No contradiction detection:** The system does not automatically detect when a new decision contradicts an unclosed prior decision. This is planned for v2.
- **No rollback edge type:** Rollbacks are represented as `supersedes` in v1. A dedicated `rollback` edge type is a v2 refinement.

## Deferred Edge Types (v2)

These edge types are explicitly not in MVP scope. They are listed here to prevent premature introduction:

| Type | When it becomes appropriate |
|---|---|
| `rollback` | When data density allows distinguishing rollbacks from general supersessions |
| `refinement` | When the system can reliably distinguish scoped follow-ons from independent decisions |
| `contradiction` | When contradiction detection logic is mature enough to avoid false positive contradictions |
| `corroborates` | When multi-source corroboration is tracked formally rather than via decision_sources |
