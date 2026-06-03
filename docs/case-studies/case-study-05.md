# Case Study 05: Meta Rebalancing

## Scenario
A new hero, "Astra," dominated the meta with a 70% win rate in high-level play. The team needed to nerf her without ruining her gameplay "feel."

## Artifact
- **Source:** Jira (GDE-105)
- **Title:** Hero "Astra" meta dominance
- **Key Discussion:** Designers considered reducing her damage but decided that increasing the cost of her Ultimate ability by 25% was a better way to reduce her impact while keeping her "feel" intact.

## Pipeline Execution

### Signal Detection
- **Score:** 0.88
- **Detected Signals:** `domain_terminology`, `alternative_framing`, `rationale`
- **Explanation:** Balance adjustment with explicit trade-off between feel and power.

### Extraction
- **Proposed Summary:** Increase Astra ultimate cost by 25% to reduce meta dominance.
- **Rationale:** Reduce ultimate frequency while preserving hero combat identity.
- **Trigger Type:** `TELEMETRY_DRIVEN`
- **Affected Systems:** `Combat`, `Balance`, `Hero System`

## Human Review
- **Actions:** Confirmed the "alternative framing" (damage nerf vs ultimate cost increase).
- **Edits:** None. The system correctly extracted the "why" (preserving identity).

## Operational Value
- **Centralized Balance History:** Creates a searchable ledger of balance changes. When Astra is buffed in 6 months, the team can immediately see why she was nerfed today.
- **Onboarding:** New balance designers can study past "meta dominance" incidents to understand the studio's design philosophy.
- **Impact:** Faster decision discovery for the balance team during weekly meta reviews.
