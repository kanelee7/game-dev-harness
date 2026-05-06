# Storage Model

## Decision

Postgres as the single backing database for MVP. No separate graph database. No separate vector service.

## Why Not a Graph Database

The complexity of this system at MVP scale is not graph traversal complexity. The hard problems are:

- Decision event modeling with dual state machines
- Lifecycle and epistemic state tracking
- Temporal reconstruction across state history
- Confidence propagation
- Human canonization workflow

A graph database solves a different problem: efficient multi-hop traversal at scale over a densely connected graph. The MVP's lineage graph will be sparse (single studio, single domain, one-artifact-to-one-candidate rule) and the traversal depth will be shallow. A recursive CTE over a relational adjacency table handles this without introducing a second database to operate.

The upgrade path is non-destructive: when lineage traversal complexity or volume justifies a graph DB, the `lineage_edges` table is the migration target. Nothing else in the architecture changes.

## Three Storage Layers

### Layer 1 — Relational (core Postgres tables)

Owns the authoritative, structured, transactional data:

- Decision events (all fields, both state enums)
- Artifact records and version chains
- Signal assessments
- Lineage edges (adjacency table)
- Confirmation actions
- State transitions (append-only log)
- Decision sources (artifact ↔ event many-to-many)

State transitions require ACID guarantees. Moving a record from `reviewed` to `canonical` must be atomic with the `canonized_by` / `canonized_at` update. Relational transactions enforce this; eventual-consistent document stores do not.

### Layer 2 — Vector (pgvector extension)

Owns embedding vectors for semantic retrieval:

- Artifact text chunk embeddings (created at ingest time)
- Decision event summary embeddings (created at confirmation time, not before)

pgvector runs inside Postgres — no separate vector service for MVP. The upgrade path (Qdrant, Pinecone) requires only changing where embeddings are stored and how similarity queries are routed; the rest of the architecture is unaffected.

**Why embed at confirmation, not at ingest:** Unconfirmed candidates should not appear in semantic search results. Embedding them would require filtering them out at query time, which is operationally unreliable. Creating embeddings only after confirmation means the vector space contains only records a human has engaged with.

### Layer 3 — JSONB in Postgres

Owns flexible, semi-structured content that does not need to be queried with relational precision:

- `artifacts.raw_payload`: complete API response from source system (immutable)
- `artifacts.parsed_content`: normalized parsed structure (title, description, comments array)
- `signal_assessments.detected_signals`: array of signal type hits
- `decision_events.extraction_metadata`: extraction span references (rationale_spans, alternatives_spans, etc.)
- `decision_events.affected_systems`: flexible list of referenced game systems
- `decision_events.alternatives_considered`: structured array of alternatives with rejection reasons
- `decision_events.metadata`: connector-specific or domain-specific flexible fields

**JSONB boundary rule:** JSONB is appropriate for source-specific payloads, raw parsed structures, and fields that vary by artifact type or domain. It is not appropriate for fields that drive retrieval behavior, state transitions, confidence scoring, or lineage. Anything that affects those concerns must be promoted to structured columns or tables.

Violations of this rule create invisible coupling between the query layer and unindexed JSONB paths — a maintenance hazard that compounds over time.

## Core Table Structure

```sql
artifacts
  id                  uuid primary key
  source_type         text not null           -- 'jira_ticket', 'linear_issue', etc.
  source_id           text not null
  source_url          text
  artifact_version    integer not null default 1
  previous_artifact_id uuid references artifacts(id)
  raw_payload         jsonb not null          -- immutable API response
  parsed_content      jsonb not null          -- normalized: title, description, comments[]
  artifact_type       text not null
  connector_version   text not null
  source_created_at   timestamptz
  source_modified_at  timestamptz
  ingested_at         timestamptz not null default now()

signal_assessments
  id                  uuid primary key
  artifact_id         uuid not null references artifacts(id)
  signal_score        float not null          -- 0.0 to 1.0
  detected_signals    jsonb not null          -- array of signal type strings
  signal_explanation  text
  model_version       text not null
  prompt_hash         text not null
  assessed_at         timestamptz not null default now()

decision_events
  id                      uuid primary key
  lifecycle_state         text not null default 'raw'
  epistemic_state         text                           -- null until canonical
  event_at                timestamptz                    -- operational decision timestamp
  event_at_confidence     text                           -- 'high','medium','low'
  first_evidence_at       timestamptz
  primary_artifact_id     uuid references artifacts(id)
  confidence_score        float
  proposed_summary        text                           -- AI draft, pre-confirmation
  trigger_hint            text                           -- provisional, pre-confirmation
  trigger_type            text                           -- structured, post-confirmation
  rationale               text                           -- null until confirmation
  rationale_confidence    text                           -- 'high','medium','low','unknown'
  affected_systems        jsonb                          -- array, post-confirmation
  alternatives_considered jsonb                          -- array, post-confirmation
  extraction_metadata     jsonb                          -- spans: rationale_spans, etc.
  extraction_model_version text
  manually_proposed       boolean not null default false
  confirmed_by            text
  confirmed_at            timestamptz
  canonized_by            text
  canonized_at            timestamptz
  superseded_by           uuid references decision_events(id)
  superseded_at           timestamptz
  created_at              timestamptz not null default now()

decision_sources
  decision_event_id   uuid not null references decision_events(id)
  artifact_id         uuid not null references artifacts(id)
  contribution_type   text not null          -- 'primary', 'corroborating', 'retroactive'
  confidence          float
  primary key (decision_event_id, artifact_id)

lineage_edges
  id                  uuid primary key
  source_event_id     uuid not null references decision_events(id)
  target_event_id     uuid not null references decision_events(id)
  edge_type           text not null          -- 'precedes', 'supersedes', 'responds_to'
  confidence          float not null
  confirmed_by        text                   -- null if inferred, set if human-confirmed
  created_at          timestamptz not null default now()

confirmation_actions
  id                  uuid primary key
  artifact_id         uuid references artifacts(id)
  decision_event_id   uuid references decision_events(id)
  action              text not null          -- 'confirm', 'reject', 'needs_edit'
  actor               text not null
  notes               text
  created_at          timestamptz not null default now()

state_transitions
  id                  uuid primary key
  entity_id           uuid not null
  entity_type         text not null          -- 'decision_event', 'lineage_edge', etc.
  field               text not null          -- 'lifecycle_state', 'epistemic_state', etc.
  previous_value      text
  new_value           text not null
  actor               text
  reason              text
  created_at          timestamptz not null default now()
```

## Immutability and Append-Only Discipline

The following records are immutable after creation:

- `artifacts` rows: source content is never overwritten. Source evolution creates new rows.
- `signal_assessments` rows: assessments are never updated. Re-runs create new rows.
- `confirmation_actions` rows: human decisions are never modified or deleted.
- `state_transitions` rows: transition history is never modified or deleted.

The following records are mutable but only through logged transitions:

- `decision_events`: fields may be updated by human editing, but all changes to `lifecycle_state`, `epistemic_state`, `rationale`, `trigger_type`, and `alternatives_considered` must create a `state_transitions` entry with the previous value.

The rationale for this discipline: temporal reconstruction queries must be able to reconstruct any point-in-time state accurately. Silent mutation breaks this capability permanently and cannot be recovered retroactively.

## Fast-Read Denormalization

`decision_events.lifecycle_state` and `decision_events.epistemic_state` are denormalized columns for fast present-state reads. They must always match the most recent relevant entry in `state_transitions`.

If they diverge, `state_transitions` is authoritative. Application code must never use these columns for temporal reconstruction queries — only for current-state display and filtering.
