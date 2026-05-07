# MVP Scope

## Domain

**Game studio live operations and balance management.**

This domain was chosen because:
- Decision provenance failures are acutely painful here — changes affect live players immediately
- The same numerical change carries completely different operational meaning depending on trigger type (incident response vs. telemetry-driven vs. design intent)
- The domain is specific enough to be tractable, important enough to be meaningful
- It is demonstrable without requiring full studio-wide integration

## Primary Artifact Source

Jira ticket threads and Linear issue discussions.

Rationale for this choice over commits:
- Commits are rich in state change but poor in rationale
- Ticket discussions contain the reasoning: rationale language, alternatives considered, approval patterns, urgency signals, incident references, cross-discipline negotiation
- The goal is provenance reconstruction — reconstructing *why the team believed this change was necessary* — not code history reconstruction

Commits become valuable as secondary enrichment (corroborating evidence, change coupling signals) but are not the primary ingestion source in MVP.

## What the MVP Delivers

**Ingestion and signal detection:**
- Jira and Linear connectors (webhook or polling)
- Artifact normalization into internal format
- Rule-based pre-filter (domain labels, urgency markers, linked commits)
- LLM signal classification for filtered artifacts
- Signal score, detected signal types, model-versioned assessment stored

**Candidate pipeline:**
- Candidate decision events created above surface threshold
- Proposed summary generated for notification
- Provisional trigger hint attached

**Confirmation workflow:**
- In-tool notification via Jira comment or Linear mention
- Three-action response: Confirm / Reject / Needs Edit
- Confirmation triggers deep extraction pass
- Deep extraction populates: rationale, trigger_type, affected_systems, alternatives_considered, extraction spans
- Record enters dedicated UI for human review and editing

**Canonization:**
- Dedicated provenance UI for deep editing
- Human reviews and corrects extracted fields
- Explicit rationale_confidence setting required (including unknown)
- Human clicks "Mark as Reviewed" → "Canonize"
- Lifecycle and epistemic state transition logged

**Decision event model:**
- Event-centric records (independent of artifact survival)
- Lifecycle state machine: raw → draft → reviewed → canonical → archived / rejected
- Epistemic state machine: active → contested → superseded / retracted
- Full append-only state_transitions log
- Extraction span references in extraction_metadata JSONB

**Lineage:**
- Three edge types: precedes, supersedes, responds_to
- Human-proposed lineage links from dedicated UI
- AI-suggested lineage links (temporal proximity + semantic similarity) requiring human confirmation
- Conservative entity resolution: one artifact → one candidate

**Day-0 experience:**
- Empty canonical layer is not presented as absence — it is presented as active memory formation
- Every empty list view shows what will populate it and prompts toward the first record
- Confirmation queue on day 0 is the primary engagement surface: candidates awaiting review, not a blank screen
- Provenance gap responses ("no canonical record yet for this system") are surfaced as actionable, not as errors
- The query interface on day 0 accepts queries and returns gap disclosures — a gap answer is a useful answer

**Retrieval:**
- Four query modes: lookup, semantic search, lineage traversal, temporal reconstruction
- Temporal reconstruction using state_transitions (not current-state columns)
- Natural language query interface with intent classification
- Evidence chain surfaced alongside every answer
- Provenance gap disclosure (explicit "no canonical record found" responses)
- "Show source quote" on extraction span hover

**Artifact versioning:**
- Immutable artifact records
- Version chain for evolved source documents
- Reassessment triggers on meaningful source changes
- Clear semantics for how reassessment interacts with existing candidates

## Not MVP

See [non-goals.md](non-goals.md) for full list. Summary:

- Multi-source corroboration (multiple artifacts → one event)
- Multi-event extraction from a single thread
- Richer lineage edge types (rollback, refinement, contradiction)
- Granular operational timestamps (discussed_at, approved_at, deployed_at, rollback_at)
- AI agent grounding substrate
- Slack ingestion as primary source
- First-class extraction evidence table (normalized spans)
- Contradiction detection
- Automated dispute resolution
- Multiple studio tenants
- Historical bulk import (the MVP ingests forward from deployment, not retroactively from years of historical data)

## Success Criteria for MVP

The MVP is successful if:

1. A game studio team member can ask "why was [system] changed in [period]?" and receive a grounded, evidence-backed answer from canonical decision records
2. A team member can ask "what did we believe about [system] before [incident]?" and receive a temporally accurate reconstruction
3. The confirmation workflow runs with low enough friction that the team accumulates meaningful canonical records over 2–3 months without the review queue decaying

   Measurable queue health thresholds: confirmation throughput ≥ 3 actions/week, median candidate age < 5 days, ignored candidate ratio < 30%. See adoption-playbook.md for full threshold definitions and intervention playbook.

4. The provenance gap response ("no canonical record found") correctly identifies drift cases — changes with no recorded rationale
5. Rejected candidates are stored and contribute feedback to signal detection quality
6. Queue health is visible at a glance: candidate count, median age in queue, and trailing confirmation rate are surfaced on the main UI without navigating to a settings page
7. The system presents a meaningful empty state on day 0 — candidate discovery in progress, provenance gaps surfaced, and a prompt to create the first manual decision record

## MVP Technology Stack (Provisional)

To be finalized during implementation planning. Architectural constraints:

- Postgres required (pgvector extension included)
- No separate graph database
- No separate vector service for MVP
- Connectors for Jira REST API and Linear GraphQL API
- LLM provider must support model versioning and prompt-level tracking
- The confirmation notification mechanism requires Jira bot or Linear integration credentials
