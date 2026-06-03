# Regression Report: v1.0 vs v1.1-experimental

**Date:** 2026-05-31T05:56:25.536Z
**Status:** ✅ PASS

## Metric Comparison

| Metric | Baseline (v1.0) | Candidate (v1.1-experimental) | Delta |
| :--- | :---: | :---: | :---: |
| Accuracy | 94.3% | 98.1% | 3.8% |
| Precision | 92.3% | 96.2% | 3.8% |
| Recall | 96.0% | 100.0% | 4.0% |
| **F1 Score** | **94.1%** | **98.0%** | **3.9%** |

## Safety Analysis

✅ No safety violations detected.

### Transition Matrix

- **Resolved (3):** POS-18, BOR-07, BOR-09
- **Regressed (1):** BOR-10

## Promotion Decision

**Proposed Action:** PROMOTE

**Rationale:**
Significant improvement in F1 score with no critical regressions. Recommended for promotion.
