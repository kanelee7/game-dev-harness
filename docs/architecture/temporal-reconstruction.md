# Temporal Reconstruction

## Purpose

Temporal reconstruction answers the question: *what was the canonical operational understanding of [topic] on date X?*

This is different from: *what is the current canonical understanding?*

These two questions may return different answers. A decision that was canonical in March 2024 may have been superseded in June 2024. A standard current-state query returns the June supersession. A temporal reconstruction query for March returns the March canonical record — accurately representing what the team believed at that time.

Temporal reconstruction is the query mode most aligned with the core value proposition of this system: preserving not just what changed, but what the team believed when changes were made.

---

## The Four Timestamps

Temporal reasoning requires distinguishing four timestamps that are often confused:

| Timestamp | What it represents | Used for |
|---|---|---|
| `event_at` | When the decision was operationally made | Temporal reconstruction queries |
| `first_evidence_at` | Earliest artifact timestamp referencing this event | Sourcing traceability |
| `ingested_at` (on artifact) | When the connector captured the artifact | Pipeline audit |
| `canonized_at` | When a human confirmed the record | Trust and review timing |

**Temporal reconstruction always uses `event_at`.**

A decision canonized in June 2024 about a change that happened in March 2024 should appear in a reconstruction query for March 2024. Using `canonized_at` instead of `event_at` would cause it to appear only in June queries and later — correctly showing when we *captured* the knowledge, not when the decision *occurred*. These produce different and distinct results, both of which are useful in different contexts.

A temporal reconstruction query for date X should return: "the decisions we would have found in the canonical record if we had queried the system on March 1st, 2024, assuming we had captured all the knowledge we now have." It is a reconstruction of historical belief, not a reconstruction of what the database contained at that date.

---

## The Reconstruction Algorithm

```
Given: query_date = X

Step 1: Candidate set
  SELECT * FROM decision_events
  WHERE event_at <= X
    AND lifecycle_state = 'canonical'

Step 2: Reconstruct epistemic state as-of X for each candidate
  For each candidate:
    SELECT new_value, created_at
    FROM state_transitions
    WHERE entity_id = candidate.id
      AND entity_type = 'decision_event'
      AND field = 'epistemic_state'
      AND created_at <= X
    ORDER BY created_at DESC
    LIMIT 1

  If no matching transition: epistemic_state_as_of_X = 'active'
    (record was canonical and had not yet undergone any epistemic transition)
  Otherwise: epistemic_state_as_of_X = the returned new_value

Step 3: Filter by epistemic state as of X
  Include if epistemic_state_as_of_X = 'active'
  Include (labeled) if epistemic_state_as_of_X = 'superseded'
    but only if superseded_at > X
    (the supersession hadn't happened yet on date X)
  Exclude if epistemic_state_as_of_X = 'retracted'
    (retracted records were never valid, at any date)

Step 4: Return
  Ordered by event_at DESC
  Each result labeled with its epistemic state as of X
```

The key step is Step 2. This is why the `state_transitions` log is authoritative, not the current `epistemic_state` column. The current column shows what the state is today. The transition log shows what the state was on any given date.

---

## Why `state_transitions` Is Authoritative

The `epistemic_state` column on `decision_events` is a **fast-read denormalization** for present-state queries only.

If you run a temporal reconstruction query against the current column, you get: "what is the current epistemic state of all decisions whose `event_at` was before X?" This is wrong. A record that is currently superseded may have been active on date X if the supersession happened after X. The column gives you the current state, not the historical state.

The `state_transitions` log gives you the correct historical state because it records when each transition happened. Temporal reconstruction reads from it; current-state display reads from the column.

If these two ever diverge, `state_transitions` wins. Application code that uses the column for anything other than current-state display has a latent temporal reconstruction bug.

---

## Handling Superseded Records in Reconstruction

A superseded record should appear in temporal reconstruction queries for dates before its supersession.

Example:
- Decision A was canonical from January 2024 with `epistemic_state: active`
- Decision B was canonized in April 2024 and superseded Decision A
- Decision A's `epistemic_state` transitioned to `superseded` on April 15, 2024

Temporal reconstruction for March 1, 2024:
- Decision A appears (active as of that date)
- Decision B does not appear (event_at is April, after the query date)

Temporal reconstruction for May 1, 2024:
- Decision B appears (active as of that date)
- Decision A appears but labeled "superseded April 15, 2024"

The superseded label is informative context, not an exclusion. Knowing that what the team believed in May was a replacement for what they believed in January is part of the historical picture.

---

## Handling Retracted Records in Reconstruction

Retracted records are excluded from temporal reconstruction entirely. This is distinct from superseded records.

A superseded decision was correct at its time. It represents what the team believed and acted on. Including it in historical reconstruction is accurate.

A retracted decision was incorrect from its origin. It never represented valid operational understanding. Including it in historical reconstruction would imply the team believed something they did not — or something that was never an accurate representation of their actual reasoning.

If a record is retracted, the correct historical representation is: no canonical record existed for that decision at any point. The provenance gap is the accurate answer.

---

## Reconstruction of Decision Content Over Time

Temporal reconstruction also needs to account for revisions to canonical records.

A canonical record may have had its `rationale` or `trigger_type` revised after it was canonized. A reconstruction query for a date after canonization but before revision should return the pre-revision content.

This requires the `state_transitions` log to capture field-level changes, not just state transitions:

```
entity_id       — the decision event
field           — 'rationale'
previous_value  — "original rationale text"
new_value       — "corrected rationale text"
created_at      — when the revision was made
```

A full temporal reconstruction query would need to apply this revision history to reconstruct the content as it existed on the query date. For MVP, this level of content reconstruction is optional — the simpler version returns the current content with a note that the record was revised after the query date, if relevant.

---

## Uncertainty Disclosure in Reconstruction Results

Temporal reconstruction does not treat all results as equally precise. Events with low temporal confidence are included in results but disclosed — they are not silently dropped, because their inclusion (with uncertainty flagged) is more useful than their absence.

**Per-result fields surfaced in reconstruction output:**

```
event_at               — the timestamp used for reconstruction placement
event_at_confidence    — 'high', 'medium', 'low', or null
event_at_source        — where the estimate came from (see event-model.md)
epistemic_state_as_of  — the reconstructed epistemic state on the query date
```

**Rules for uncertainty disclosure:**

- Events with `event_at_confidence: low` are included in results and labeled: "Approximate date — correct within weeks or months."
- Events with `event_at: null` are excluded from temporal reconstruction (no timestamp to reconstruct against).
- Events with `event_at_source: null` are included but flagged: "Timestamp source unknown — estimate may be imprecise."
- The reconstruction response text notes when low-confidence events are present: "Results include decisions with approximate timestamps. Dates marked as approximate may be off by days to weeks."

**Uncertainty is information, not error.** Dropping low-confidence events from reconstruction would hide decisions that genuinely occurred around the query date. Better to include them with honest uncertainty than to produce a falsely clean result.

---

## Temporal Reconstruction and Provenance Gaps

When temporal reconstruction for date X returns no canonical decision events for a queried system, this is a provenance gap — not an error.

Surfaced to the user as: "No canonical decision record exists for [system] with `event_at` before [date X]."

This is meaningful. It may indicate:
- The decision predates the system's ingestion range
- No formal decision was made — the state is default or unrecorded drift
- The decision was made informally and no artifact was captured

All three are operationally important to distinguish if possible. The gap disclosure prompts investigation rather than false confidence.

---

## Unresolved Questions

**Retroactively-captured decisions:** A decision canonized in June 2024 with an `event_at` of March 2024 will appear in March reconstruction queries. Is this always correct? Or should reconstruction be limited to decisions that were captured before the query date?

The current design uses `event_at` unconditionally. The rationale: temporal reconstruction is about operational belief, not about what was in the database. If we later discover evidence of a March decision, we can accurately say "this is what was believed in March" even if we didn't capture it until June.

The alternative (limit to `ingested_at <= X`) answers a different question: "what did the system know on date X?" This is a valid and sometimes more useful query, but it is not the same as temporal reconstruction of operational belief. Both query modes may be worth supporting in v2.

**Confidence of retroactive captures:** A decision canonized retroactively — especially if the `event_at` is estimated rather than precisely known — may have lower temporal accuracy. The `event_at_confidence` field (`high`, `medium`, `low`) is designed to surface this, but it is not currently factored into temporal reconstruction ranking. Whether to weight results by `event_at_confidence` in temporal queries is an open design question.
