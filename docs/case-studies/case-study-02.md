# Case Study 02: Emergency Server Rollback

## Scenario
A major data corruption issue was detected after a patch deployment. The team had to choose between a complex surgical fix or a server-wide rollback.

## Artifact
- **Source:** Jira (GDE-102)
- **Title:** Inventory corruption after v1.2 patch
- **Key Discussion:** The CTO and Producer discussed the risks. They decided that a 6-hour rollback was safer than attempting to fix the 5% of corrupted accounts manually.

## Pipeline Execution

### Signal Detection
- **Score:** 0.98
- **Detected Signals:** `incident_pressure`, `alternative_framing`, `rationale`, `approval`
- **Explanation:** High-stakes rollback decision with explicit trade-off discussion.

### Extraction
- **Proposed Summary:** Rollback server by 6 hours to resolve inventory corruption.
- **Rationale:** Rollback chosen over surgical fix to ensure data integrity for all affected players.
- **Trigger Type:** `INCIDENT_DRIVEN`
- **Affected Systems:** `Persistence`, `Inventory`, `Infrastructure`

## Human Review
- **Actions:** Confirmed the trade-off between the surgical fix and rollback.
- **Edits:** Human added a note about the specific backup version used for the rollback.

## Operational Value
- **Accountability:** Provides a clear record of why a rollback (a high-friction event) was chosen over other options.
- **Post-Mortem Utility:** Simplifies the creation of incident reports by having the decision and rationale already structured.
- **Impact:** Reduced triage time for the infrastructure team during the next post-mortem meeting.
