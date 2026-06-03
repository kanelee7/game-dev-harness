# Ingestion Pipeline

## Overview

The ingestion pipeline has five sequential stages. Each stage has exactly one responsibility and does not bleed into the next. The pipeline is designed to be cheap at ingest time — expensive AI work is deferred until after human confirmation.

```
Source System (Jira / Linear)
        │
        ▼
Stage 1: Connector          — normalize to internal format, no AI
        │
        ▼
Stage 2: Rule-Based Filter  — eliminate obvious non-decisions cheaply
        │ (passes filter)
        ▼
Stage 3: Signal Detection   — AI classification: is a decision present?
        │ (above threshold)
        ▼
Stage 4: Candidate Proposal — create minimal decision_event, estimate event_at
        │
        ▼
Stage 5: Notification       — dispatch in-tool confirmation request
```

---

## Stage 1: Connector

**Responsibility:** Fetch source artifacts, normalize into internal format, store immutably.

The connector does nothing except data normalization. No AI. No signal detection. No structuring.

Output: one `artifacts` row per ingested document. The row is immutable after creation.

Normalized fields extracted regardless of source:
- `source_type` (e.g., `jira_ticket`, `linear_issue`)
- `source_id` (external identifier)
- `source_url` (deep link back to source)
- `raw_payload` (complete API response, JSONB, never modified)
- `parsed_content` (JSONB: title, description, comments array with authors/timestamps, status history, linked issues, labels, assignees)
- `source_created_at`, `source_modified_at`, `ingested_at`
- `connector_version` (which connector version produced this — for reproducibility)

## Current Implementation Status

| Stage | Responsibility | Status | Implementation |
| :--- | :--- | :--- | :--- |
| **1: Connector** | Normalization | **Mocked** | `src/lib/pipeline/ingest.ts` |
| **2: Pre-Filter** | Noise Reduction | **Active** | `src/lib/pipeline/prefilter.ts` |
| **3: Detection** | Signal Classification | **Active** | `src/lib/pipeline/signal-detect.ts` |
| **4: Proposal** | Candidate Creation | **Active** | `src/lib/pipeline/candidates.ts` |
| **5: Notification**| Actor Engagement | **Mocked** | Console / Internal Status |

---

## Stage 1: Connector (Mocked)

**Responsibility:** Fetch source artifacts, normalize into internal format, store immutably.

In the current version, this is implemented as `ingestMockArtifact`. It simulates the arrival of Jira-like or Linear-like ticket data.

**Future Roadmap:** Production connectors for Jira REST API and Linear GraphQL API are planned.

**Artifact versioning:** If the connector detects that a previously ingested source document has changed (new comment, status change, new link), it creates a new `artifacts` row with `artifact_version` incremented and `previous_artifact_id` pointing to the prior version. It does not update the existing row. The chain of rows is the artifact's history.

---

## Stage 2: Rule-Based Pre-Filter

**Responsibility:** Eliminate obvious non-decisions before spending LLM inference.

An artifact passes the filter if it meets any of:
- Has a domain label: `balance`, `hotfix`, `live-ops`, `incident`, `rollback`
- Has a linked commit SHA, PR reference, or deployment link
- Status changed to resolved/closed/approved with ≥ 3 comments from ≥ 2 distinct authors
- Title or labels contain urgency markers: `P0`, `P1`, `urgent`, `production`

---

## Stage 3: Signal Detection

**Responsibility:** Classify whether a decision-level signal is present in the artifact.

Signal detection does **not** extract the decision. It answers a single question: *does this artifact contain meaningful evidence that a decision was made?*

Output: one `signal_assessments` row. See [signal-detection.md](signal-detection.md) for full signal type definitions and scoring.

---

## Stage 4: Candidate Proposal

**Responsibility:** Create a minimal decision event record when signal exceeds threshold.

Two configurable thresholds:
- `store_threshold` (default: 0.50): create a candidate, store it, but do not surface it actively
- `surface_threshold` (default: 0.70): create a candidate and dispatch a confirmation notification

---

## Stage 5: Notification Dispatch (Planned)

**Responsibility:** Deliver the confirmation request to the people who can respond to it.

**Current State:** No external notifications are dispatched. Candidates appear in the confirmation queue within the system UI.

**Future Roadmap:** 
- **Jira/Linear Bot:** Automated comments on source tickets.
- **Slack:** DM delivery to relevant actors.

---

## Artifact Mutation and Reassessment

Source artifacts evolve. A Jira ticket may gain new comments, new links, and a status change after its initial ingestion. The pipeline handles this without mutating existing records.

**How evolution is captured:**

When the connector detects a meaningful change to a previously ingested source document, it creates a new `artifacts` row (new version). "Meaningful change" is defined as:

- New comments with substantive content (configurable word-count threshold)
- Status changed to resolved/approved/done
- New commit, PR, or deployment links added
- New domain labels added matching the pre-filter criteria

Minor changes (assignee update, label rename, description formatting) do not create new artifact versions.

**How reassessment interacts with existing candidates:**

| Existing state of associated decision event | New signal score is higher | Action |
|---|---|---|
| No candidate exists | — | Normal flow: create candidate if above threshold |
| `raw` (unnotified) | Yes | Update `primary_artifact_id` to new version, update `confidence_score`, log in `state_transitions` |
| `rejected` | Any | Create a **new** candidate with `prior_rejection_id` FK. Notification explicitly states prior rejection. Human decides fresh. |
| `reviewed` or `canonical` | Any | Do not mutate the event. Create an `evidence_flag` linked to the new artifact version. Surface as "new evidence available" in dedicated UI. |

**Critical rule:** A `reviewed` or `canonical` record is never silently mutated by reassessment. New evidence is held at arm's length until a human explicitly incorporates it. This preserves temporal reconstruction integrity: `canonized_at` remains the accurate timestamp of when the human reviewed the record, and the evidence that existed at that moment is frozen by FK.

---

## Possible-Duplicate Surfacing

Entity resolution in MVP is conservative: one artifact maps to at most one candidate. The system does not auto-merge candidates that appear to refer to the same underlying decision. However, it does surface possible duplicates as a UI affordance — giving humans the information they need to make the merge decision themselves.

**When it triggers:** After a new candidate is created, the system runs a pgvector similarity check against existing non-REJECTED `DecisionEvent` records. If cosine similarity between the new candidate's `proposedSummary` embedding and any existing event's embedding exceeds 0.85, the candidate is flagged.

**How it's stored:** The flag is stored in `extractionMetadata` JSONB on the new candidate:

```json
{
  "possibleDuplicateOf": [
    {
      "id": "existing-event-id",
      "similarity": 0.91,
      "proposedSummary": "Reduce weapon damage by 15% in response to TTK outliers"
    }
  ]
}
```

No new schema column is required. The JSONB field is sufficient for MVP.

**How it surfaces:** The confirmation UI displays a warning when `possibleDuplicateOf` is populated: "This candidate may overlap with an existing decision. Review before confirming." The user can dismiss the flag (no duplication) or link the records manually using a `responds_to` lineage edge and archive one of the candidates.

**What does NOT happen:** The system does not auto-merge candidates. It does not prevent canonization of a flagged candidate — it only requires explicit dismissal. The conservative bias is preserved.

**Why this matters:** Design, engineering, and QA tickets often discuss the same underlying decision from different team perspectives. Without possible-duplicate surfacing, all three may become separate canonical records with subtly different (and potentially contradictory) rationales. The surfacing gives humans the opportunity to recognize this and consolidate intentionally.

---

## Review Queue Decay

Review queue decay is a named failure mode, not an edge case. It occurs when the confirmation loop degrades: candidates accumulate in the raw/draft queue without being confirmed or rejected, and the canonical layer stops growing.

**Definition:** The confirmation loop is decaying when any of the following are true:
- Confirmation throughput drops to 0 for 10+ consecutive days
- Median candidate age in queue exceeds 14 days
- Ignored candidate ratio (candidates >14 days old with no action) exceeds 60%

**Why decay happens:**

1. **Threshold miscalibration:** surface_threshold is set too low, flooding actors with low-quality candidates. Solution: raise threshold, review rejection patterns.
2. **Notification non-delivery:** the Jira/Linear integration bot is down or misconfigured. Candidates are created but actors never see the notification.
3. **Actor friction:** the confirmation UX is unfamiliar, takes more than 30 seconds, or the link to the confirmation interface is broken.
4. **Bandwidth mismatch:** the system is surfacing candidates faster than the team can review them. Not a quality problem — a throughput problem. Solution: raise threshold, assign a dedicated reviewer, or enable domain-specific throttling.
5. **Relevance mismatch:** the domain labels are capturing the wrong ticket types and actors don't recognize the candidates as decisions they made.

**Detection:** The UI surfaces queue health metrics persistently — candidate count, oldest candidate age, trailing confirmation rate — without requiring navigation to a settings page. See adoption-playbook.md for thresholds and the intervention playbook.

**Consequences of undetected decay:** The canonical layer stops growing. The system remains useful for whatever canonical records already exist, but new decisions are not being captured. Over time, the provenance layer diverges from operational reality. Teams that don't see value from the system (because the canonical layer is thin) stop confirming candidates, accelerating the decay.

**Prevention over recovery:** Threshold calibration at day 30 and day 60 (see signal-detection.md) is the primary prevention mechanism. Decay is much easier to prevent than recover from. A team that hasn't confirmed candidates in 3 weeks is significantly harder to re-engage than one that confirms candidates routinely.
