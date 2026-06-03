# Regression Report: v1.1-experimental vs v1.2-broken

**Date:** 2026-05-30T10:08:16.405Z
**Status:** ❌ FAIL

## Metric Comparison

| Metric | Baseline (v1.1-experimental) | Candidate (v1.2-broken) | Delta |
| :--- | :---: | :---: | :---: |
| Accuracy | 98.1% | 96.2% | -1.9% |
| Precision | 96.2% | 96.0% | -0.15% |
| Recall | 100.0% | 96.0% | -4.0% |
| **F1 Score** | **98.0%** | **96.0%** | **-2.0%** |

## Safety Analysis

### ⚠️ Safety Violations

- CRITICAL REGRESSION: Emergency Rollback signal (POS-02) no longer detected.

### Transition Matrix

- **Resolved (0):** none
- **Regressed (1):** POS-02

## Promotion Decision

**Proposed Action:** REJECT

**Rationale:**
The candidate version fails safety checks and cannot be promoted. Resolve regressions before re-testing.
