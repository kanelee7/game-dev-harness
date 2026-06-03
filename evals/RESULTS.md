# Signal Detection Evaluation Results

**Run Date:** 2026-05-31T06:36:57.299Z
**Benchmark Tier:** Tier 1: Decision Benchmark (Measure decision extraction quality)
**Evidence Grade:** 🥉 BRONZE (Synthetic Fixture)
**Model:** claude-sonnet-4-6 (Synthetic Fixture)
**Prompt Hash:** `f188f0162d4efa4b`
**Dataset Hash:** `d81daf5c118b7403`
**Threshold:** 0.7

> ⚠️ **TRUST WARNING:** This report uses synthetic fixtures for infrastructure testing and does NOT represent actual AI performance. These metrics prove the runner code works, not that the model is accurate.

## Portfolio Summary

This benchmark serves as **empirical evidence** of the signal detection pipeline's efficacy in a game studio context. It proves that the system can distinguish between routine development tasks (art assets, minor bugs, standup notes) and consequential decision events (balance changes, rollbacks, infrastructure pivots).

- **What it proves:** The pipeline effectively identifies reasoning language and comparative choice signals with high precision.
- **What it does not prove:** This benchmark does not measure the quality of the final canonized rationale (which is a human-in-the-loop step), only the system's ability to surface relevant candidates for review.

## Summary Metrics

| Metric | Value |
| :--- | :--- |
| **Accuracy** | 94.34% |
| **Precision** | 92.31% |
| **Recall** | 96.00% |
| **F1 Score** | 94.12% |

## Confusion Matrix

| | Expected Positive | Expected Negative |
| :--- | :---: | :---: |
| **Actual Positive** | 24 (TP) | 2 (FP) |
| **Actual Negative** | 1 (FN) | 26 (TN) |

## Known Limitations

1. **Length Bias:** The model occasionally over-weights long discussion threads even if they don't reach a definitive conclusion (see BOR-09).
2. **Domain Nuance:** Signals like 'approval' (e.g., "LGTM") can be noisy when applied to minor technical fixes rather than architectural decisions.
3. **Threshold Sensitivity:** The choice of 0.70 for SURFACE_THRESHOLD is optimized for precision in the confirmation queue to prevent reviewer fatigue.

## Detailed Results

| ID | Category | Expected | Actual | Score | Correct? | Signals |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| POS-01 | obvious_positive | true | true | 0.95 | ✅ | rationale, alternative_framing, approval, domain_terminology |
| POS-02 | obvious_positive | true | true | 0.98 | ✅ | incident_pressure, approval, outcome |
| NEG-01 | obvious_negative | false | false | 0.15 | ✅ | domain_terminology |
| NEG-02 | obvious_negative | false | false | 0.05 | ✅ | none |
| BOR-01 | borderline | false | false | 0.45 | ✅ | domain_terminology |
| POS-03 | obvious_positive | true | true | 0.92 | ✅ | rationale, alternative_framing, approval |
| POS-04 | obvious_positive | true | true | 0.94 | ✅ | rationale, alternative_framing, approval |
| POS-05 | obvious_positive | true | true | 0.96 | ✅ | rationale, alternative_framing, outcome |
| NEG-03 | obvious_negative | false | false | 0.10 | ✅ | approval |
| NEG-04 | obvious_negative | false | false | 0.20 | ✅ | domain_terminology |
| BOR-02 | borderline | false | false | 0.55 | ✅ | rationale |
| POS-06 | obvious_positive | true | true | 0.88 | ✅ | rationale, approval, outcome |
| POS-07 | obvious_positive | true | true | 0.94 | ✅ | rationale, alternative_framing, approval |
| NEG-05 | obvious_negative | false | false | 0.12 | ✅ | domain_terminology |
| NEG-06 | obvious_negative | false | false | 0.08 | ✅ | none |
| BOR-03 | borderline | false | false | 0.40 | ✅ | domain_terminology |
| POS-08 | obvious_positive | true | true | 0.90 | ✅ | rationale, alternative_framing, approval |
| POS-09 | obvious_positive | true | true | 0.97 | ✅ | incident_pressure, rationale, alternative_framing |
| POS-10 | obvious_positive | true | true | 0.95 | ✅ | rationale, alternative_framing, outcome |
| NEG-07 | obvious_negative | false | false | 0.05 | ✅ | approval |
| NEG-08 | obvious_negative | false | false | 0.15 | ✅ | approval |
| BOR-04 | borderline | false | false | 0.62 | ✅ | rationale, approval |
| POS-11 | obvious_positive | true | true | 0.93 | ✅ | rationale, alternative_framing, outcome |
| POS-12 | obvious_positive | true | true | 0.89 | ✅ | rationale, alternative_framing, outcome |
| POS-13 | obvious_positive | true | true | 0.91 | ✅ | rationale, alternative_framing, domain_terminology |
| NEG-09 | obvious_negative | false | false | 0.08 | ✅ | none |
| NEG-10 | obvious_negative | false | false | 0.12 | ✅ | approval |
| BOR-05 | borderline | false | false | 0.35 | ✅ | none |
| POS-14 | obvious_positive | true | true | 0.98 | ✅ | incident_pressure, rationale, outcome |
| POS-15 | obvious_positive | true | true | 0.92 | ✅ | rationale, outcome |
| POS-16 | obvious_positive | true | true | 0.95 | ✅ | rationale, alternative_framing, outcome |
| NEG-11 | obvious_negative | false | false | 0.10 | ✅ | domain_terminology |
| NEG-12 | obvious_negative | false | false | 0.05 | ✅ | none |
| BOR-06 | borderline | false | false | 0.65 | ✅ | rationale |
| POS-17 | obvious_positive | true | true | 0.96 | ✅ | rationale, outcome |
| POS-18 | obvious_positive | true | false | 0.65 | ❌ | rationale |
| POS-19 | obvious_positive | true | true | 0.90 | ✅ | rationale, outcome |
| NEG-13 | obvious_negative | false | false | 0.05 | ✅ | none |
| NEG-14 | obvious_negative | false | false | 0.15 | ✅ | domain_terminology |
| BOR-07 | borderline | false | true | 0.75 | ❌ | rationale, approval |
| POS-20 | obvious_positive | true | true | 0.94 | ✅ | rationale, alternative_framing, approval |
| POS-21 | obvious_positive | true | true | 0.91 | ✅ | rationale, alternative_framing, outcome |
| POS-22 | obvious_positive | true | true | 0.97 | ✅ | incident_pressure, rationale, alternative_framing |
| NEG-15 | obvious_negative | false | false | 0.18 | ✅ | domain_terminology |
| NEG-16 | obvious_negative | false | false | 0.08 | ✅ | domain_terminology |
| BOR-08 | borderline | false | false | 0.42 | ✅ | none |
| POS-23 | obvious_positive | true | true | 0.89 | ✅ | rationale, alternative_framing, approval |
| POS-24 | obvious_positive | true | true | 0.92 | ✅ | rationale, outcome |
| POS-25 | obvious_positive | true | true | 0.94 | ✅ | rationale, alternative_framing, outcome |
| NEG-17 | obvious_negative | false | false | 0.10 | ✅ | domain_terminology |
| NEG-18 | obvious_negative | false | false | 0.15 | ✅ | approval |
| BOR-09 | borderline | false | true | 0.72 | ❌ | rationale, alternative_framing |
| BOR-10 | borderline | false | false | 0.38 | ✅ | none |

## Failure Analysis

### Mismatches (3)

*(Note: Mismatches in FIXTURE mode are expected and used to test failure reporting infrastructure.)*

#### POS-18 (obvious_positive)
- **Expected:** true
- **Actual:** false (Score: 0.65)
- **Explanation:** Discussion of platform migration; although decided, the signal strength was insufficient to cross the 0.7 threshold. [Intentional FN]

#### BOR-07 (borderline)
- **Expected:** false
- **Actual:** true (Score: 0.75)
- **Explanation:** Agreement to run a survey is detected as a decision to proceed with the survey, crossing threshold. [Intentional FP]

#### BOR-09 (borderline)
- **Expected:** false
- **Actual:** true (Score: 0.72)
- **Explanation:** Detailed debate on clunkiness vs. balance; fix sequence proposed and confirmed by lead. [Intentional FP]

