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

Two connector types for MVP: Jira REST API and Linear GraphQL API. Both normalize to the same internal format. Connector logic is isolated — adding new source types does not affect downstream stages.

**Artifact versioning:** If the connector detects that a previously ingested source document has changed (new comment, status change, new link), it creates a new `artifacts` row with `artifact_version` incremented and `previous_artifact_id` pointing to the prior version. It does not update the existing row. The chain of rows is the artifact's history.

---

## Stage 2: Rule-Based Pre-Filter

**Responsibility:** Eliminate obvious non-decisions before spending LLM inference.

Most workflow artifacts are noise: status updates, questions, assignment changes, formatting edits. The pre-filter applies cheap, deterministic rules to identify artifacts worth signal-detecting.

An artifact passes the filter if it meets any of:
- Has a domain label: `balance`, `hotfix`, `live-ops`, `incident`, `rollback` (configurable per deployment)
- Has a linked commit SHA, PR reference, or deployment link
- Status changed to resolved/closed/approved with ≥ 3 comments from ≥ 2 distinct authors
- Title or labels contain urgency markers: `P0`, `P1`, `urgent`, `production`

Artifacts that fail the filter: stored as `artifacts`, no `signal_assessment` created. They remain accessible as raw context for manual search or retroactive candidate proposal, but the pipeline does not process them further.

**Configuration:** Domain labels and urgency markers are deployment-level config, not hardcoded. Different studios may use different terminology.

**Why this stage matters:** Without pre-filtering, LLM signal detection runs on every comment and status update. This creates both cost and trust problems — a high false-positive rate on signal detection degrades team confidence in the system's proposals.

---

## Stage 3: Signal Detection

**Responsibility:** Classify whether a decision-level signal is present in the artifact.

Signal detection does **not** extract the decision. It answers a single question: *does this artifact contain meaningful evidence that a decision was made?*

Output: one `signal_assessments` row. See [signal-detection.md](signal-detection.md) for full signal type definitions, scoring approach, and model versioning discipline.

The signal score and detected signal types are the only AI outputs that enter the pipeline at ingest time. Everything else — rationale, trigger type, alternatives, affected systems — stays raw.

---

## Stage 4: Candidate Proposal

**Responsibility:** Create a minimal decision event record when signal exceeds threshold.

Two configurable thresholds:
- `store_threshold` (default: 0.50): create a candidate, store it, but do not surface it actively
- `surface_threshold` (default: 0.70): create a candidate and dispatch a confirmation notification

Between 0.50–0.70: candidate stored as `lifecycle_state: raw`, visible in the dedicated UI's unconfirmed queue, no notification sent.

Above 0.70: candidate created and notification dispatched.

Below 0.50: no candidate created. Artifact stored as raw context only.

**Candidate record at this stage includes:**
- `lifecycle_state: raw`
- `primary_artifact_id`
- `event_at`: estimated from artifact resolution or last-comment timestamp
- `confidence_score`: derived from signal score
- `proposed_summary`: 1–2 sentence AI-generated description of what the decision appears to be about (for the notification)
- `trigger_hint`: provisional rough classification (not a structured `trigger_type`)

**What is NOT in the candidate at this stage:**
- `rationale` (null)
- `trigger_type` (null — `trigger_hint` only)
- `affected_systems` (null)
- `alternatives_considered` (null)

These fields are populated only after confirmation triggers deep extraction.

**Domain-specific threshold overrides:** Incident-labeled tickets default to a lower `surface_threshold` because the cost of missing an incident-driven decision is higher than the cost of surfacing a false positive.

---

## Stage 5: Notification Dispatch

**Responsibility:** Deliver the confirmation request to the people who can respond to it.

Notification targets: ticket reporter, current assignees, author of the last substantive comment. Not the full team.

Notification content:
- "I detected a potential decision in this discussion."
- The `proposed_summary` from the candidate record
- Three actions: **Confirm** / **Reject** / **Needs Edit**
- A link to the candidate record in the dedicated provenance UI

Delivery for MVP: Jira comment (posted by integration bot) or Linear mention. Slack DM is an optional connector — not required for MVP.

Human response triggers a webhook that creates an immutable `confirmation_actions` record and transitions the candidate's `lifecycle_state`.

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
