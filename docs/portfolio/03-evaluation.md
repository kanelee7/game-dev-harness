# Evaluation: Performance Observations

## Overview
The performance of the decision provenance system is observed through a benchmarking framework. This framework evaluates the system's ability to identify signals (consequential decisions) from background noise (routine tasks).

## Metrics Summary
Based on the Tier 1 Decision Benchmark (run on 2026-05-31), the system demonstrated the following performance metrics:

| Metric | Result | Interpretation |
| :--- | :--- | :--- |
| **Accuracy** | 94.34% | Overall correctness of signal detection. |
| **Precision** | 92.31% | Reliability of surfaced candidates (low false-positive rate). |
| **Recall** | 96.00% | Sensitivity to decision signals (low false-negative rate). |
| **F1 Score** | 94.12% | Balanced performance measure. |

## Key Findings

### 1. Sensitivity to Reasoning Language
The system identified signals such as `rationale`, `alternative_framing`, and `incident_pressure`. These signals are indicators of deliberate decision-making rather than default actions.

### 2. Precision in Borderline Cases
Evaluation of "borderline" cases (e.g., discussions that do not reach a conclusion) supports the use of a `SURFACE_THRESHOLD` (0.70) to mitigate reviewer fatigue in the confirmation queue.

### 3. Model Traceability
By tracking `model_version` and `prompt_hash` for every assessment, the system enables longitudinal tracking of performance as the underlying LLMs evolve.

## Status

### Implemented
- Automated benchmarking runner for signal detection.
- Synthetic fixture datasets for infrastructure verification.
- Confusion matrix and failure analysis reporting.

### Tested
- Verification of the benchmarking runner with 50+ test cases.
- Regression testing between model versions (v1.0 vs v1.1).

### Validated
- Benchmark results suggest that the system identifies high-value decision candidates within the test scope.
- Correlation between high signal scores and human-confirmed decisions in scenario testing.

### Roadmap
- **Golden Signal Dataset:** Transition from synthetic fixtures to a human-curated "Golden Dataset" derived from real studio history.
- **Extraction Quality Benchmark:** Developing metrics for the quality and accuracy of the structured extraction pass.
- **Adversarial Testing:** Evaluating system resilience against misleading or ambiguous discussion patterns.
