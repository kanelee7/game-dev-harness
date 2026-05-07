# Future Directions

## How to Use This Document

These are directions the architecture is designed to support — not commitments, not roadmap items, and not scope creep candidates for v1. They are documented here to:

1. Explain why certain v1 architecture decisions were made in specific ways (upgrade paths)
2. Prevent v1 implementations that would require breaking changes to support them later
3. Give the system a longer-term identity beyond the MVP

Each direction is marked with the v1 dependency it builds on.

---

## AI Agent Grounding Substrate

**What it is:** Using the canonical decision layer as structured context for AI agents operating within the studio — code assistants, content generators, QA automation. Before an agent acts, it retrieves relevant canonical decisions and incorporates them as grounding context.

**Why it matters:** An AI agent that doesn't know why certain systems are the way they are will make technically correct but operationally wrong suggestions. The canonical layer provides the "why" that grounds agent judgment.

**v1 dependency:** The canonical query API is the interface. The retrieval architecture (four modes, state-aware filtering) already supports this use case. Adding AI agent grounding is a new consumer of the existing query layer, not a new layer.

**Architecture consideration:** Grounding context injection for AI agents requires confidence-weighted retrieval — agents should receive high-confidence canonical records with low uncertainty, not contested or low-rationale-confidence records. The confidence model supports this filtering.

---

## Multi-Source Corroboration

**What it is:** Formal tracking of multiple independent artifacts evidencing the same decision event. A decision confirmed by a Jira ticket, a commit message, and a post-mortem is treated as more trustworthy than one with a single source.

**Why it matters:** The `decision_sources` table already exists. Corroboration score is a computed field from its rows. What's missing in v1 is the entity resolution quality to safely merge sources without false merge risk.

**v1 dependency:** Conservative entity resolution must be validated and the confidence model must be mature enough to distinguish genuine corroboration from accidental merges.

---

## Richer Lineage Edge Types

**What they are:** `rollback`, `refinement`, `contradiction` in addition to the v1 types (`precedes`, `supersedes`, `responds_to`).

**Why they're deferred:** Adding edge types before the lineage graph has meaningful data density produces a schema with distinctions nobody can reliably apply. A `rollback` edge on a sparse graph looks like a `supersedes` edge — the distinction has no observable meaning.

**When to add them:** After 3–6 months of active use, when there are enough decision events to train reliable edge type classification and when human reviewers have enough context to distinguish them during linking.

---

## Contradiction Detection

**What it is:** Automatic surfacing of cases where a new decision appears to contradict an existing unclosed canonical decision. Example: a new decision changes a parameter that a prior decision explicitly stated should remain stable.

**Why it matters:** This is one of the highest-value provenance signals. Cross-discipline divergence — where different teams hold inconsistent understandings — is precisely the failure mode this system is designed to address.

**Technical challenge:** Contradiction detection requires semantic comparison between decision rationales and affected systems. It is susceptible to false positives (decisions that look contradictory but operate in different contexts). A false contradiction alarm degrades trust in the system rapidly.

**v1 dependency:** High-quality canonical records with well-populated rationale fields. Contradiction detection is only as good as the rationale text it compares.

---

## Granular Operational Timestamps

**What they are:** Multiple named timestamps per decision event: `discussed_at`, `decided_at`, `approved_at`, `deployed_at`, `rollback_at`.

**Why they matter:** A decision that was discussed for three weeks, formally decided in one meeting, approved by a director, and deployed two weeks later has a different temporal profile than an emergency hotfix decided and deployed in 2 hours. The trigger type captures some of this, but timestamps would make it queryable.

**v1 dependency:** The basic temporal reconstruction model must be validated before adding timestamp complexity. The current `event_at` + `event_at_confidence` approach is intentionally minimal — it is an explicit upgrade point.

---

## Normalized Extraction Evidence Table

**What it is:** Promotion of `extraction_metadata` JSONB spans into a proper `extraction_evidence` table with indexed lookups, cross-decision queries ("which decision events reference this artifact passage?"), and confidence scoring per span.

**v1 dependency:** The JSONB structure is designed as a pre-migration format. Backfilling from JSONB to the normalized table is the upgrade path. No data is lost.

**When to add it:** When the UI needs to support evidence-centric browsing (e.g., "show me all decisions that extracted meaning from this ticket"), or when the span volume makes JSONB queries slow.

---

## Slack and Discord Ingestion

**What it is:** Connectors for informal communication channels as artifact sources.

**Why it matters:** Some of the most important decision rationale lives in informal discussion threads, especially community-driven and emergency response decisions. Slack and Discord are where real-time decisions happen in many studios.

**Why it's deferred:** Access to Slack/Discord export requires organizational authorization that is more complex than API-level Jira/Linear access. The signal detection model also needs refinement for informal conversational text (different linguistic patterns than structured ticket comments).

**v1 dependency:** Signal detection quality over structured ticket text must be stable before extending to informal text, where noise-to-signal ratios are much higher.

---

## Historical Bulk Import

**What it is:** Retroactive ingestion of historical Jira/Linear data — years of prior tickets — to bootstrap canonical provenance before the system was deployed.

**Why it's deferred:** Historical bulk import floods the confirmation pipeline with candidates before any canonical records exist or any team habits are formed. The volume of unreviewed candidates risks overwhelming the workflow before users develop a reliable triage rhythm.

**Safer approach:** Deploy forward from a clean cutover date. After 2–3 months, when the confirmation workflow is stable and the team has accumulated some canonical records, offer a selective historical import for high-priority systems only.

---

## Lineage Confidence Decay

**What it is:** Gradual downweighting of AI-inferred lineage edges that a human never engages with. Unconfirmed edges decay toward 0 over time, preventing the lineage graph from accumulating a growing body of unreviewed inferences that appear as confident provenance.

**Why it's deferred:** The lineage graph in MVP is too sparse for decay to have observable effect. Decay on a graph with <100 edges produces no meaningful distinction between confirmed and long-unconfirmed edges — the graph simply doesn't have the density to reveal the pattern. Introducing a decay scheduler before density is reached adds operational complexity with no practical benefit.

**v1 dependency:** The lineage graph must have meaningful density (>100 edges with a mix of human-confirmed and AI-inferred) before calibrating decay rates is tractable. In MVP, lineage confidence values are static after edge creation: 1.0 (human-confirmed), 0.7 (AI-inferred with supporting evidence), 0.4 (speculative).

**Architecture consideration:** When decay is introduced, it requires a scheduled background job (cron or queue-based) that applies decay to eligible edges periodically. The confidence column already supports this — no schema change is needed to add decay in v2.

---

## Multi-Tenant Support

**What it is:** Multiple studios or teams using the same system with data isolation.

**Why it's deferred:** Multi-tenancy is an infrastructure concern that imposes schema requirements (tenant ID on every table) and access control requirements that complicate the v1 architecture without adding provenance value. Single-tenant first.

**v1 dependency:** The domain model must be stable before introducing tenant partitioning. Schema changes to add tenant IDs after the fact are mechanical but disruptive.
