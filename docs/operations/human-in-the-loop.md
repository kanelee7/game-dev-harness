# Human-In-The-Loop Governance Model

## Overview
Operational trust in AI systems is not built by perfect models, but by robust **Human-In-The-Loop (HITL)** governance. This project implements a comprehensive vetting lifecycle where AI proposes and humans canonize. 

Every record in the provenance system carries a permanent, traceable audit trail of human judgment.

## The Review Lifecycle

### 1. AI Proposal (`DRAFT`)
The system identifies a signal and performs a **Deep Extraction**. This state is marked as `DRAFT`. It represents the "best guess" of the AI.

### 2. Human Vetting (`REVIEWED`)
A human expert reviews the extraction. They have three options:
- **Approve**: Accepting the extraction as-is.
- **Modify**: Correcting the AI's rationale, summary, or classification.
- **Reject**: Flagging the proposal as a false positive.

### 3. Canonization (`CANONICAL`)
Once vetted, the decision is committed to the knowledge base as a "Ground Truth" event.

---

## Audit Traceability

We provide full **Decision Traceability**. For any canonical record, a hiring manager can audit:
- **Who** reviewed the record.
- **When** the review occurred.
- **What** exactly changed (the delta between AI Proposal and Human Decision).
- **Why** the change was made (the reviewer's rationale).

### Evidence of Learning (State Transitions)
All human corrections are stored in the `StateTransition` table. This data is used to:
1. Identify common AI failure modes (e.g., "Model consistently misses 'alternative framing' in UI tickets").
2. Guide future prompt tuning and model selection.
3. Calculate **Operational Calibration** metrics.

---

## Operational Calibration

We track the **Modification Rate** as a proxy for model reliability in production:
- **Low Modification Rate**: Indicates the model is highly aligned with human judgment.
- **High Modification Rate**: Signals that the prompt needs refinement or the task is too complex for the current model.

Hiring managers can run the following command to see live calibration metrics:
```bash
npm run report:calibration
```

This ensures that the project is not a "black box," but a transparent, governed, and constantly improving AI product.
