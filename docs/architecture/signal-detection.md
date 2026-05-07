# Signal Detection

## Purpose

Signal detection is the pipeline's first AI step. It classifies whether a meaningful decision signal is present in an artifact. It does not extract the decision — it proves presence and estimates strength.

This separation is intentional. Extracting full decision structure at ingest time bakes AI interpretations into the record before any human has reviewed them. Signal detection defers semantic extraction to a later stage where a human is already engaged.

## Two-Stage Approach

### Stage A: Rule-Based Pre-Filter

Eliminates obvious non-decisions before any LLM call. See [ingestion-pipeline.md](ingestion-pipeline.md) for filter criteria.

The pre-filter exists because spending LLM inference on every artifact creates two problems: cost and trust. A high false-positive rate on signal proposals degrades team confidence quickly.

### Stage B: LLM Signal Classification

Applied only to artifacts that pass the pre-filter.

The prompt is a constrained classification task, not open-ended summarization. It asks specifically:
- Was a choice made in this discussion?
- Is there stated or implied reasoning for the choice?
- Were alternatives mentioned?
- Was there an affirmative closure (approval, decision, resolution)?

This structure produces more consistent signal scores than asking the model to summarize or assess the document freely.

## Signal Types

Seven typed signals. Detected signals are stored as an array in `signal_assessments.detected_signals`.

| Signal Type | What It Detects | Strength |
|---|---|---|
| `rationale` | Reasoning language: "because", "in order to", "we chose X", "this addresses" | High |
| `alternative_framing` | Comparative choice: "instead of", "we considered X but went with Y", "option A vs B" | Very high — indicates deliberate decision |
| `approval` | Affirmative closure: "LGTM", "approved", "going with this", status → done/approved | Medium |
| `outcome` | Consequence framing: "this should fix", "expected impact on", "after this change" | High |
| `incident_pressure` | Emergency context: "hotfix", "P0", "production issue", "rollback", "urgent" | High — implies reactive trigger |
| `change_coupling` | References to actual state changes: commit SHAs, parameter values named, version diffs | High — grounds decision to artifact |
| `domain_terminology` | Game system terms: balance, TTK, damage, economy, drop rate, cooldown (configurable) | Domain-specific — increases confidence in relevance |

`alternative_framing` is the most valuable signal when present. It indicates the team consciously chose between options — the decision was deliberate, not default.

## Signal Score

A float between 0.0 and 1.0. Derived from the combination and weight of detected signal types. No single signal type guarantees a high score; the combination matters.

Approximate weighting logic:
- `alternative_framing` present: strong upward contribution
- Multiple high-strength signals: multiplicative confidence
- Only `approval` or only `domain_terminology`: insufficient alone
- `incident_pressure` + `change_coupling`: high confidence of incident-driven decision

The exact scoring formula is model-prompt-specific and versioned. See Model Versioning below.

## Output Record

One `signal_assessments` row per detection run:

```
artifact_id          — FK to the artifact assessed
signal_score         — 0.0 to 1.0
detected_signals     — JSONB array of signal type strings
signal_explanation   — 1–2 sentence human-readable rationale for the score
model_version        — e.g., "signal-detector-v1.2"
prompt_hash          — hash of the exact prompt template used
assessed_at          — timestamp
```

The assessment row is immutable. If signal detection is re-run (new model version, re-assessment after artifact evolution), a new row is created. Prior assessments are retained.

## Model Versioning Discipline

`model_version` and `prompt_hash` are required fields on every `signal_assessments` row. This enables:

1. **Re-processing:** Run detection on previously assessed artifacts with a new model without touching existing assessments. Compare distributions across model versions to verify improvement without regression.

2. **Audit:** Any canonical decision can trace back to which model version proposed it as a candidate.

3. **Training data:** The pairing of (signal_assessment, confirmation_action) is the training signal for improving detection. Model version tracking makes this pairing interpretable.

## False Positive Handling

When a human clicks Reject on a confirmation notification:
- An immutable `confirmation_actions` record is created with `action: rejected`
- The candidate `decision_event` transitions to `lifecycle_state: rejected`
- The rejected signal pattern (artifact type + detected signals) is stored for feedback

If a specific artifact type or ticket pattern accumulates repeated rejections, this informs pre-filter tuning. A rejection pattern can be promoted to a rule-based pre-filter exclusion without changing the LLM model.

Rejection records are never deleted. They are the negative training signal for improving detection precision over time.

## False Negative Handling

Two mechanisms for capturing decisions the pipeline missed:

**Manual proposal:** Any artifact can be manually nominated as a decision from the dedicated UI, even if it scored below the signal threshold or was never assessed. Creates a candidate with `manually_proposed: true` and `signal_score: null`. Bypasses signal detection entirely. Goes directly to confirmation.

**Retroactive feedback:** When a user links a canonical decision to an artifact that was not detected, the artifact receives a `missed_detection_flag`. This flag contributes to threshold calibration and model improvement.

Both mechanisms produce immutable feedback records. The pipeline must not develop an "AI visibility bias" — where only AI-detected decisions ever become canonical. Manual proposal prevents this.

## What Remains Raw After Signal Detection

Everything that constitutes semantic interpretation stays raw until confirmation:

- Rationale text (stays in `artifacts.parsed_content`)
- Trigger type (only a provisional hint is attached to the candidate)
- Affected game systems
- Alternatives considered and why they were rejected

Signal detection proves presence. It does not extract meaning. This boundary is the primary defense against hallucinated interpretations entering the canonical layer.

---

## Threshold Calibration

Signal thresholds are operational configuration, not permanent constants. They require calibration as the system accumulates data about what the team actually confirms vs. rejects.

### The Calibration Dataset

Every `(signal_assessment, confirmation_action)` pairing is a calibration data point. The signal assessment records the score and detected signals. The confirmation action records what the human decided. Together they reveal: at what signal score range does the team confirm? At what range do they reject?

This dataset is queryable via `/api/admin/signal-stats` (dev-only), which returns confirmation rate by signal score bucket (e.g., 0.50–0.60, 0.60–0.70, 0.70–0.80, 0.80+).

### When to Calibrate

- **First calibration:** Day 30 — after the first month of operation when there are enough signal assessments to see a distribution. Do not calibrate before day 30.
- **Subsequent calibrations:** Monthly for the first 6 months, then quarterly once the distribution is stable.
- **Trigger-based recalibration:** if queue health metrics cross a warning threshold (see adoption-playbook.md), calibrate immediately.

### Reading the Distribution

**surface_threshold too low (threshold should be raised):**
- Most candidates scoring 0.70–0.75 are being rejected by humans
- Ignored candidate ratio is >40% (team is seeing candidates they don't consider decisions)
- Lead designer reports "too many irrelevant suggestions"

**surface_threshold too high (threshold should be lowered):**
- Users are frequently using manual proposal (Flow 5) for tickets that should have been surfaced automatically
- Teams report that the system "missed" decisions that appear obviously decision-worthy in hindsight
- Signal score distribution shows few candidates above threshold despite active ticket flow

### Domain-Specific Calibration

Incident-labeled tickets (`hotfix`, `P0`, `P1`, `incident`) warrant a lower effective surface_threshold (higher recall priority). The cost of missing an incident-driven decision — where rationale is especially important for post-incident review — is higher than the cost of surfacing a marginal candidate.

Design-authored and planned decisions tolerate a higher threshold. The team is more likely to have made these decisions deliberately and to know what they decided without needing the system to surface it.

Adjustment approach: apply a label-specific score multiplier at the candidate proposal stage. A `hotfix`-labeled ticket with a raw signal score of 0.65 gets surfaced because the multiplier brings it above threshold; a design ticket with the same score does not.

### What NOT to Calibrate In MVP

- Per-user threshold overrides (v2)
- Automated threshold adjustment based on rolling metrics (v2)
- Domain label discovery (domain labels are configured by admin, not auto-discovered)
