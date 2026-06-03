# Benchmark Integrity Review

## Purpose
This document provides a critical assessment of the Signal Detection Benchmark. It aims to identify what the benchmark can prove, what it cannot, and what a skeptical auditor would still challenge.

## What this benchmark CAN prove
1. **Linguistic Discrimination**: The system can distinguish between the structure of a developer decision (rationale + action + approval) and a standard community complaint.
2. **False Positive Resistance**: Through the Tier 2 and Tier 3 tests, we can prove the system is not merely "keyword hunting" for words like 'decided' or 'fix'.
3. **Operational Robustness**: The benchmark covers realistic Live-Ops scenarios (rollbacks, emergency scaling) that are critical for game studio operations.
4. **Generalization**: The success on the holdout set (when run) provides evidence that the model hasn't simply overfitted to the training prompts.

## What this benchmark CANNOT prove
1. **Canonical Accuracy**: The benchmark measures "surface-ability." It does not guarantee that the final summarized rationale is 100% accurate—that remains a human-in-the-loop validation step.
2. **Real-time Performance**: The evaluation is run on static JSON files. It does not prove how the system handles database latency or API throttling under high load.
3. **Perfect Privacy**: While the VOC data is reconstructed, the benchmark cannot prove that the model won't hallucinate PII if prompted maliciously in a live environment.
4. **Zero-Day Robustness**: New community slang or novel adversarial techniques may bypass the current Tier 3 coverage until the dataset is updated.

## Skeptical Auditor's Perspective (Critical Gaps)
A skeptical AI Quality Lead would likely raise the following concerns:

- **"Author Intent" Bias**: Since the Tier 1 datasets were expert-authored, they may subconsciously follow the patterns the author knows the model can detect. Real-world artifacts from different developers may have varied linguistic styles.
- **Small Sample Size**: 83 examples is a solid foundation, but for a production-grade system, a skeptical reviewer would demand thousands of cases to prove statistical significance.
- **Static Ground Truth**: The "Expected" labels are static. In a fast-moving game studio, what constitutes a "surfacable decision" might change over time, rendering parts of the benchmark obsolete.
- **Evaluation against FIXTURES**: The frequent use of infrastructure fixtures (BRONZE grade) for testing prevents the benchmark from being a live measure of model drift unless run in LIVE mode regularly.

## Evidence Remaining Missing
1. **Actual Raw Artifacts**: A side-by-side comparison of reconstructed cases vs. actual (but redacted) raw artifacts to prove reconstruction fidelity.
2. **Inter-annotator Agreement**: Proof that multiple human experts would agree on the "Expected" labels for the borderline (BOR) cases.
3. **Dynamic Adversarial Testing**: Automated red-teaming results where an LLM is tasked with generating new ways to bypass the classifier.

## Conclusion
The Signal Detection Benchmark is a high-signal tool for measuring pipeline efficacy, but it is not a substitute for continuous human monitoring and real-world pilot testing. Its primary value is in **regression testing** and **defending the confirmation queue** against common noise patterns.
