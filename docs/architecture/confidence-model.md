# Confidence Model

## Overview

Confidence in this system is not a single scalar — it is a multi-dimensional model that tracks trustworthiness at different layers of the provenance chain. Different components of confidence answer different questions and should not be collapsed into a single field.

---

## Five Confidence Dimensions

### 1. Signal Confidence

**What it measures:** How strongly does the source artifact indicate that a decision occurred?

**Stored in:** `signal_assessments.signal_score` (float, 0.0–1.0)

**Set by:** LLM signal classification pass at ingest time

**Semantics:**
- Near 1.0: multiple strong signals present (rationale language, alternative framing, approval markers, change coupling)
- 0.70–0.85: meaningful signals but not comprehensive
- 0.50–0.70: some signals, worth storing but not actively surfaced
- Below 0.50: no candidate created

Signal confidence is specific to an artifact version at a point in time. If the artifact evolves and is re-assessed with a newer model, a new `signal_assessments` row is created with its own score. Prior scores are not modified.

Signal confidence directly influences the `confidence_score` on the initial candidate `decision_event`.

---

### 2. Rationale Confidence

**What it measures:** How complete and trustworthy is the extracted rationale for this decision?

**Stored in:** `decision_events.rationale_confidence` (enum)

**Set by:** Human during deep editing (post-confirmation, pre-canonization)

**Values:**

| Value | Meaning |
|---|---|
| `high` | Rationale is explicitly stated in the artifact, well-evidenced |
| `medium` | Rationale is inferable from context with reasonable confidence |
| `low` | Rationale is speculative — extracted from weak signals |
| `unknown` | Rationale cannot be recovered from available evidence |

`unknown` is a valid, explicit canonical state. It is not a default or a placeholder — it means a human reviewed the artifact and determined that the reasoning is genuinely unrecoverable. A canonical record with `rationale_confidence: unknown` and `rationale: null` is a legitimate and useful provenance artifact: it records that a decision occurred and that its reasoning is lost.

This distinction matters for retrieval: a query about the rationale for a decision should surface the `unknown` result explicitly, not silently omit it. Returning nothing is worse than returning "we don't know why."

---

### 3. Entity Resolution Confidence

**What it measures:** How certain is the system that a given artifact references a specific existing decision event (rather than being a separate event)?

**Stored in:** `decision_sources.confidence` (float, per source-event link)

**Set by:** System at link creation; updated to 1.0 when human confirms

**Semantics:**
- 1.0: human-confirmed link or explicit cross-reference (Jira issue link, Linear related issue)
- 0.5–0.8: AI-inferred by temporal proximity and semantic similarity (not yet confirmed)
- 0.1–0.4: speculative overlap only

Human confirmation promotes the link to 1.0. Human rejection creates a `confirmation_actions` record with `action: rejected_link` and the link confidence is set to 0.0 (retained as a known-false inference, not deleted).

**The asymmetry of costs:** A low entity resolution confidence that produces a false merge is more damaging than a false split. False merges corrupt rationale and produce inflated corroboration scores that appear trustworthy. The conservative bias — create a separate candidate when uncertain — is a direct consequence of this asymmetry.

---

### 4. Lineage Confidence

**What it measures:** How trustworthy is a specific lineage edge between two decision events?

**Stored in:** `lineage_edges.confidence` (float)

**Set by:** System at edge creation; updated to 1.0 when human confirms

**Semantics:**
- 1.0: human-created or human-confirmed
- 0.5–0.8: AI-inferred with meaningful supporting evidence
- 0.1–0.4: speculative (temporal proximity, keyword overlap)

**Lineage confidence is static after edge creation in MVP.** Values:
- 1.0: human-created or human-confirmed
- 0.7: AI-inferred with meaningful supporting evidence
- 0.4: speculative (temporal proximity, keyword overlap)

Edges with confidence below 0.4 are excluded from standard lineage traversal. They appear only in investigation mode.

Confidence decay — gradual downweighting of unconfirmed AI-inferred edges — is explicitly deferred to v2. The lineage graph in MVP is not yet dense enough for decay to have observable effect. Decay will be introduced once the graph has sufficient coverage to make the distinction between confirmed and long-unconfirmed edges meaningful.

**False-inference records:** Rejected lineage proposals are stored as `confirmation_actions` with `action: rejected_link`. These records feed back into the lineage inference model to avoid re-proposing the same incorrect relationships.

---

### 5. Temporal Confidence

**What it measures:** How certain is the `event_at` timestamp estimate?

**Stored in:** `decision_events.event_at_confidence` (enum: `high`, `medium`, `low`)

**Set by:** Deep extraction pass at confirmation time; may be adjusted by human

**Semantics:**

| Value | Meaning |
|---|---|
| `high` | `event_at` is precisely known from artifact timestamps |
| `medium` | `event_at` is estimated from comment timestamps and context — probably correct within days |
| `low` | `event_at` is approximate — correct within weeks or months |

Temporal confidence does not currently affect temporal reconstruction query results (all canonical events are included regardless of `event_at_confidence`). Whether to weight reconstruction results by this confidence is an open design question for v2. For now, the field is surfaced to users in the UI so they can judge the temporal accuracy of a specific result.

---

## How Confidence Flows Through the Pipeline

```
Artifact ingested
        │
        ▼
Signal confidence assigned (signal_assessments.signal_score)
        │
        ▼
Candidate created with confidence_score = f(signal_score)
        │
        ▼
Human confirms
        │
        ▼
Deep extraction runs:
  - rationale_confidence set by extraction model, adjusted by human
  - event_at_confidence set by extraction model, adjusted by human
  - entity resolution confidence set per link if multi-source
        │
        ▼
Human canonizes:
  - rationale_confidence must be explicitly set (cannot be null/unset)
  - Record enters canonical layer
        │
        ▼
Lineage links proposed:
  - lineage confidence = 0.5–0.8 (inferred) or 1.0 (human-created)
  - Decay if unconfirmed over time
```

---

## What Confidence Is Not

Confidence in this system is not a measure of whether the decision was a good one. It measures the epistemic quality of the *record* — how well we know what happened and why.

A `rationale_confidence: high` decision may have been a poor choice. A `rationale_confidence: unknown` decision may have been the right call. Confidence measures provenance quality, not decision quality.

This distinction matters for how the UI presents confidence indicators. Labels like "well-documented" or "poorly documented" are more accurate and less misleading than "high quality" or "low quality."

---

## UI Presentation Layer

The confidence model is multi-dimensional internally. The UI collapses it to a primary readable label with expandable detail.

### Primary Display Label

Each context surfaces a single confidence label derived from the most relevant dimension:

| Context | Primary dimension | Label examples |
|---|---|---|
| Confirmation queue | Signal confidence | Surfaced with "strong signal" / "weak signal" indicator per candidate |
| Deep editing view | Rationale confidence | "Well-documented", "Partially documented", "Weakly documented", "Reasoning lost" |
| Canonization gate | Rationale confidence | Required setting, blocks canonization if unset |
| Query results | Rationale confidence | Shown per cited event in evidence chain |
| Lineage display | Lineage confidence | "Human-confirmed link" / "AI-suggested link" |

**Label vocabulary:**

| Rationale confidence value | User-facing label |
|---|---|
| `HIGH` | Well-documented |
| `MEDIUM` | Partially documented |
| `LOW` | Weakly documented |
| `UNKNOWN` | Reasoning lost |

"Reasoning lost" (not "unknown" or "low quality") is the accurate framing. The rationale is not absent from the record — it is genuinely unrecoverable from available evidence, and a human made that determination explicitly.

### Expandable Detail

Every confidence label is expandable into the dimensional breakdown:
- Signal confidence: `0.82 — strong rationale and alternative framing signals detected`
- Rationale confidence: `HIGH — rationale is explicitly stated in comment-842`
- Entity resolution confidence: `1.0 — human-confirmed link`
- Temporal confidence: `MEDIUM — estimated from last comment timestamp`

This detail is visible on hover or expand. It is not shown by default. Most users do not need the breakdown; reviewers and leads do.

### Confidence Is Not a Quality Score

UI language must not imply that "well-documented" means the decision was good, or that "reasoning lost" means the decision was wrong. Confidence measures the epistemic quality of the *record*, not the operational quality of the *decision*.

Use labels like "documentation coverage" or "provenance completeness" rather than "quality" in any UI text near these labels.

---

## Architectural Risk

**Confidence inflation:** If the system makes it easy to click through confidence fields without reviewing them, canonical records will accumulate inflated confidence scores that don't reflect actual review quality. The canonization workflow must make confidence fields explicit required choices, not optional additions. A canonical record with `rationale_confidence: null` should not be possible.

**Signal score anchoring:** Human reviewers may be anchored by the system's signal score when editing extracted fields. A high signal score may cause reviewers to rubber-stamp an incorrect rationale rather than correcting it. The UI should present the signal score as a routing indicator ("why did the system surface this?") rather than as a quality indicator of the extracted content.
