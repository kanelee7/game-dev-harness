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

## Current Implementation (MVP)

The current implementation provides a fully functional demonstration of the provenance lifecycle using a **Mock Ingestion Pipeline**. It allows for the verification of the core architectural claims:

- **Ingestion and signal detection:**
  - Mock artifact ingestion (simulating Jira/Linear-like data)
  - Rule-based pre-filter (domain labels, urgency markers, linked commits)
  - LLM signal classification (Anthropic-based)
  - Signal score, detected signal types, model-versioned assessment storage

- **Candidate pipeline:**
  - Candidate decision events created above surface threshold
  - Proposed summary generation
  - Provisional trigger hint attachment

- **Confirmation workflow:**
  - Internal queue-based confirmation interface
  - Three-action response: Confirm / Reject / Needs Edit
  - Deep extraction pass (populating rationale, trigger_type, affected_systems, alternatives_considered)

- **Canonization & State Management:**
  - Dedicated UI for human review and editing
  - Lifecycle state machine: `raw` → `draft` → `reviewed` → `canonical`
  - Epistemic state machine: `active` → `contested` → `superseded` / `retracted`
  - Full append-only `state_transitions` log

- **Retrieval & Evidence:**
  - Natural language query interface with intent classification
  - Temporal reconstruction using `state_transitions`
  - Evidence chain surfaced alongside every answer

## Future Roadmap (Production Connectors)

The following features are designed into the architecture and are planned for studio-wide deployment:

- **Production Connectors:** Jira REST API and Linear GraphQL API integrations.
- **In-Tool Notifications:** Jira comments or Linear mentions to trigger confirmation from within the source system.
- **Slack Integration:** Optional notification delivery via Slack DMs.
- **Historical Bulk Import:** Ingesting historical ticket data to seed the canonical layer.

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
