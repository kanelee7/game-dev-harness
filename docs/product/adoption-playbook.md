# Adoption Playbook

## Purpose

This document addresses the adoption dynamics that the provenance architecture requires but does not guarantee. The system is designed for a world where the canonical layer is populated. Getting from an empty canonical layer to a populated one is a human problem, not a technical problem — and it is the highest-risk phase of deployment.

The central failure mode to avoid: a growing raw/draft queue, an empty canonical layer, and a team that stopped engaging with the system after week two. If confirmation stops, provenance stops. No architecture fixes this.

---

## Empty-State UX Philosophy

An empty canonical layer should not feel like a broken system. It should feel like a system actively forming memory.

**Frame the empty state as coverage formation, not absence.**

The system has two kinds of useful output on day 0:
1. **Candidates** — "We found this discussion. Did a decision happen here?"
2. **Provenance gaps** — "We have no canonical record for this system yet — this is a coverage gap we can now see."

Both are valuable before a single canonical record exists. The UI must surface both clearly, not hide behind emptiness.

**Specific empty-state principles:**

- Every empty list view shows what *will* appear there, with a prompt to seed the first record. Not a blank screen.
- The confirmation queue on day 0 is the primary engagement surface. It should convey: "Memory formation is in progress. Review these candidates to grow your provenance layer."
- The timeline page with zero canonical records shows coverage gaps for each known system — surfacing the absence of provenance as an actionable insight, not as a loading spinner.
- Provenance gap responses ("no canonical record found for weapon balance") are framed as: "No record yet — propose one?" with a direct link to manual proposal.
- Progress language: "0 decisions documented, 5 candidates awaiting review" is informative. "No decisions found" is not.
- The query interface on day 0 should still accept queries and return gap disclosures. A query that returns "no canonical record exists for this system in this period" is a useful answer on day 0.

**The system should feel like it is building something, not waiting to become useful.**

---

## First 30 Days — Memory Formation

**Goal:** The system captures its first 5–10 canonical records. The team learns the confirmation workflow. The system surfaces gaps the team already intuitively knows about.

**Day 0 onboarding flow (Flow 7 in user-flows.md):**
1. Studio admin configures domain labels and deploys the connector
2. The system begins ingesting artifacts forward from the deployment date
3. First-time users see: the empty timeline, the candidate queue (likely empty on day 0), and a prompt: "While the system ingests recent activity, start by recording a decision manually."
4. The prompt links to the manual proposal flow (Flow 5). The first canonical record is typically a manually proposed recent decision — something the team knows happened in the last 30 days.
5. As artifacts ingest, the confirmation queue populates. The team receives their first confirmation requests.

**What healthy day-0–30 looks like:**
- 3–10 artifacts ingested and signal-detected
- 2–5 candidates surfaced (above surface_threshold)
- 1–3 confirmed; 1–3 rejected (both are healthy outcomes — rejection is signal)
- 1–2 canonical records achieved through the pipeline
- 1–3 manual proposals (team members who know a decision happened before ingestion cutover)

**What unhealthy day-0–30 looks like:**
- Zero confirmations in the first 14 days (team hasn't engaged with the flow)
- Confirmation queue growing with unread notifications (notification fatigue already setting in)
- Admin configured thresholds too high (no candidates surfaced despite active ticket flow)

**Day-30 milestone:** The team has confirmed at least one candidate. At least one canonical record exists. The query interface returns at least one non-gap result.

---

## Days 30–60 — Flow Stabilization

**Goal:** The confirmation workflow runs without manual facilitation. The team develops a triage habit. The canonical layer has 10–25 records.

**What to watch:**
- Confirmation rate (candidates confirmed or rejected / candidates surfaced): should be rising. If flat or declining, the notification mechanism or threshold needs adjustment.
- Candidate age in queue: if growing, confirmation is falling behind.
- Who is confirming: if only one person is confirming, the workflow has a single point of failure. Distribute confirmation responsibility across at least 2 team members.

**Day-60 milestone:** Confirmation happens without prompting. At least 15 canonical records. The temporal reconstruction query returns useful context for a real question the team has.

---

## Days 60–90 — Provenance Habit

**Goal:** The team treats canonical provenance as a normal part of their decision-making context. Coverage grows organically. Query results are regularly referenced in team discussions.

**Indicators of success at day 90:**
- Someone on the team references a canonical record in a design discussion without being prompted
- A "why did we do this?" question is answered from the provenance UI rather than Slack archaeology
- At least one incident response is enriched by temporal reconstruction ("what did we believe about this system before the incident?")

**What to do at day 90:**
- Review threshold calibration (see signal-detection.md calibration section)
- Review which systems have dense coverage vs. gaps
- Consider selective historical import for 1–2 high-priority systems (see future-directions.md)

---

## Queue Health Metrics and Decay Thresholds

Queue health is a first-class operational concern. The confirmation loop is the critical path. If it degrades, the system produces no new canonical records regardless of how well the ingestion and retrieval layers work.

### Metrics Definitions

**Confirmation throughput** — candidates confirmed (Y/N/edit) per week, trailing 4 weeks. This is the primary health signal.

**Median candidate age** — median days between candidate creation and first confirmation action, for candidates acted upon in the trailing 30 days.

**Ignored candidate ratio** — candidates created more than 14 days ago with no confirmation action / total candidates surfaced in that period.

**Canonical conversion rate** — canonical records created in the last 30 days / candidates surfaced in the last 30 days. Denominator lag: a confirmed candidate takes time to move through draft → reviewed → canonical.

### Thresholds

These thresholds are calibrated for a small live ops team (3–8 people). Adjust denominator for team size.

| Metric | Healthy | Warning | Alert |
|---|---|---|---|
| Confirmation throughput | ≥ 3 actions/week | 1–2 actions/week | 0 actions for 10+ days |
| Median candidate age | < 5 days | 5–14 days | > 14 days |
| Ignored candidate ratio | < 30% | 30–60% | > 60% |
| Canonical conversion rate | > 20% | 10–20% | < 10% |

### What Each Threshold Indicates

**Throughput → 0 for 10+ days:** The confirmation loop has stopped. Immediate investigation: are notifications reaching actors? Is the threshold set so high that candidates are rarely surfaced? Has the team lost access to the UI?

**Median age > 14 days:** Notifications are reaching actors but they're not acting. Either the proposed summaries are not compelling, the confirmation action is too much friction, or the team has deprioritized the system. Consider raising surface_threshold to reduce noise, or explicitly reviewing the notification format.

**Ignored ratio > 60%:** Most surfaced candidates are being silently ignored. This is a signal quality or fatigue problem. Candidates may be irrelevant to the team's current focus (wrong domain labels?), or the volume may be too high relative to team bandwidth. Raise surface_threshold or reduce domain label scope.

**Canonical conversion rate < 10%:** Candidates are being confirmed but very few complete the canonization journey. Confirmed candidates may be stalling in draft or reviewed state. The deep editing workflow may have too much friction, or the team may lack designated canonization actors (leads/producers who canonize).

### Intervention Playbook

**Confirmation throughput alert:**
1. Check notification delivery (Jira bot or Linear integration operational?)
2. Verify surface_threshold is not set above 0.85 (too restrictive)
3. Schedule a brief team sync to demonstrate the confirmation flow
4. Consider designating a rotating "provenance champion" who owns the queue each week

**Queue age warning:**
1. Review the oldest 3 candidates — are they actually decision-worthy?
2. If most are marginal, raise surface_threshold by 0.05
3. Enable bulk dismissal so actors can clear stale candidates with a single action

**Canonical conversion rate warning:**
1. Check how many confirmed candidates are stuck in draft or reviewed state
2. Identify who the canonization actor should be (typically a lead designer or producer)
3. Ensure that person has access to the dedicated UI and understands the canonization gate

---

## Threshold Calibration by Phase

Threshold calibration is a monthly operational review, not a one-time setup. See signal-detection.md for the full calibration playbook.

**Days 0–30:** Start with defaults (surface=0.70, store=0.50). Do not adjust during the first 30 days. The system needs baseline data before calibration is meaningful.

**Day 30 review:** Look at the signal score distribution across confirmed vs. rejected candidates. If the majority of confirmed candidates scored 0.70–0.75 (barely above threshold), the threshold may be too low. If the team is frequently manually proposing decisions that scored below threshold, it may be too high.

**Day 60+ review:** Adjust by domain. Incident-labeled tickets warrant a lower surface threshold (higher recall priority). Design-authored tickets may tolerate a higher threshold (lower noise tolerance).

---

## Seed Record Strategy

The demo seed data (Task 17 in the implementation plan) must simulate a realistic 30-day studio history, not just technically varied data. The seed should:

- Include 5–8 canonical decisions across 3–4 different game systems (weapon balance, economy, progression, matchmaking)
- Include at least one supersession chain (decision A was active, decision B superseded it)
- Include at least one decision with `rationale_confidence: UNKNOWN` and null rationale (demonstrates "reasoning lost")
- Include at least one decision with `event_at_confidence: LOW` and a populated `eventAtSource`
- Include at least 2 deliberate provenance gaps (systems with no canonical records) for demo query responses
- Include at least one "stale" candidate (RAW state, created >14 days ago) to demonstrate queue health indicator
- Span the decisions across the past 90 days by `event_at` so temporal reconstruction queries are interesting

This produces a demo that answers real questions: "what existed before the incident?", "why was damage reduced?", "what's our coverage of the economy system?"
