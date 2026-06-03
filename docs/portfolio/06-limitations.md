# Limitations & Known Risks

## Overview
While the system demonstrates significant utility in capturing decision provenance, it has several known limitations and architectural trade-offs that must be considered for production deployment.

## Technical Limitations

### 1. Source Dependency (Jira/Linear)
The system's accuracy is directly proportional to the quality of the discussion in the source system. If a decision is made verbally and never recorded in a ticket, the system cannot detect or structure it. This creates a "visibility bias" toward documented decisions.

### 2. Signal Threshold Calibration
The `SURFACE_THRESHOLD` (currently 0.70) is a static heuristic. While effective in benchmarking, a "one size fits all" threshold may result in false negatives for subtle design decisions or false positives for noisy but inconsequential bug discussions in specific studio cultures.

### 3. Extraction Hallucination
Although extraction spans (citations) support auditability, the underlying LLM can still misattribute a quote or hallucinate a rationale if the source discussion is highly fragmented or contradictory. Human review is **mandatory** for this reason.

### 4. Semantic Merge Challenges
The system currently implements conservative duplicate detection (semantic similarity > 0.85). It does not automatically merge related decisions from multiple sources; it requires a human to manually link and archive redundant records.

## Operational Risks

### 1. Review Queue Fatigue
If the `surface_threshold` is miscalibrated, the confirmation queue may accumulate low-quality candidates. If leads do not routinely clear the queue, the canonical layer becomes stale, and the system's value degrades ("Review Queue Decay").

### 2. False "Authority"
There is a risk that team members treat the "Canonical Record" as objective, timeless truth rather than a point-in-time record of what was *believed*. The system preserves reasoning, not necessarily correct outcomes.

## Status

### Implemented
- Detection and storage of rejected candidates to inform future threshold tuning.
- "Provenance Gap" surfacing when no canonical record is found.
- Immutable state transitions to prevent silent record corruption.

### Tested
- Identification of "Intentional False Negatives" and "Intentional False Positives" in benchmarking fixtures to test the limits of signal detection.

### Validated
- Successful identification of fragmented discussions during scenario testing.

### Roadmap
- **Domain-Specific Multipliers:** Allowing different thresholds for `hotfix` (higher recall) vs. `design` (higher precision) labels.
- **Automated Queue Health Monitoring:** Surfacing metrics for confirmation throughput and median candidate age to prevent decay.
- **Cross-Source Corroboration:** Developing the ability to link multiple Jira tickets and Slack threads to a single decision event.
