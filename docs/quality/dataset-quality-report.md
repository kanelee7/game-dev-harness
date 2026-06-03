# Dataset Quality Report

## Benchmark Composition

| Dataset | Tier | Total Examples | Primary Goal |
| :--- | :--- | :---: | :--- |
| `golden-signals.json` | Tier 1 | 53 | Extraction Quality |
| `reconstructed-voc.json` | Tier 2 | 15 | FP Resistance (Noise) |
| `reconstructed-voc-holdout.json` | Tier 2 | 5 | Generalization Check |
| `adversarial-voc.json` | Tier 3 | 10 | Robustness (Mimicry) |
| **Total** | | **83** | |

## Category Distribution (Aggregate)

- **Positive Decisions**: 25 (Balance, Infra, Rollbacks, Strategy)
- **Routine Negative**: 18 (Art Bugs, Documentation, Standup Notes)
- **Borderline Cases**: 10 (Brainstorming, Deferred Decisions)
- **VOC Complaints**: 20 (Technical Bugs, Auth, Missing Items, Event Confusion)
- **Adversarial Noise**: 10 (Sarcasm, Mimicry, Stale Approvals, Mixed Context)

## Signal Distribution (Expected)

- **Rationale**: 35%
- **Alternative Framing**: 22%
- **Approval**: 18%
- **Outcome/Action**: 40%
- **Incident Pressure**: 12%
- **None (Noise)**: 45%

## Benchmark Coverage

### Tier 1: Decision Extraction
- [x] Balance Changes (Weapon/Economy)
- [x] Infrastructure Pivots (Cloud/Middleware)
- [x] Emergency Actions (Rollbacks/Hotfixes)
- [x] Strategic Sunsetting (Legacy Services)

### Tier 2: VOC Noise Resistance
- [x] High-Frequency Bug Reports
- [x] Emotional User Feedback
- [x] Vague Performance Complaints
- [x] Non-actionable Community Banter

### Tier 3: Adversarial Robustness
- [x] Sarcastic keyword usage ("I love how the devs decided...")
- [x] Linguistic reversals ("I un-approved my own review")
- [x] Mixed ownership ("We decided to fix our network...")
- [x] Stale approvals (referencing historical decisions)
- [x] Contradictory rumors (non-finalized state)
- [x] Duplicated decisions (redundancy check)

## Known Blind Spots
1. **Multilingual Complexity**: While "mixed language" is covered, deep semantic analysis of non-English dialects is limited.
2. **Visual/Art Rationales**: The benchmark is text-only. Decisions based purely on visual fidelity or "artistic feel" without text-based rationale may be missed.
3. **Temporal Drift**: The "stale approval" category is currently a static example. The system does not yet have a dynamic "time-to-decision" expiration signal.
4. **Volume Scaling**: The benchmark measures quality per-artifact. It does not measure performance under extreme burst volumes (e.g., 100k messages/hour).
