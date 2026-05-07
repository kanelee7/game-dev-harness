# Architectural Invariants

This document defines the non-negotiable invariants of the provenance system. These rules exist to preserve semantic integrity across implementation, review, and future change. An invariant violation is not a style issue — it is a correctness issue.

**Scope:** All code, tests, seed scripts, migrations, and tooling in this project.

**Status:** These invariants supersede convenience, performance, and implementation preference. If an implementation shortcut violates an invariant, the shortcut must be abandoned.

---

## 1. Artifact Immutability

**1.1** Artifact records are append-only. Once an `Artifact` row is created, its fields must not be updated. No `prisma.artifact.update()` calls exist anywhere in the codebase.

**1.2** When a source document evolves (new comments, status change, new links), the connector creates a **new** `Artifact` row with `artifactVersion` incremented and `previousArtifactId` pointing to the prior version. It does not modify the existing row.

**1.3** Reassessment (re-running signal detection on an evolved artifact) creates a new `SignalAssessment` row. It does not update any existing `Artifact` or `SignalAssessment` row. Prior assessments are permanently retained as the historical detection record.

**1.4** `rawPayload` on an `Artifact` record is the verbatim API response at ingest time. It is never normalized, cleaned, or selectively written. It is an audit record.

**Rationale:** The artifact is a witness. Mutating a witness's statement corrupts the provenance record. If an artifact could be edited, the system could not reliably answer "what did the system know when it made this decision?"

---

## 2. State Transition Discipline

**2.1** `lifecycleState` and `epistemicState` on `DecisionEvent` must only be changed through `transitionLifecycle()` and `transitionEpistemic()` in `src/lib/state-machine.ts`. No other code in this project — including seeds, tests, migrations, route handlers, and scripts — may call `prisma.decisionEvent.update({ data: { lifecycleState: ... } })` or `prisma.decisionEvent.update({ data: { epistemicState: ... } })` directly.

**2.2** Every call to `transitionLifecycle()` or `transitionEpistemic()` must atomically produce both: (a) the state column update on `DecisionEvent`, and (b) a new `StateTransition` row. These two writes must occur in a single `prisma.$transaction()`. If either write fails, both must roll back.

**2.3** The `StateTransition` table is append-only. Existing rows must never be updated or deleted. It is a permanent audit log.

**2.4** The `lifecycleState` and `epistemicState` columns on `DecisionEvent` are **denormalized read caches** — they exist for query performance only. For any question about historical state ("what was the state on date X?"), the `StateTransition` table is the authoritative source. The column is authoritative only for present-state display.

**2.5** If a state transition is attempted that is not permitted by the state machine (see `LIFECYCLE_TRANSITIONS` and `EPISTEMIC_TRANSITIONS` tables in `state-machine.ts`), the transition service must throw an error. Silent rejection or coercion to a valid state is not permitted.

**Rationale:** State discipline is the enforcement layer for temporal reconstruction. If any code bypasses the transition service, it produces a current-state column that has no corresponding `StateTransition` log entry. Temporal reconstruction queries will then produce incorrect historical states — this is a silent data integrity failure that cannot be detected without auditing every state column against the transition log.

---

## 3. Temporal Reconstruction Integrity

**3.1** Temporal reconstruction queries must read from `StateTransition` to determine historical epistemic state. They must never read `epistemicState` from `DecisionEvent` directly to answer historical questions. The column shows current state; the log shows what the state was at any past date.

**3.2** A `DecisionEvent` that is currently `SUPERSEDED` may have been `ACTIVE` on a prior query date. Temporal reconstruction must return it as `ACTIVE` for those prior dates. The column value (`SUPERSEDED`) must not influence the historical answer.

**3.3** `SUPERSEDED` and `RETRACTED` are semantically distinct and must not be conflated:
- `SUPERSEDED` — the decision was valid at its time and has since been replaced. It must appear in temporal reconstruction queries for dates before its supersession. It represents accurate historical belief.
- `RETRACTED` — the record was never an accurate representation of operational understanding. It must be excluded from temporal reconstruction entirely, including for dates before the retraction. It represents a record that should not have been canonical.

**3.4** Events with `event_at: null` are excluded from temporal reconstruction (no timestamp to reconstruct against). Events with `event_at_confidence: 'low'` are included but must be labeled with uncertainty in results. They must not be silently dropped.

**3.5** Temporal reconstruction results must always include `eventAtConfidence` and `eventAtSource` per result so callers can communicate uncertainty to users.

**Rationale:** Temporal reconstruction is the most architecturally important query mode. It exists precisely to answer "what did the team believe at this date" — not "what does the system think now." Any implementation that reads current columns for a historical query answers a different and less useful question while appearing to answer the correct one.

---

## 4. Canonical Provenance Integrity

**4.1** A `CANONICAL` `DecisionEvent` record must never be silently overwritten. If new evidence warrants updating a canonical record, the update must create a `StateTransition` log entry recording the field, its previous value, and its new value. The previous value is permanently retrievable.

**4.2** When new artifact evidence arrives that may be relevant to an existing `CANONICAL` or `REVIEWED` record, the pipeline must not mutate the event. It must create an evidence flag (surfaced in the dedicated UI) and wait for human review. The human decides whether to incorporate the new evidence.

**4.3** Supersession preserves historical truth. When Decision B supersedes Decision A: Decision A's record remains intact with its original fields. Only its `epistemicState` changes (to `SUPERSEDED`), logged in `StateTransition`. A user querying for dates before the supersession will see Decision A's original content — not a modified version.

**4.4** Retraction acknowledges that a record was never valid, but it does not delete the record. A retracted record remains in the database as evidence that a misclassification occurred. It is excluded from retrieval, but its existence is auditable.

**4.5** `canonizedAt` is the authoritative timestamp of when a human reviewed and accepted a record. It is set once and never changed. It does not represent when the decision occurred — that is `event_at`.

**Rationale:** The canonical layer is trusted institutional memory. Trust requires that the record of what was believed, and when, cannot be quietly altered. "Updating" a canonical record without a trace produces an unreliable system — users cannot know whether the record represents the original understanding or a later revision.

---

## 5. Human Canonization Boundary

**5.1** No AI-extracted content becomes canonical without human confirmation and review. The pipeline may propose, extract, and pre-populate fields. A human must explicitly confirm (via the confirmation workflow) and canonize (via the dedicated UI) before a record reaches `CANONICAL` lifecycle state.

**5.2** Deep extraction runs only after a human confirms a candidate. Extraction results pre-populate the `DRAFT` record for human review. They are not authoritative until a human reviews and canonizes the record.

**5.3** AI may propose lineage edges. Humans must confirm them before they are treated as established provenance. An AI-proposed lineage edge has `confidence: 0.7` (or lower) and is not surfaced in standard retrieval until confirmed. Auto-merging entity resolution based on AI inference alone is not permitted.

**5.4** `manuallyProposed: true` on a `DecisionEvent` indicates the record was created by a human without AI involvement. These records bypass signal detection and deep extraction but must still go through canonization (a human must set `rationaleConfidence` and click canonize).

**5.5** `rationaleConfidence: UNKNOWN` is a valid, explicit canonical state. It is not a placeholder. It means a human reviewed the artifact and determined that the reasoning is genuinely unrecoverable. The system must not prevent canonization because `rationale` is null when `rationaleConfidence` is `UNKNOWN`.

**Rationale:** The canonical layer's trustworthiness depends entirely on human ownership. If AI extraction could produce canonical records without a human review step, the system would accumulate AI hallucinations presented as institutional memory. The confirmation gate is the primary quality control mechanism.

---

## 6. Retrieval Grounding

**6.1** Generated text (LLM-produced response text) is a presentation layer over retrieved canonical records. It is not authoritative. The evidence chain — the canonical records used to generate the response — is authoritative.

**6.2** Every query response must expose its evidence chain: which `DecisionEvent` records were used, their lifecycle and epistemic state, their `rationaleConfidence`, and links to source artifacts. The evidence chain must be present even when the generated text accurately summarizes it.

**6.3** When no relevant canonical records exist, the system must say so explicitly. Generating an answer from general knowledge or AI inference in the absence of canonical provenance is not permitted. "No canonical record found" is a correct and useful answer.

**6.4** Provenance gaps are first-class outputs. A gap response ("no canonical decision recorded for this system in this period") must be surfaced as meaningful operational information — not as an error, not as an empty result, and not as an invitation to speculate. The UI must present gaps as actionable: "No record found — propose one?"

**6.5** When temporal language is detected in a natural language query, temporal reconstruction must be included in the query plan unconditionally, even if the intent classifier does not select it. The rule-based detection overrides the LLM classifier for this mode.

**6.6** When classifier confidence is below 0.70, the response must include an ambiguity disclosure identifying the interpretation used and suggesting an alternate phrasing for a different interpretation.

**Rationale:** A provenance system that speculates silently when it has no canonical evidence is worse than no system — it produces false institutional memory with the appearance of authority. Explicit gap disclosure is the mechanism by which the system remains trustworthy even when incomplete.

---

## 7. Confidence Semantics

**7.1** Confidence dimensions are orthogonal and must not be collapsed. `signalConfidence` (how strongly an artifact evidences a decision), `rationaleConfidence` (how complete the extracted rationale is), `entityResolutionConfidence` (how certain we are about the artifact-to-event link), and `temporalConfidence` (how precisely `event_at` is known) measure different things. A record with low `temporalConfidence` may have high `rationaleConfidence`. They must not be averaged or merged into a single score.

**7.2** Low confidence does not imply that a decision did not occur or that the record is wrong. It implies that the evidence for the record is limited. `rationaleConfidence: LOW` means the rationale is speculative — not that it is false. Retrieval must not exclude low-confidence records by default.

**7.3** `rationaleConfidence: UNKNOWN` means a human explicitly determined the reasoning is unrecoverable from available evidence. It is not a default. It is not equivalent to "not yet reviewed." A record where `rationaleConfidence` has never been set is not canonical — the canonization gate requires this field to be explicitly set.

**7.4** The absence of a canonical record for a system or period is meaningful. It may indicate: the decision predates ingestion, no formal decision was made, or the decision was informal and unrecorded. All three are distinct operational states and must not be conflated with each other or with uncertainty in the retrieval layer.

**7.5** Confidence scores are not quality scores. A `rationaleConfidence: HIGH` decision may have been operationally wrong. A `rationaleConfidence: UNKNOWN` decision may have been the correct call. UI language must not frame confidence as a measure of decision quality.

**Rationale:** Misread confidence semantics produce two failure modes: over-trust (treating high confidence as verification of correctness) and under-retrieval (excluding low-confidence records that represent real decisions). Both produce a system that appears useful but misleads users about what they know.

---

## 8. Terminology Discipline

**8.1** The canonical vocabulary in `docs/terminology.md` is frozen. Terms that have canonical names must use those names exactly in all code, tests, comments, API response shapes, and UI labels. No synonyms.

**8.2** Enum values are frozen: `LifecycleState` (`RAW`, `DRAFT`, `REVIEWED`, `CANONICAL`, `ARCHIVED`, `REJECTED`), `EpistemicState` (`ACTIVE`, `CONTESTED`, `SUPERSEDED`, `RETRACTED`), `TriggerType` (all 7 values), `RationaleConfidence` (`HIGH`, `MEDIUM`, `LOW`, `UNKNOWN`). These values must not be abbreviated, aliased, or renamed in any layer of the stack.

**8.3** `LifecycleState` and `EpistemicState` are orthogonal concepts. `LifecycleState` tracks the record's position in the editorial pipeline (from raw detection through human canonization). `EpistemicState` tracks the decision's operational validity relative to other decisions (whether it is the current understanding or has been superseded or retracted). Conflating these two states — in code, in comments, or in UI labels — is a semantic error.

**8.4** `Artifact` and `DecisionEvent` are not synonyms. An `Artifact` is a source document (Jira ticket, Linear issue). A `DecisionEvent` is an independent event — the artifact is a witness to the event, not the event itself. Code that treats them as interchangeable misrepresents the event-centric data model.

**8.5** "Canonical" means operationally accepted by a human reviewer. It does not mean factually correct, objectively true, or permanent. Canonical records may be superseded. The term refers to epistemic status relative to the team's review process, not to ground truth.

**Rationale:** In a system where the data model encodes semantic distinctions (two state machines, event-centric records, multi-dimensional confidence), terminology drift erodes the correctness of reasoning about the system. A developer who uses "status" instead of "lifecycleState," or who treats "rejected" and "retracted" as synonyms, will introduce bugs that are invisible in tests but incorrect in production.

---

## 9. Database Discipline

**9.1** Committed migration files must never be edited. If a migration was committed — even if it has never been applied to a database — it must not be modified. To correct an error, create a new migration that applies the correction. This preserves the migration history as an audit trail.

**9.2** The `StateTransition` table and `ConfirmationAction` table are append-only by convention. No application code may issue `UPDATE` or `DELETE` against these tables. Corrections to a logged action are represented by a new log entry (e.g., a corrective `StateTransition` that records the field returning to its prior value), not by editing or deleting the incorrect row.

**9.3** The `Artifact` table is append-only by convention (see Invariant 1). No application code may issue `UPDATE` or `DELETE` against `Artifact` rows.

**9.4** Raw SQL (`prisma.$queryRaw`, `prisma.$executeRaw`) is permitted only where Prisma's query builder cannot express the operation (specifically: vector similarity search, temporal reconstruction CTEs, and the ivfflat index). Every use of raw SQL must be documented at the call site with a comment explaining why the Prisma query builder is insufficient.

**9.5** Raw SQL against `StateTransition` must use quoted camelCase column names as generated by Prisma (e.g., `"entityId"`, `"newValue"`, `"createdAt"`). The Prisma schema does not use `@map` annotations on `StateTransition` fields, so Prisma generates camelCase PostgreSQL column names. String values stored in the `"field"` column (`'lifecycle_state'`, `'epistemic_state'`) are data values and use snake_case — this is correct and must not be changed.

**9.6** The embedding column (`vector(1536)`) on `DecisionEvent` was added via a raw SQL migration because Prisma cannot express pgvector column types. All queries against this column must use `prisma.$queryRaw`. Prisma-generated query methods do not know this column exists.

**Rationale:** Migration immutability prevents scenarios where two developers apply the "same" migration from different states, producing divergent database schemas. The append-only convention on audit tables ensures that the historical record cannot be quietly revised. Raw SQL boundaries prevent accidental use of Prisma's query builder in places where it silently produces incorrect results.

---

## Invariant Enforcement

These invariants are not enforced by automated tooling in MVP (no linting rules, no runtime guards beyond the state machine). They are enforced by:

1. **Code review** — every PR must be checked against this document
2. **Subagent instructions** — every implementer subagent is instructed to read this document before writing code
3. **Session summaries** — session boundary documents repeat the critical invariants so continuity is preserved across model sessions
4. **The state machine service** — the only automated enforcement: `transitionLifecycle()` and `transitionEpistemic()` throw on invalid transitions, making the most common shortcut fail loudly

Where a future implementation is tempted to bypass an invariant for convenience, the correct response is to surface the tension explicitly — in a PR comment, a session summary, or a DONE_WITH_CONCERNS report — rather than accepting the bypass silently.
