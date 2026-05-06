# Terminology

This document defines the canonical vocabulary for the system. Terms should be used consistently across all documentation, code, and interfaces. Imprecise use of these terms is a provenance integrity risk.

---

## Core Entities

### Artifact
A normalized, immutable snapshot of a source document ingested from an external system (Jira ticket, Linear issue, etc.). An artifact is never modified after ingestion. If the source document changes, a new artifact version is created. Artifacts are evidence — they are not decisions.

### Artifact Version
One snapshot in the versioned chain of a single source document. Each version has a `previous_artifact_id` FK to its predecessor. Version chains preserve the evolution of a source thread over time without mutating prior records.

### Decision Event
An event-centric record representing a consequential choice made by a team at a point in time. A decision event is independent of any specific artifact — artifacts are witnesses to the event, not the event itself. A decision event persists even if its source artifact is deleted, archived, or migrated.

### Signal
A detectable indicator within an artifact that a decision may have occurred. Signals are typed (rationale, alternative framing, approval, outcome, incident pressure, change coupling, domain terminology). Signal presence does not equal a decision; it indicates that a decision is worth investigating.

### Signal Assessment
A record of the signal detection pass run against a specific artifact version. Stores: signal score, detected signal types, signal explanation, model version, and prompt hash. Immutable after creation. A new assessment is created when signal detection is re-run; prior assessments are not overwritten.

### Candidate
A decision event record in `lifecycle_state: raw` — created when signal detection exceeds the surface threshold and a confirmation notification has been dispatched. A candidate is a proposal, not a confirmed record. Its extracted fields are provisional.

### Confirmation Action
An immutable record of a human's response to a candidate: confirm, reject, or needs-edit. Stored in `confirmation_actions` with actor and timestamp. Never deleted. Rejections are final on the specific candidate; a new candidate may be created from the same artifact, but the rejection record stands.

---

## State Concepts

### Lifecycle State
Tracks the **capture maturity** of a decision event — how far it has progressed through the canonization pipeline. Values: `raw` → `draft` → `reviewed` → `canonical` → `archived`, with terminal states `rejected` and `superseded`.

Lifecycle state answers: *how much human engagement has this record received?*

### Epistemic State
Tracks the **operational validity** of a canonical decision event — whether its representation of what the team believed is still considered accurate. Values: `active`, `contested`, `superseded`, `retracted`.

Epistemic state answers: *does this record still represent operationally accepted understanding?*

Epistemic states apply **only** to records that have reached `canonical` lifecycle state.

### Lifecycle vs. Epistemic Orthogonality
These two state machines are explicitly orthogonal. A canonical record that has been superseded retains `lifecycle_state: canonical` (it still happened) but has `epistemic_state: superseded` (it is no longer the active understanding). Do not collapse these into a single state field.

### State Transition
An immutable log entry recording every change to lifecycle or epistemic state. Stores: entity ID, entity type, field changed, previous value, new value, actor, timestamp. The `state_transitions` table is the authoritative source for historical state reconstruction. Current-state columns on entity tables are fast-read denormalizations only.

---

## Provenance Concepts

### Canonical Record
A decision event with `lifecycle_state: canonical`. Represents the operationally accepted understanding of a decision at the time of canonization. Does not imply objective truth — only that a human reviewed and confirmed this representation.

### Canonization
The act of a human explicitly promoting a `reviewed` decision event to `canonical`. Requires the rationale field to be either populated or explicitly set to `null` with `rationale_confidence: unknown`. A record cannot become canonical through AI action alone.

### Revision
A correction or improvement to an existing canonical record that does not change the underlying decision itself. Examples: fixing a wrong trigger type classification, adding a rationale that was previously unknown. Each revision creates an entry in `state_transitions` with the previous and new values. The decision event identity does not change.

### Supersession
The replacement of one canonical decision by a new one. The original event's `epistemic_state` transitions to `superseded` and a `supersedes` lineage edge connects the new event to the old. Both events remain in the system. The original is still accurate as a historical record — it is no longer the current operational understanding.

### Retraction
The invalidation of a canonical record that was incorrect from its origin — not merely outdated, but wrong. Retracted records are excluded from temporal reconstruction queries entirely because they never represented valid operational truth.

### Revision vs. Supersession
Revision improves the representation of a decision. Supersession changes the operational belief itself. These are fundamentally different provenance events and must not be conflated.

### Provenance Gap
The absence of any canonical decision record for a known state change. A provenance gap is not a retrieval failure — it is meaningful information indicating possible unrecorded drift.

---

## Decision Object Concepts

### Rationale
The explanation for why a decision was made — the team's reasoning at the time. May be null with `rationale_confidence: unknown` if the reasoning cannot be recovered from available artifacts. Absent rationale is a valid canonical state. It is distinct from missing rationale (where the field was never examined).

### Rationale Confidence
A human-assessed enum indicating how complete and trustworthy the extracted rationale is: `high`, `medium`, `low`, `unknown`. `unknown` is an explicit, valid value — not a default or placeholder.

### Trigger Type
A first-class enum discriminator indicating what drove the decision: `incident_driven`, `telemetry_driven`, `design_authored`, `community_driven`, `external_driven`, `planned`, `unknown`. Two decisions that produce identical numerical changes may be fundamentally different decisions if their trigger types differ. Trigger type is not a metadata tag; it affects query routing and surfacing logic.

### Alternatives Considered
Structured records of options the team evaluated and rejected. Extracted during deep structuring at confirmation time. The presence of alternatives_considered is a strong provenance signal — it indicates the decision was deliberate rather than default.

### Event At
The estimated timestamp of when the decision was operationally made. Distinct from `first_evidence_at` (earliest artifact timestamp), `captured_at` (system ingestion time), and `canonized_at` (human confirmation time). Temporal reconstruction queries use `event_at`, not `canonized_at`.

---

## Retrieval Concepts

### Temporal Reconstruction
A query mode that reconstructs the set of canonical beliefs that were operationally active as of a specified date. Uses `state_transitions` to determine epistemic state at the query date, not the current `epistemic_state` column.

### Provenance Gap (retrieval context)
When a temporal reconstruction or lookup query returns no canonical decision event for a queried system or change, this is surfaced explicitly to the user as a gap, not silently as empty results.

### Extraction Span
A reference to the specific artifact content (artifact ID, comment ID, character offsets, quoted text) that contributed to a specific extracted field (rationale, alternatives, trigger type). Stored in `extraction_metadata` JSONB for MVP. Enables "show source quote" functionality — the ability to audit why the system extracted a specific interpretation.

### Lineage Edge
A typed, directed relationship between two decision events. MVP types: `precedes` (generic temporal/causal predecessor), `supersedes` (replacement), `responds_to` (reaction to incident or event).

### Entity Resolution
The process of determining whether a newly ingested artifact references an existing decision event or represents a new one. Conservative bias: when in doubt, create a separate candidate rather than merging. False merges corrupt rationale; false splits are correctable by human linking.
