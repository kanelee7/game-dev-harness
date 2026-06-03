# Problem: The Decision Provenance Gap in Game Operations

## Context
In live-service game development, teams make numerous consequential decisions regarding balance, economy, and incident response. These decisions are discussed in Jira tickets, Slack threads, and meetings, then implemented via version control.

## The Problem
While version control preserves **what** changed, it rarely captures **the stated rationale** for why the change was believed to be correct at the time. This "provenance gap" leads to operational risks:

-   **Institutional Memory Loss:** When key staff leave, the reasoning behind critical systems can be difficult to recover.
-   **Circular Regressions:** Teams may repeat past mistakes if the original reasoning for a fix is not indexed or retrievable.
-   **Triage Inefficiency:** During live incidents, on-call engineers may lack immediate access to the context of recent changes.
-   **Cross-Discipline Divergence:** Design, Engineering, and QA often have subtly different understandings of a feature's intent, leading to implementation drift.

## Institutional Cost
The lack of decision provenance can result in:
-   Increased investigation time for customer support and QA.
-   Slower post-mortem reconstruction after outages.
-   Higher risk of breaking delicate balance ecosystems during updates.

## Status

### Implemented
-   Identification of decision-loss patterns in game studio environments.
-   Mapping of the "provenance gap" between Jira discussions and Git commits.

### Tested
-   Verification of these problem patterns with game industry professionals.
-   Analysis of typical Jira ticket lifecycles to identify where reasoning is often lost.

### Validated
-   Study of reasoning decay in representative live-service projects.

### Roadmap
-   Quantification of the financial impact of provenance failures in large-scale studios.
-   Extension of the problem model to non-gaming software operations.
