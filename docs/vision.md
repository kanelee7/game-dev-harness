# Vision

## What This System Is

A queryable operational memory and decision provenance system for game development teams.

The system captures, structures, and makes retrievable the **reasoning behind consequential decisions** made across the game production lifecycle — particularly in live operations and balance management. It preserves not what changed, but why the team believed that change was necessary at the time.

## The Problem It Solves

The recurring failure mode in game studios is not missing data. It is missing reasoning.

State changes — balance values, feature flags, rollbacks, configuration updates — are typically recoverable from version control. What is not recoverable is the context that made those changes feel correct:

- **Balance change propagation**: A designer reduces weapon damage by 15%. The decision was made in response to a telemetry spike visible in a Slack thread. Six months later, a QA engineer reports a regression. Nobody knows what the original change was reacting to.

- **Live ops incident response**: Something breaks at 2am. The on-call engineer has no access to the rationale behind recent patches or which systems were considered fragile. The reasoning exists nowhere accessible.

- **Feature rollback lineage**: A feature shipped in 1.3, was partially reverted in 1.5, re-enabled with a flag in 1.7. The engineers who made those calls may have left the studio. The version history shows what happened. It does not show why.

- **Cross-discipline divergence**: Design, engineering, and QA each carry subtly different mental models of how a mechanic works. Nobody reconciles the three versions of truth. Live ops inherits whichever version engineering implemented.

These are **decision provenance failures** — the inability to trace the origin and rationale of consequential choices.

## What This System Is Not

- Not a task or workflow management system (Jira, Linear, Shortcut already exist)
- Not a generic AI chatbot or knowledge base assistant
- Not a code execution or AI worker orchestration layer (that is K9)
- Not a replacement for version control
- Not a documentation burden asking humans to write things down they would not otherwise write
- Not a "replace developers with AI" tool

## Core Differentiation from K9

K9 = execution orchestration for AI workers (doing)

This system = decision memory and contextual grounding infrastructure (knowing)

K9 optimizes for task execution. This system optimizes for preserving and retrieving the rationale behind consequential decisions. These are architecturally distinct concerns. A shared data source or integration is possible; a shared architecture is not appropriate.

## Architectural Philosophy

**Canonical records represent operationally accepted understanding at a point in time — not objective timeless truth.**

A canonical decision record captures what the team believed when they made a choice. That belief may have been incomplete, politically influenced, reactive, or later proven wrong. The system preserves institutional reasoning, not retroactively corrected hindsight.

**Absence of canonical provenance is itself meaningful operational information.**

When a query returns no canonical decision record for a change, that is not a retrieval failure. It is a signal: this change has no recorded rationale. It may be unrecorded drift rather than intentional design. That distinction is operationally important.

**Human attention is the scarce resource, not AI extraction capability.**

The system architecture optimizes for low-friction capture, high-confidence canonization, sustainable provenance coverage, and minimal review fatigue. AI does detection and structuring. Humans determine what becomes operationally canonical.

**Detect presence first, extract meaning later.**

Signal detection at ingest time proves that a decision likely occurred. Deep semantic extraction happens only after a human confirms the artifact is worth structuring. This prevents hallucinated interpretations from entering the canonical layer.

## Primary Domain

MVP scope: game studio live operations and balance management.

The balance/live-ops domain was chosen because:
- Decision provenance failures are acutely painful here (changes affect live players)
- The same numerical change carries completely different operational meaning depending on its trigger (incident response vs. telemetry-driven vs. design intent)
- The domain is specific enough to be solvable, important enough to be meaningful, and demonstrable without requiring full studio integration

## Long-Term Direction

The system is designed as a shared substrate: queryable by humans first, eventually usable as grounding context for AI agents. The architecture does not assume autonomous AI action. It assumes AI as a structuring and retrieval aid with humans as the authority layer.
