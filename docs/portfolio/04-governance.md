# Governance: Infrastructure for AI Integrity

## Overview
AI-generated content is intended to be auditable and transparent. The system implements a governance model to support the integrity of the canonical decision layer.

## Multi-Dimensional Confidence Model
The system tracks trustworthiness across five dimensions, providing transparency over the provenance chain.

| Dimension | What it Measures | Source |
| :--- | :--- | :--- |
| **Signal Confidence** | Strength of evidence that a decision occurred. | AI Detection Pass |
| **Rationale Confidence**| Completeness and clarity of the extracted reasoning. | Human Reviewer |
| **Temporal Confidence** | Precision of the estimated decision timestamp. | AI Extraction Pass |
| **Lineage Confidence** | Trustworthiness of relationships between decisions. | Human/AI Mix |
| **Resolution Confidence**| Certainty that an artifact maps to a specific event. | AI Matching |

## Extraction Provenance (Transparency Mechanisms)
Every extracted field (rationale, trigger type, affected systems) is supported by **Extraction Spans**. These are inspectable citations pointing to the specific artifact content (Jira comments, quotes) that provided the context for the interpretation.

-   **Inspectable Citations:** The system stores verbatim quotes from the source artifact.
-   **Auditability:** A human can review the source of any extracted rationale to see the original discussion thread, providing transparency for AI interpretations.
-   **Holistic Flags:** When a rationale is interpreted from the overall context rather than a specific quote, it is explicitly flagged.

## State Machine Constraints
Decision integrity is supported by two state machines:
-   **Lifecycle State:** `RAW` → `DRAFT` → `REVIEWED` → `CANONICAL`. Records enter the canonical layer only after human review.
-   **Epistemic State:** `ACTIVE` → `CONTESTED` → `SUPERSEDED`. Allows the system to reflect how knowledge is updated over time (e.g., when a new decision replaces an old one).

## Status

### Implemented
-   Data schema for 5-dimensional confidence tracking.
-   Extraction span storage in JSONB metadata.
-   Lifecycle and Epistemic state machine transitions.
-   Append-only audit logging for state changes.

### Tested
-   Verification of state machine transition rules.
-   Observation of span extraction during scenario testing.

### Validated
-   Citations link canonical decisions back to source Jira comments in the study scenarios.
-   Transition history reflects the human review process.

### Roadmap
-   **Normalization:** Moving extraction spans from JSONB to a dedicated `ExtractionEvidence` table for complex auditing.
-   **Confidence Decay:** Implementing time-based decay for unconfirmed AI-suggested lineage links.
-   **Adversarial Audit:** Automated detection of mismatched spans or interpretations.
