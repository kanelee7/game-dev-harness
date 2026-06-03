# Evidence Language Audit

This document records the linguistic hardening performed to align portfolio claims with the available evidence grade.

| Document | Original Wording | Revised Wording | Rationale |
| :--- | :--- | :--- | :--- |
| README.md | "This project demonstrates how AI can passively monitor..." | "This project explores how AI can passively monitor..." | "Demonstrates" implies proven production efficacy. |
| README.md | "...provide an accountable, evidence-backed source of truth for operational reasoning." | "...provide infrastructure for capturing auditable rationale for operational choices." | "Source of truth" is an overclaim for AI-interpreted data. |
| README.md | "Evidence of Performance" | "Performance Observations" | "Evidence" can imply conclusive proof in some contexts. |
| README.md | "Validated through 5 realistic studio scenarios" | "Observed in 5 representative studio scenarios" | "Validated" implies a formal, real-world validation study. |
| docs/executive-summary.md | "The system presented here addresses this 'provenance gap'..." | "The system presented here provides a framework to address this 'provenance gap'..." | "Addresses" implies the problem is solved. |
| docs/executive-summary.md | "...by requiring AI interpretations to cite their sources (Extraction Spans), the system eliminates the 'black box' interpretation risk." | "...by requiring AI interpretations to cite their sources (Extraction Spans), the system mitigates interpretation risk through inspectable citations." | "Eliminates" is an impossible claim for LLM-based systems. |
| docs/executive-summary.md | "Empirical Evidence of Utility" | "Benchmarked Observations of Utility" | "Empirical evidence" suggests real-world data distributions. |
| docs/portfolio/03-evaluation.md | "Evaluation: Evidence of Performance" | "Evaluation: Performance Observations" | Alignment with README hardening. |
| docs/portfolio/03-evaluation.md | "What it proves: The pipeline effectively identifies..." | "What it suggests: The pipeline identifies..." | "Proves" is too strong for synthetic benchmarks. |
| docs/portfolio/04-governance.md | "...the system eliminates the 'black box' interpretation risk." | "...the system mitigates interpretation risk through inspectable citations." | Alignment with executive summary. |
| docs/portfolio/05-operational-utility.md | "Operational Utility: Real-World Scenarios" | "Operational Utility: Representative Scenarios" | Avoids implying these were run in a live production environment. |
| docs/portfolio/05-operational-utility.md | "60-80% reduction in time spent..." | "Potential for significant reduction in time spent..." | Quantitative claims require longitudinal study evidence. |
| docs/portfolio/05-operational-utility.md | "reconstruction of decision intent" | "capture of stated rationale" | AI captures recorded discussion, not actual human intent. |
| docs/portfolio/07-why-this-matters.md | "Ensures that AI-generated summaries remain trustworthy over years of operation." | "Provides the infrastructure to support record integrity across operational cycles." | Governance is a process, not a guaranteed feature. |
| docs/operational-utility-report.md | "demonstrate that the system creates significant value" | "provide evidence for the potential value of the system" | "Demonstrate" and "creates" are too conclusive for mocked scenarios. |
| docs/operational-utility-report.md | "60-80% reduction" | "Potential for significant reduction" | Alignment with portfolio hardening. |
