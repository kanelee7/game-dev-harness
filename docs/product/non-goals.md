# Non-Goals

## What This System Is Not

These are not deferred features. They are explicit rejections of directions that would compromise the system's identity or architectural integrity.

---

### Not a Generic AI Chatbot or Knowledge Base

This system is not a question-answering assistant over a document corpus. It is not "ask AI about your game." The distinction is that it maintains a human-confirmed canonical layer with explicit provenance — not generated answers from embedded documents.

The difference: a chatbot answers "the weapon damage was reduced because of player feedback." This system answers "the weapon damage was reduced because of player feedback, as recorded in canonical decision event #483, confirmed by [designer] on March 12, 2024, evidenced by Jira ticket GDE-1204." The provenance chain is load-bearing, not decorative.

---

### Not a Workflow or Task Management System

This system does not create, assign, or manage tasks. It does not replace Jira, Linear, or any project management tool. It observes those tools as artifact sources — it does not replicate their function.

Adding workflow management would transform this into a competitor to tools that are already deeply embedded in studio processes. That is not the problem being solved.

---

### Not a Code Agent or Execution Layer

This system does not execute actions, modify game parameters, run scripts, or orchestrate AI workers. That is K9's domain.

This system produces queryable provenance — it informs decisions, it does not make them.

---

### Not a Documentation System That Creates New Burden

The primary failure mode of institutional memory systems is that they require humans to document things they would not otherwise write down. This system explicitly rejects that model.

Documentation burden produces: sparse adoption, fabricated rationale to satisfy required fields, abandoned review queues, and a canonical layer full of compliance theater rather than genuine provenance.

The system observes existing workflow artifacts. It does not ask teams to create new ones. The only new human actions required are: confirm, reject, or edit a candidate that the system surfaced. This is a triage action, not a documentation action.

---

### Not a Replacement for Human Judgment

Humans determine what becomes canonical. AI detects presence, structures extraction, and proposes relationships. No AI action produces a canonical record without human confirmation.

This is not a caution against AI capability — it is a deliberate architectural choice. The value of the system depends on the canonical layer being trustworthy. Trust requires human ownership of what is canonical.

---

## Deferred Features (Not Non-Goals)

These are genuinely planned directions, but explicitly out of MVP scope. They are listed here to prevent scope creep in v1.

**Multi-source corroboration:** Multiple artifacts referencing the same decision event, with a corroboration score. Requires entity resolution quality not achievable in v1.

**Multi-event extraction from a single thread:** A 40-message ticket may contain 3 interleaved decisions. Extracting them separately requires a confidence model not present in v1. MVP: one artifact → one candidate.

**Richer lineage edge types:** `rollback`, `refinement`, `contradiction` are deferred until data density makes the distinctions meaningful. Premature edge types on a sparse graph produce misleading structure.

**Contradiction detection:** Automatically surfacing when a new decision appears to contradict an unclosed prior decision. High value, high complexity. Deferred to v2.

**Granular operational timestamps:** `discussed_at`, `approved_at`, `deployed_at`, `rollback_at`. The current model uses `event_at` as a single best estimate. Introducing multiple timestamps before the basic reconstruction model is validated overcompletes the schema.

**AI agent grounding substrate:** Using the canonical decision layer as context injection for autonomous AI agents. The architecture supports this as a future consumer of the query API. It is not a v1 use case.

**Slack / Discord ingestion as primary source:** High-value artifact source (especially for informal decisions and community-driven changes), high integration cost. Deferred to after Jira/Linear ingestion is stable.

**Historical bulk import:** Ingesting years of historical Jira/Linear data. The risk: low-quality signal detection over historical artifacts produces a large body of candidates that overwhelm the confirmation pipeline before any canonical records exist. Better to ingest forward from deployment and build quality before scale.

**First-class extraction evidence table:** Normalized `extraction_evidence` table with indexed span lookups. The JSONB approach in MVP is a designed upgrade path — not a limitation to fix immediately.

**Lineage confidence decay scheduler:** Gradual downweighting of long-unconfirmed AI-inferred lineage edges. The lineage graph must reach meaningful density (>100 edges) before decay has observable effect. Static confidence values are used in MVP. See future-directions.md.

**Multi-tenant / multi-studio support:** MVP is single-tenant. Multi-tenancy is an infrastructure concern that should not drive v1 architecture decisions.
