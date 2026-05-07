# Architecture Review Response Plan

**Date:** 2026-05-07  
**Review context:** External architecture review agreed the provenance model is mature but identified adoption dynamics as the central underspecified risk. The system is designed for a world where the canonical layer is populated; the path from empty to populated is underspecified.

This document records our response to each critique: accept / partial accept / reject, what docs change, what the implementation plan changes, and what remains v2.

**Rule:** Do not rewrite docs or implement code until this plan is reviewed and approved. Each accepted critique becomes a discrete doc revision and/or plan amendment.

---

## Critique 1 — First 30/60/90 Day Adoption Strategy

**Verdict: Accept**

**Problem identified:** The architecture is designed for a system with existing canonical records. It does not address the cold-start experience: what a user sees on day 0, how to get value before the provenance graph is populated, or what onboarding flow seeds the first useful records. The empty canonical layer is a failure mode, not a transient state.

**What we agree with:** The cold-start problem is real and unaddressed. "Value before the graph is populated" is the most critical missing question. A system that provides no value until it has months of records is a system that never accumulates months of records.

**Existing coverage:** None. The architecture assumes the canonical layer exists.

**Docs to change:**
- **New:** `docs/product/adoption-playbook.md` — 30/60/90 day adoption arc; cold-start value proposition; what the system looks like at 0, 5, 20, and 50 canonical records; onboarding flow for first-time studio; seed record strategy; how early-stage provenance gaps are themselves valuable outputs
- **Update:** `docs/product/mvp-scope.md` — Add day-0 experience as an explicit design concern in the "What the MVP Delivers" section; update success criteria to include a day-0 scenario
- **Update:** `docs/product/user-flows.md` — Add Flow 7: First-Time Setup — empty state → guided to either ingest first artifact or create first manual decision → prompted to record the most recent consequential decision in their domain

**Plan to change:**
- Task 17 (Demo Seed Data): Seed must simulate a realistic 30-day studio history across multiple systems, not just technically varied demo data. Include supersession chains, decisions with null rationale, and deliberate provenance gaps. The demo should work for a "what existed before incident X?" query even on sparse data.
- Task 18 (Demo Verification): Add an explicit "empty state" verification pass — what does each UI page show before any canonical records? Empty states must be meaningful, not blank screens.
- Tasks 14–16 (UI): Every list view must have a meaningful empty state. Provenance gap disclosure is the primary value on day 0 — the system saying "no record found for this system" is itself useful output.

**Remains v2:** Guided onboarding tour, progressive feature disclosure as canonical count grows, automated first-record suggestions based on recent ticket activity.

---

## Critique 2 — Confirmation Workflow Adoption Risk

**Verdict: Accept**

**Problem identified:** Notification fatigue is the most common failure mode for human-in-the-loop systems. The architecture specifies the confirmation flow but does not specify: metrics for detecting confirmation loop failure, queue decay monitoring, or fallback UX when users ignore candidates. A growing raw/draft queue with no confirmed records is a silent failure.

**What we agree with:** This is the highest adoption risk. The confirmation loop is the critical path. If it degrades, the system produces no canonical records regardless of how well the ingestion and retrieval layers work.

**Existing coverage:** `docs/product/mvp-scope.md` success criterion 3 mentions confirmation workflow friction, but defines no metrics or decay detection mechanism.

**Docs to change:**
- **Update:** `docs/architecture/ingestion-pipeline.md` — Add "Review Queue Decay" as a named failure mode with definition: confirmation rate drops below 20% over a 14-day window, or median candidate age exceeds 7 days. Add queue health as a first-class operational concern alongside signal thresholds.
- **Update:** `docs/product/mvp-scope.md` — Update success criteria to include specific, measurable queue health metrics: weekly confirmation rate, median candidate age in queue, confirmation rate by actor. Add "queue health visible at a glance" as a UI requirement.
- **Update:** `docs/product/user-flows.md` — Add Flow 8: Queue Decay Recovery — queue health warning visible → lead sees backlog summary → bulk acknowledgment with reason (dismiss without confirmation, requires reason) → system surfaces threshold-raise recommendation if confirmation rate is persistently low.

**Plan to change:**
- Task 8 (Confirmation API): Add a queue health query endpoint: `/api/decisions/queue-health` returning candidate count, median age, and confirmation rate over trailing 14 days.
- Tasks 14–16 (UI): Add persistent queue health indicator — "N candidates awaiting review, oldest X days" — visible in the nav/header on every page, not buried in a queue tab. Confirmation queue shows candidate age alongside each item.
- Task 16 (Confirmation Queue UI): Add bulk dismissal option with required reason field (not optional). Dismissal without reason is blocked. This prevents silent queue decay while preserving the immutable action log.
- Task 17 (Demo Data): Include at least one candidate that is "stale" (>14 days old) to demonstrate the queue health indicator in the demo.

**Remains v2:** Automated notification reminders to actors who have pending candidates, per-user queue analytics dashboard, escalation to lead when queue exceeds threshold for N consecutive days, per-actor workload balancing.

---

## Critique 3 — Threshold Calibration Playbook

**Verdict: Partial Accept**

**Problem identified:** Thresholds (`SURFACE_THRESHOLD=0.70`, `STORE_THRESHOLD=0.50`) are hardcoded in MVP with no guidance on when or how to adjust them. Operators have no signal for whether the thresholds are correctly calibrated for their domain.

**What we accept:** The thresholds should be documented as operational configuration with a calibration playbook, not just as constants. Operators need to know what metrics indicate miscalibration.

**What we do not accept:** UI for threshold configuration is not MVP. Per-label threshold overrides are not MVP. These add configuration surface area without adding provenance value.

**Existing coverage:** `docs/architecture/signal-detection.md` describes false positive/negative handling but contains no calibration guidance.

**Docs to change:**
- **Update:** `docs/architecture/signal-detection.md` — Add "Threshold Calibration" section: what metrics indicate SURFACE_THRESHOLD is too low (high confirmation volume, low confirmation rate, reviewer fatigue signals); what indicates it is too high (users reporting missed decisions via manual proposal, low candidate volume despite active ticket flow); recommended calibration cadence (monthly review after the first 30 days of operation); how to read the signal score distribution against confirmation outcomes.

**Plan to change:**
- Task 5 (Signal Detection): The `SignalAssessment` record already stores `signal_score`. No schema change needed. Add a comment in the implementation that the `(signal_score, confirmation_action)` pairing is the calibration dataset — ensure the data is queryable.
- Task 13 (NL Query Orchestrator / Admin API): Add a dev-only `/api/admin/signal-stats` endpoint returning confirmation rate bucketed by signal score range (e.g., 0.50–0.60, 0.60–0.70, 0.70–0.80, 0.80+). This is the calibration dataset surfaced as an API, not a UI.

**Remains v2:** UI for threshold configuration, per-domain-label threshold overrides, automated threshold recommendation based on rolling confirmation history, visual calibration dashboard.

---

## Critique 4 — Entity Resolution MVP Constraints

**Verdict: Accept**

**Problem identified:** The architecture states conservative splitting (one artifact → one candidate) but does not specify what happens when design/engineering/QA tickets clearly refer to the same underlying decision. The safe path — possible-duplicate surfacing with manual linking — is not defined.

**What we accept:** Auto-merge remains off in MVP. Possible-duplicate surfacing as a UI affordance is the correct safe path. Manual linking via the existing lineage mechanism (`responds_to` edge) is the merge substitute.

**Existing coverage:** Conservative splitting is stated but the "possible duplicate" workflow is not designed.

**Docs to change:**
- **Update:** `docs/architecture/ingestion-pipeline.md` — Add "Possible-Duplicate Surfacing" section under candidate creation: when a new candidate's `proposedSummary` has cosine similarity > 0.85 to an existing non-REJECTED decision event, flag the candidate with a `possible_duplicate_of` metadata field (stored in `extractionMetadata` JSONB). This flag surfaces in the confirmation UI. Human resolves by: dismissing the flag, or manually linking via a `responds_to` lineage edge.
- **Update:** `docs/architecture/lineage-model.md` — Clarify that `responds_to` edges serve as the manual deduplication path in MVP. When a user determines that two candidates refer to the same decision, they link one to the other with `responds_to` and canonize only the more complete record. The other enters `ARCHIVED` lifecycle state.
- **Update:** `docs/product/user-flows.md` — Add "Possible Duplicate" handling to Flow 2 (Deep Editing): when `possible_duplicate_of` is populated, the UI surfaces a side-by-side comparison with the possible duplicate; user can dismiss or link.

**Plan to change:**
- Task 6 (Candidate Creation): After candidate is created, run a pgvector similarity check against existing non-REJECTED `DecisionEvent` records with embeddings. If similarity > 0.85, store `possibleDuplicateOf: [{ id, similarity, proposedSummary }]` in `extractionMetadata` JSONB. No schema column change needed — JSONB is sufficient.
- Task 9 (Canonization API): If `possibleDuplicateOf` is populated in `extractionMetadata`, require explicit dismissal before canonization (a `duplicateDismissed: true` flag or a lineage link must be present). Do not silently ignore it.
- Task 15 (Decision Detail UI): Render possible-duplicate warning with side-by-side summary and link to the possible duplicate record.

**Remains v2:** Automated entity resolution, merge workflow (combining fields from two records into one), multi-source corroboration scoring, cross-source entity linking.

---

## Critique 5 — Event Timestamp Uncertainty

**Verdict: Accept**

**Problem identified:** The system has `event_at` and `event_at_confidence` but no `event_at_source` documenting where the timestamp estimate came from. Temporal reconstruction does not communicate uncertainty in its output — it treats all canonical events identically regardless of how well-known their timestamps are.

**What we accept:** `event_at_source` is a valuable addition that makes timestamp provenance auditable. Temporal reconstruction should surface confidence alongside results, not filter on it.

**Existing coverage:** `docs/architecture/confidence-model.md` defines `event_at_confidence` (high/medium/low) but notes it "does not currently affect temporal reconstruction query results" and defers weighting to v2. `docs/architecture/temporal-reconstruction.md` does not specify how uncertainty is communicated.

**Schema change required:** Add `eventAtSource String?` to `DecisionEvent`. This requires a new migration (not amending the existing init migration).

**Docs to change:**
- **Update:** `docs/architecture/event-model.md` — Add `event_at_source` field: nullable text, documents where the timestamp estimate originated (e.g., `"comment timestamp on GDE-001"`, `"ticket resolvedAt"`, `"human estimate during canonization"`, `"unknown — inferred from context"`). Populated during deep extraction; may be revised during deep editing.
- **Update:** `docs/architecture/temporal-reconstruction.md` — Add "Uncertainty Disclosure" to reconstruction output specification: each result in a temporal reconstruction response includes `event_at_confidence` and `event_at_source`. Events with `event_at_confidence: low` or `event_at: null` are included in results but labeled with uncertainty. The reconstruction algorithm must not silently omit low-confidence events — their uncertainty is the meaningful information.

**Plan to change:**
- Task 2 (Schema): Already committed. Requires a new migration (Task 2.5 effectively) adding `eventAtSource String?` to `DecisionEvent`. This migration should be added before Task 3 proceeds, since Task 3 (state machine) will set up the transition service that references the full DecisionEvent schema.
- Task 7 (Deep Extraction): Extraction prompt must ask for `event_at_source` text alongside `event_at` estimate. The `ExtractionResult` type must include `eventAtSource: string | null`.
- Task 12 (Temporal Reconstruction): `TemporalReconstructionResult` type must include `eventAtConfidence` and `eventAtSource`. Query results surface these fields. Reconstruction response text should note when low-confidence events are included.
- Task 17 (Demo Data): Include decisions with `LOW` and `UNKNOWN` `event_at_confidence` and differing `event_at_source` values to demonstrate uncertainty handling in the demo.

**Remains v2:** Granular operational timestamps (discussed_at, decided_at, approved_at, deployed_at — already in `docs/product/future-directions.md`). Timestamp-weighted temporal reconstruction ranking.

---

## Critique 6 — NL Query Guardrails

**Verdict: Accept**

**Problem identified:** The intent classifier is a single point of failure for temporal queries. If it misclassifies a temporal query as a semantic search, the user gets an answer that ignores historical state. The architecture has no rule-based safeguards and no ambiguity disclosure.

**What we accept:** Rule-based temporal language detection as a pre-classification step. Mandatory temporal reconstruction inclusion when temporal language is detected, regardless of classifier output. Ambiguity disclosure when classifier confidence is below threshold.

**Existing coverage:** `docs/architecture/retrieval-architecture.md` specifies the four retrieval modes and intent classification, but no guardrails or ambiguity handling.

**Docs to change:**
- **Update:** `docs/architecture/retrieval-architecture.md` — Add "Query Guardrails" section before intent classification: (1) rule-based temporal language detection runs first — if query contains temporal indicators (before/after/as of/during/when/prior to/at the time of + date references or named events), temporal reconstruction is included in the query plan unconditionally; (2) intent classifier confidence below 0.70 triggers ambiguity disclosure in the response ("I interpreted this as [mode]. If you meant [alternate mode], try rephrasing as [example].").

**Plan to change:**
- Task 13 (NL Query Orchestrator): Add `detectTemporalLanguage(query: string): boolean` — regex + keyword matching before the LLM intent classifier. If true, `TEMPORAL_RECONSTRUCTION` is added to the query plan unconditionally, even if the classifier does not select it. Add `classifierConfidence: number` to the intent classification output schema; if below 0.70, the orchestrator appends an ambiguity disclosure section to the response.

**Remains v2:** Multi-turn query refinement, user feedback on intent classification, learned query pattern vocabulary per studio domain.

---

## Critique 7 — Confidence Model UX

**Verdict: Accept**

**Problem identified:** The multi-dimensional confidence model (five dimensions) is correct architecturally but would be confusing to users if presented as-is. Users need a single readable signal with expandable detail, not five parallel scores.

**What we accept:** Internal model stays multi-dimensional. UI presentation collapses to a primary label (high/medium/low/unknown) with expandable dimensional breakdown. The primary dimension varies by context: signal confidence at triage, rationale confidence at canonization and query results.

**Existing coverage:** `docs/architecture/confidence-model.md` specifies the five dimensions clearly but has no UI presentation guidance. It does note correctly that labels like "well-documented" are better than "high quality."

**Docs to change:**
- **Update:** `docs/architecture/confidence-model.md` — Add "UI Presentation Layer" section: (1) primary display is a single label derived from the most relevant dimension for the current context; (2) expandable "show confidence detail" reveals the dimensional breakdown; (3) context-to-primary-dimension mapping: confirmation queue → signal confidence; deep editing and canonization → rationale confidence; query results → rationale confidence + epistemic state label; lineage display → lineage confidence; (4) label vocabulary: "Well-documented" (high), "Partially documented" (medium), "Weakly documented" (low), "Reasoning lost" (unknown) — these are more accurate than raw enum values.

**Plan to change:**
- Task 15 (Decision Detail UI): Confidence displayed as a single primary label ("Well-documented", "Partially documented", etc.) with an expandable "show confidence detail" section listing all relevant dimensions with values.
- Task 16 (Confirmation Queue UI): Show signal confidence as the sole confidence indicator at triage stage. Rationale confidence is not surfaced until the deep editing stage — it hasn't been set yet.

**Remains v2:** Confidence trend visualization over time, cross-decision confidence comparison, confidence history log.

---

## Critique 8 — Extraction Span Practicality

**Verdict: Accept**

**Problem identified:** Character offsets (`start`, `end`) are fragile — they depend on the exact artifact version content and become stale if the artifact evolves. The MVP should not rely on offsets for core trust. The stable reference is: `artifact_id + comment_id + quote text`.

**What we accept:** Quote text is the primary span reference. Offsets are best-effort metadata. "Show source quote" UI affordance renders the `quote` field, not a highlight reconstructed from offsets. `start`/`end` fields become optional in the `ExtractionSpan` type.

**Existing coverage:** `docs/architecture/extraction-provenance.md` already acknowledges offset staleness as a limitation ("If the source artifact changes after extraction, character offsets may become stale"). The critique is that the architecture treats offsets as the primary reference despite this acknowledged limitation.

**Docs to change:**
- **Update:** `docs/architecture/extraction-provenance.md` — Revise to clarify the reference hierarchy: (1) `comment_id + quote` is the primary stable reference for MVP; (2) `start`/`end` offsets are optional secondary metadata — best-effort, not relied upon for trust; (3) "Show source quote" renders `quote` directly, not a highlight reconstructed from offsets; (4) an unidentifiable span records `comment_id: null, quote: null` — this is the explicit signal that the interpretation is holistic rather than directly quoted.

**Plan to change:**
- Task 7 (Deep Extraction): Revise the `ExtractionSpan` TypeScript type to make `start` and `end` optional (`start?: number | null`, `end?: number | null`) and `quote` required for spans that have a comment reference (`quote: string | null` but documented as required when `comment_id` is present). Extraction prompt must ask for `quote` as the primary output; offsets as optional.
- Task 15 (Decision Detail / Evidence Chain UI): "Show source quote" renders the `quote` field. Do not attempt offset-based highlighting. For holistic spans (quote: null), display "interpreted from overall discussion context."

**Remains v2:** Normalized `extraction_evidence` table (already in `docs/product/future-directions.md`), offset-based highlighting, cross-decision evidence reuse queries.

---

## Critique 9 — Lineage Confidence Decay: Scope Reduction

**Verdict: Accept**

**Problem identified:** Lineage confidence decay requires a scheduled background job. Implementation cost is non-trivial for MVP. The value is near-zero until the lineage graph has meaningful density — decay on a sparse graph has no observable effect. This is theoretical completeness that does not improve MVP adoption or demo clarity.

**What we accept:** Remove lineage confidence decay from MVP scope entirely. Lineage confidence is static after edge creation: human-confirmed edges = 1.0, AI-proposed edges = 0.7 at creation. Edges below 0.4 are not part of the MVP confidence range, so the traversal filter (`confidence >= 0.4`) still applies but is not fed by decay.

**Existing coverage:** `docs/architecture/confidence-model.md` specifies decay explicitly ("Inferred lineage edges that are never confirmed are gradually downweighted over time"). This must be revised.

**Docs to change:**
- **Update:** `docs/architecture/confidence-model.md` — Revise the Lineage Confidence section: decay is explicitly deferred to v2. Lineage confidence is static after creation: 1.0 (human-confirmed or human-created), 0.7 (AI-inferred with supporting evidence), 0.4 (speculative). Edges below 0.4 excluded from standard traversal.
- **Update:** `docs/product/non-goals.md` — Add lineage confidence decay scheduler to the deferred list.
- **Update:** `docs/product/future-directions.md` — Add lineage confidence decay as a future direction with v1 dependency: "Lineage graph must have meaningful density (>100 edges) before decay has observable effect."

**Plan to change:**
- Task 11 (Lineage Traversal): Confirm no decay scheduler is referenced. Static confidence values only. The `confidence >= 0.4` filter in the lineage CTE remains correct as the traversal floor.

**Remains v2:** Confidence decay scheduler, configurable decay rate, investigation mode for sub-0.4 edges.

---

## Schema Changes Required

Two critiques require schema changes beyond what was committed in Task 2. Since no database exists yet, a new migration is the correct path — do not amend existing migrations.

| Change | Source | Column | Type | Migration timing |
|---|---|---|---|---|
| `eventAtSource` | Critique 5 | `DecisionEvent.eventAtSource` | `String?` (nullable text) | Before Task 3 |

**Not requiring schema columns:**
- Possible-duplicate flagging (Critique 4): stored in `extractionMetadata` JSONB on `DecisionEvent` — no new column
- Queue health metrics (Critique 2): derived from existing `StateTransition` and `ConfirmationAction` tables — no new column
- Confidence UX (Critique 7): presentation-layer change only
- Extraction span `start`/`end` optional (Critique 8): TypeScript type change only, JSONB structure already flexible

---

## Summary Table

| # | Critique | Verdict | New Doc | Doc Updates | Schema | Plan Tasks Affected |
|---|---|---|---|---|---|---|
| 1 | 30/60/90 adoption | Accept | adoption-playbook.md | mvp-scope, user-flows | None | 14–18 |
| 2 | Confirmation fatigue | Accept | — | ingestion-pipeline, mvp-scope, user-flows | None | 8, 14–17 |
| 3 | Threshold calibration | Partial | — | signal-detection, mvp-scope | None | 5, 13 |
| 4 | Entity resolution | Accept | — | ingestion-pipeline, user-flows, lineage-model | None (JSONB) | 6, 9, 15 |
| 5 | Timestamp uncertainty | Accept | — | event-model, temporal-reconstruction | `eventAtSource` column | 7, 12, 17 |
| 6 | NL query guardrails | Accept | — | retrieval-architecture | None | 13 |
| 7 | Confidence UX | Accept | — | confidence-model | None | 15, 16 |
| 8 | Extraction span practicality | Accept | — | extraction-provenance | None (type only) | 7, 15 |
| 9 | Lineage decay scope | Accept | — | confidence-model, non-goals, future-directions | None | 11 |

---

## Recommended Execution Order

1. **Approve this plan** — confirm verdicts and scope of doc changes
2. **Schema migration** — add `eventAtSource` column before Task 3 proceeds (Task 3's state machine tests reference the schema; better to finalize schema first)
3. **Doc revisions** — update architecture and product docs per the table above (can happen in parallel with Task 3 if schema is settled)
4. **Plan amendments** — update `docs/superpowers/plans/2026-05-07-mvp-provenance-system.md` to reflect plan changes per the table above
5. **Resume Task 3** — once schema is finalized and plan is amended

Nothing in this review requires rethinking the core architecture. The provenance model, state machines, and retrieval architecture are confirmed sound. The changes are additive: adoption mechanics, operational visibility, and a small number of UX refinements.
