# Case Study 03: Event Economy Correction

## Scenario
A configuration error caused a seasonal event to distribute 10x the intended premium currency. The team had to decide how to handle the "hyper-inflation" without alienating the player base.

## Artifact
- **Source:** Jira (GDE-103)
- **Title:** Lunar New Year event rewards misconfigured
- **Key Discussion:** The Lead Designer argued that "clawing back" currency would cause PR damage. Instead, the team decided to let players keep the gems but reduce reward faucets for the following 3 weeks to compensate.

## Pipeline Execution

### Signal Detection
- **Score:** 0.85
- **Detected Signals:** `incident_pressure`, `rationale`, `outcome`
- **Explanation:** Economy correction decision following a configuration error.

### Extraction
- **Proposed Summary:** Allow players to keep over-awarded gems but reduce future rewards.
- **Rationale:** Avoid community backlash from currency clawback by adjusting future faucets.
- **Trigger Type:** `INCIDENT_DRIVEN`
- **Affected Systems:** `Economy`, `LiveOps`, `Events`

## Human Review
- **Actions:** Confirmed the logic of "faucet adjustment".
- **Edits:** Human clarified that the adjustment applies to "all non-essential event rewards" to avoid affecting the core loop.

## Operational Value
- **Institutional Memory:** Prevents the team from forgetting *why* rewards are lower than usual in the coming weeks.
- **Consistency:** Ensures that the economy team has a documented justification for the temporary "nerf" to rewards.
- **Impact:** Faster decision discovery for newly joined live-ops members who might wonder why the current event is less rewarding than historical ones.
