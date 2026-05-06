# State Machines

Two orthogonal state machines govern every decision event. Their orthogonality is a design requirement, not an implementation convenience.

## Why Two Separate State Machines

**Lifecycle state** tracks capture maturity: how far has this record progressed through the canonization pipeline? It answers: *how much human engagement has this record received?*

**Epistemic state** tracks operational validity: does this record still represent what the team actually believed? It answers: *is this record's understanding still operationally current?*

These are different questions with different answers. A decision event can be fully canonical (lifecycle = canonical) and simultaneously superseded (epistemic = superseded). Collapsing them into a single state field would require introducing composite states like `canonical_active`, `canonical_superseded`, `canonical_retracted` — which would mask the distinction and make temporal reconstruction queries more complex.

---

## Lifecycle State Machine

```
                        ┌─────────────────────────────────────┐
raw ────────────────────┼──────────────────────────────────── ▼  rejected (terminal)
 │                      │
 │ (signal threshold    │ (user rejects from notification
 │  met, notification   │  or dedicated UI)
 │  sent)               │
 ▼                      │
draft ──────────────────┘
 │
 │ (user opens dedicated UI, reviews
 │  deep-extracted fields, clicks
 │  "Mark as Reviewed")
 ▼
reviewed
 │
 │ (user explicitly canonizes;
 │  rationale must be populated
 │  or explicitly null with
 │  rationale_confidence: unknown)
 ▼
canonical ──────────────────────────────────► archived (manual/admin)
 │
 │ (superseded by a new canonical
 │  decision event)
 ▼
epistemic_state: superseded
(lifecycle_state remains: canonical)
```

### Transition Rules

**raw → draft:** Deep extraction runs, decision event is pre-populated with structured fields, record enters draft. Triggered by user clicking Confirm in the in-tool notification or dedicated UI.

**raw → rejected:** User clicks Reject. Immutable `confirmation_actions` record created. No deep extraction runs.

**draft → reviewed:** User reviews and edits extracted fields in dedicated UI, clicks "Mark as Reviewed." At minimum, rationale field must be explicitly set (to value or to null with rationale_confidence: unknown).

**draft → rejected:** User rejects from dedicated UI after seeing deep extraction.

**reviewed → canonical:** User explicitly canonizes in dedicated UI. System validates: `rationale` is populated OR `rationale_confidence` is explicitly `unknown`. No implicit canonization.

**canonical → archived:** Manual admin action. Used when a game version or domain is retired from active use.

### Hard Rules

- `rejected` is terminal. The specific candidate record is never promoted. A new candidate may be created from the same artifact, but the rejection record persists.
- `canonical` cannot be demoted to `draft` or `reviewed`. Corrections to canonical records happen through revision (logged edit) or supersession (new event). Never through lifecycle rollback.
- Moving to `canonical` requires active human intent — not just non-rejection of AI output.

---

## Epistemic State Machine

Applies only to records that have reached `lifecycle_state: canonical`. Non-canonical records do not have epistemic states.

```
                         ┌──────────────────────────────────────┐
(enters with canonical)  │                                      │
       ▼                 │                                      │
     active              │  (dispute resolved,                  │
       │                 │   original stands)                   │
       │ (human flags    │                                      │
       │  a dispute)     │                                      │
       ▼                 │                                      │
   contested ───────────►┘                                      │
       │                                                        │
       │ (dispute resolved,                                     │
       │  new record created)                                   │
       ▼                                                        │
  superseded (terminal)                                         │
                                                                │
     active ─────────────────────────────────────────────────► │
       │ (new canonical                                         │
       │  event supersedes)                                     │
       ▼                                                        │
  superseded (terminal)                                         │
                                                                │
     active ─────────────────────────────────────────────────► │
       │ (human marks as                                        │
       │  factually incorrect                                   │
       │  from origin)                                          │
       ▼                                                        │
   retracted (terminal) ────────────────────────────────────── ┘
```

### Epistemic State Semantics

**active:** This record represents the current operationally accepted understanding of the decision. Included in default retrieval results.

**contested:** This record is canonical but under active dispute. Someone has challenged its accuracy or completeness, but the dispute has not been resolved. The record remains the operational record until resolution. Included in retrieval results but labeled as disputed.

**superseded:** This record was canonical and has been explicitly replaced by a newer canonical decision event. The original was correct *at the time* — it is simply no longer the current understanding. Included in temporal reconstruction queries for dates before supersession. Excluded from default current-state queries.

**retracted:** This record was canonical and has been found to be factually incorrect from its origin — not merely outdated, but wrong. Excluded from all temporal reconstruction queries. Available in investigation mode only, clearly labeled as retracted. No record of valid operational truth at any date.

### Superseded vs. Retracted: A Critical Distinction

Supersession: the decision was correctly understood at the time, and circumstances changed. The old record is historically accurate for its period. Temporal reconstruction returns it as canonical for dates before its supersession.

Retraction: the decision record was never accurate. It should not appear in any query that purports to show what the team correctly believed. Temporal reconstruction excludes retracted records even for dates before the retraction was identified.

---

## State Transition Logging

Every state change to both lifecycle and epistemic state creates an immutable row in `state_transitions`:

```
entity_id       — FK to the decision event
entity_type     — 'decision_event'
field           — 'lifecycle_state' or 'epistemic_state'
previous_value  — the prior state (null for initial transitions)
new_value       — the new state
actor           — who made this change
reason          — optional human-authored note
created_at      — timestamp
```

This log is the authoritative source for temporal reconstruction. The `lifecycle_state` and `epistemic_state` columns on `decision_events` are denormalizations for fast current-state reads. If they diverge from the latest `state_transitions` entries, `state_transitions` wins.

## Revision Transitions

Not all changes to a canonical record constitute state transitions. Revisions — corrections to extracted fields like `rationale`, `trigger_type`, `affected_systems` — are also logged in `state_transitions`:

```
field           — 'rationale', 'trigger_type', 'affected_systems', etc.
previous_value  — the prior value (serialized)
new_value       — the updated value
actor           — who made the change
```

This enables "what did this canonical record say on date X?" queries even within the record's canonical period — not just "was it canonical on date X?" but "what was its content on date X?"
