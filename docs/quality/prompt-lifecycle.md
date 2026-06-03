# Prompt Lifecycle & Promotion Safety

## Overview
This project follows a strict **Evidence-Based Promotion** workflow for AI prompts. We do not "vibe-check" prompt changes; we earn promotion through empirical validation against a Golden Dataset.

## The 4-Stage Lifecycle

1.  **Experimental**: A developer tweaks a prompt to address a specific failure mode. Tested locally.
2.  **Candidate**: The prompt is registered in `prompt-registry.ts` and run through the **Regression Benchmark**.
3.  **Promoted**: If the Regression Benchmark passes all **Safety Rules**, a promotion report is generated and the version is marked as `promoted`.
4.  **Deprecated**: Older versions are kept for historical auditing but marked as `deprecated`.

## Regression & Safety Rules
To prevent silent quality degradation, every Candidate must pass the following automated gates:

| Rule | Threshold | Rationale |
| :--- | :--- | :--- |
| **F1 Stability** | < 5% drop | Prevent broad quality degradation. |
| **Precision Floor** | > 85% | Prevent excessive noise in human review queues. |
| **Critical Integrity** | 0% regression | No critical signals (e.g., Rollbacks) correctly identified by baseline can be missed. |

## How to Audit a Promotion
Hiring managers can audit any promotion decision by inspecting the `evals/regressions/` directory.

Each report identifies:
- **What improved**: Which cases were previously failing but are now passing.
- **What regressed**: Which cases were previously passing but are now failing.
- **The Rationale**: A written justification for why the trade-offs in this version are acceptable for production.

---

### Example Audit Trace
1.  **Registry**: See `src/lib/ai/prompt-registry.ts` for version `v1.1-experimental`.
2.  **Report**: See `evals/regressions/report-v1.0-vs-v1.1-experimental.md`.
3.  **Evidence**: Trace the `Snapshot Hash` in the report back to `evals/snapshots/v1.1-experimental.json`.
