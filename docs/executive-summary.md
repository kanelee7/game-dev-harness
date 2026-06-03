# Executive Summary: Decision Provenance System

## Introduction
The Decision Provenance System is an AI-powered infrastructure designed to solve a critical failure mode in high-velocity software environments, specifically live-service game development. In these environments, teams make hundreds of consequential decisions regarding balance, economy, and incident response. While version control systems (like Git) capture the **state change** (what happened), the **stated rationale** (why it happened) is often lost in fragmented Jira tickets, Slack threads, and unrecorded meetings. 

This loss of decision context leads to significant operational friction, including institutional memory loss, circular regressions, and inefficient post-mortem reconstruction. The system presented here provides a framework to address this "provenance gap" by exploring passive monitoring of developer discussions, identifying consequential decisions, and structuring their reasoning into a queryable, canonical operational history.

## The Problem: Reasoning Decay
In a typical game studio, a balance change—such as reducing a weapon's damage by 15%—might be discussed in a Jira ticket thread. The decision is driven by a telemetry spike in player churn, debated by designers, and finally approved by the Lead Designer. Six months later, the original engineers may have left, and the telemetry dashboard has evolved. When a regression is reported, the team has no immediate way to understand why that 15% reduction was believed to be correct at the time.

This is **Reasoning Decay**. The decision context evaporates as the team moves to the next task. The impact of this decay is measured in hours of wasted investigation time, the risk of breaking delicate balance ecosystems, and the inability to onboarding new staff effectively.

## The Solution: A Provenance Engine
The system acts as a "provenance engine" that explores the gap between raw discussion and structured memory. It operates through four core pillars:

1.  **Passive Ingestion & Signal Detection:** The system monitors existing workflows (Jira tickets) without requiring developers to change their behavior. It uses a combination of rule-based pre-filters and LLM-based signal classification to identify artifacts that likely contain evidence of a decision.
2.  **Human-in-the-Loop Integrity:** To mitigate interpretation risk, the system uses a confirmation-first workflow. AI-detected signals are presented as "Candidates." A human authority must confirm the candidate before deep extraction occurs.
3.  **Deep Semantic Extraction:** Once confirmed, the system performs a high-fidelity extraction pass. It identifies the **stated rationale**, the **trigger type** (e.g., incident-driven vs. telemetry-driven), **affected systems**, and **alternatives considered**. Crucially, every field is backed by "Extraction Spans"—inspectable citations from the source discussion that provide an audit trail.
4.  **Temporal Reconstruction & Lineage:** The system maintains an append-only log of state changes. This supports "time-travel" queries, such as "What did we believe about the economy system before the March update?" It also tracks supersession—when a newer decision replaces an older one—maintaining a lineage of how intent evolves.

## Architecture and Implementation
The project is built on a technical foundation designed to support long-term record integrity:

-   **Sequential Ingestion Pipeline:** A five-stage pipeline ensures that expensive AI resources are only spent on high-probability artifacts.
-   **Multi-Dimensional Confidence Model:** The system tracks trustworthiness across five dimensions: Signal, Rationale, Temporal, Lineage, and Resolution. This improves transparency over the provenance chain.
-   **Immutable Audit Logs:** Every state transition is recorded in an append-only log, ensuring that the provenance of the record itself is traceable.
-   **Semantic Similarity Engine:** Using Postgres and `pgvector`, the system identifies potential duplicate decisions, helping teams consolidate fragmented discussions from multiple sources.

## Benchmarked Observations of Utility
The system's potential has been evaluated through two primary methods:

### 1. Functional Validation
Using a Tier 1 Decision Benchmark, the system was evaluated against 50+ test cases representing routine and consequential developer discussions. The results demonstrated:
-   **Accuracy:** 94.34%
-   **Precision:** 92.31%
-   **Recall:** 96.00%

These metrics suggest that the system identifies relevant decision candidates while maintaining a low false-positive rate, which is critical for preventing reviewer fatigue.

### 2. Scenario-Based Utility Observations
Five representative game studio scenarios were run through the end-to-end workflow:
-   **Critical Exploit Response:** Capture of emergency trade disablement.
-   **Emergency Server Rollback:** Documentation of the trade-off between a surgical fix and a 6-hour rollback.
-   **Event Economy Correction:** Preservation of the reasoning behind temporary reward reductions.
-   **Community Escalation:** Inspectable rationale for modifying aesthetic assets due to competitive balance.
-   **Meta Rebalancing:** Tracking the context behind hero tweaks to prevent gameplay identity loss.

In each scenario, the system identified the decision signal, captured the structured rationale, and provided the necessary citations back to the source Jira comments.

## Strategic Value for AI Governance (PQM/PQA)
For roles focused on AI Product Quality Management (PQM) and Governance, this project provides infrastructure to support **accountable AI implementation**.

-   **Transparency through Spans:** By requiring AI interpretations to cite their sources (Extraction Spans), the system mitigates interpretation risk through inspectable citations.
-   **Traceable Reasoning:** The system tracks model versions and prompt hashes for every assessment, enabling quality tracking as the underlying AI models evolve.
-   **Governance Infrastructure:** The use of lifecycle and epistemic state machines provides the infrastructure to ensure that knowledge is governed. A decision isn't "canonical" until a human confirms it.

## Conclusion
The Decision Provenance System suggests that it is possible to capture stated rationale from developer discussion. It provides a framework for addressing Reasoning Decay using an auditable, high-integrity architecture. For a game studio or any high-velocity software organization, this system represents a move toward an environment where decision context is traceable and queryable.

By bridging the gap between Git commits and Jira threads, this system creates an infrastructure for institutional memory that supports incident response and ensures that human intent remains at the center of the production lifecycle.
