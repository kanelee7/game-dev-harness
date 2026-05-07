# Event Model

## Core Design Choice: Event-Centric, Not Artifact-Centric

A decision event is an independent entity. Artifacts are witnesses to the event — they are not the event itself.

### Why not artifact-centric

An artifact-centric model embeds a dangerous assumption: that the artifact and the decision are the same thing. This creates three specific failure modes:

**Tool migration:** Studios migrate from Jira to Linear, from Notion to Confluence. An artifact-centric model degrades every time tooling changes, because the artifact IS the record. An event-centric model means the artifact is evidence — the decision persists when the artifact is archived or migrated.

**Multi-source corroboration:** The same decision may be discussed in a ticket, referenced in a commit message, confirmed in a post-mortem, and mentioned in patch notes. Artifact-centric creates separate, potentially conflicting records. Event-centric allows all of these to reference the same decision event, increasing confidence through corroboration.

**Retroactive enrichment:** When a new artifact surfaces that references a prior decision, it can be linked to the existing event without changing the event's identity. In an artifact-centric model, adding new evidence means modifying the decision record.

### Entity resolution tradeoff

Event-centric models accept one hard problem: **entity resolution**. When the pipeline ingests a new artifact, it must determine whether the artifact references an existing decision event or represents a new one.

MVP constraint: **one artifact maps to at most one candidate decision event.** Multi-event extraction from a single artifact — where a 40-message thread contains 3 interleaved decisions — is a v2 problem. The confidence model required to do this accurately doesn't exist yet in v1.

Conservative bias: when entity resolution is uncertain, create a separate candidate rather than auto-merging. False merges corrupt rationale; false splits are correctable by human linking.

---

## Field Structure

The decision event record's fields fall into three groups based on when they are populated. This structure is intentional — fields that require human judgment do not exist on the record until a human has engaged with it.

### Group 1: Available from signal detection (pre-confirmation)

```
id                   uuid — stable, system-generated, tool-agnostic
lifecycle_state      text — starts 'raw'
epistemic_state      text — null until canonical
event_at             timestamptz — estimated operational timestamp
event_at_confidence  text — 'high', 'medium', 'low'
first_evidence_at    timestamptz — earliest artifact timestamp
primary_artifact_id  uuid FK — the artifact that surfaced this candidate
confidence_score     float — derived from signal score
proposed_summary     text — 1–2 sentence AI draft for notification display
trigger_hint         text — provisional rough classification only
manually_proposed    boolean
created_at           timestamptz
```

`proposed_summary` is for human-facing display in the confirmation notification. It is not a provenance field and should not be used in retrieval.

`trigger_hint` is a provisional label derived from signal types. It is NOT a structured `trigger_type`. If `incident_pressure` signals were detected, `trigger_hint` might read "possibly incident-driven." The canonical `trigger_type` is determined by deep extraction after confirmation.

### Group 2: Populated by deep extraction at confirmation time

```
trigger_type             text enum — structured, first-class discriminator
rationale                text — null if unrecoverable (valid canonical state)
rationale_confidence     text — 'high', 'medium', 'low', 'unknown'
affected_systems         jsonb — array of named game systems
alternatives_considered  jsonb — array with rejection reasons
extraction_metadata      jsonb — extraction span references
extraction_model_version text
event_at_source          text — where the event_at estimate came from (e.g., "comment timestamp on GDE-001", "ticket resolvedAt", "human estimate during canonization", "unknown — inferred from context")
```

**Null rationale as a valid canonical state:** `rationale: null` with `rationale_confidence: unknown` is an explicitly valid record. It represents "we know this decision happened, we cannot recover why." This is different from a field that was never examined. The system must distinguish absent rationale from unrecovered rationale.

**Extraction spans:** `extraction_metadata` contains JSONB span references mapping each extracted field to the artifact content that contributed to it:

```json
{
  "rationale_spans": [
    { "artifact_id": "...", "comment_id": "...", "start": 142, "end": 289, "quote": "..." }
  ],
  "alternatives_spans": [...]
}
```

These spans are captured at extraction time because they cannot be recovered retroactively if omitted. They enable "show source quote" in the UI and answer "why did the system extract this interpretation?" See [extraction-provenance.md](extraction-provenance.md).

### Group 3: Populated at canonization and lifecycle transitions

```
confirmed_by     text
confirmed_at     timestamptz
canonized_by     text
canonized_at     timestamptz
superseded_by    uuid FK — null until superseded
superseded_at    timestamptz
```

---

## Trigger Type: First-Class Discriminator

`trigger_type` is a structured enum, not a metadata tag. This distinction matters because retrieval behavior and surfacing logic differ by trigger type.

MVP enum values:

| Value | Meaning |
|---|---|
| `incident_driven` | Made in response to a production incident or emergency |
| `telemetry_driven` | Made in response to measured player behavior data |
| `design_authored` | Planned creative or design decision |
| `community_driven` | Made in response to player or community feedback |
| `external_driven` | Driven by platform, regulatory, or competitive pressure |
| `planned` | Scheduled as part of a roadmap or release plan |
| `unknown` | Cannot be determined from available evidence |

Two numerically identical balance changes are fundamentally different decisions if one is `incident_driven` and the other is `design_authored`. The former may need to be revisited once the incident resolves. The latter represents intentional design intent. Collapsing these into a single trigger category loses operationally important information.

---

## Timestamp Uncertainty and Source Traceability

`event_at` is an estimate, not a fact. The system cannot always determine precisely when a decision was operationally made — it infers this from artifact timestamps, comment sequences, and context. `event_at_confidence` records how reliable the estimate is. `event_at_source` records where the estimate came from.

`event_at_source` is populated during deep extraction and may be revised during human editing. Example values:
- `"comment timestamp on GDE-001"` — the estimate came from a specific comment's timestamp
- `"ticket resolvedAt"` — the estimate is the Jira/Linear ticket resolution timestamp
- `"human estimate during canonization"` — a human directly provided the date
- `"unknown — inferred from context"` — the extraction model could not identify a specific source

When `event_at_source` is null, the timestamp provenance is unknown. This is surfaced in temporal reconstruction results so users can judge how precisely to interpret the query date.

---

## The Four Timestamps

Four distinct timestamps exist on every decision event. Conflating them produces incorrect temporal reconstruction.

| Timestamp | What it represents |
|---|---|
| `event_at` | When the decision was operationally made — used by temporal reconstruction queries |
| `first_evidence_at` | Earliest artifact timestamp referencing this event — may predate `event_at` if artifact is retrospective |
| `ingested_at` | When the system captured the primary artifact — for pipeline audit |
| `canonized_at` | When a human confirmed the record — for trust and provenance |

Temporal reconstruction queries use `event_at`. Queries about what evidence the system had access to use `ingested_at`. Queries about human review timing use `canonized_at`.

---

## Corroboration

When multiple artifacts reference the same decision event (via `decision_sources`), the event accumulates a `corroboration_score` — a count of independent sources.

Higher corroboration = higher retrieval trust. A decision evidenced by a Jira ticket, a commit message, and a post-mortem is more trustworthy than one evidenced by a single brief comment.

False merge risk: if two artifacts about different decisions are incorrectly merged into one event, the corroboration score appears high but represents corrupted evidence. This is why the entity resolution bias is conservative — inflated corroboration from false merges is invisible and misleading.
