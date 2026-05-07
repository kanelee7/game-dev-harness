# User Flows

## Actors

**Game designer / live ops specialist:** Primary confirmation actor. Receives in-tool notifications, confirms or rejects candidates, provides rationale context.

**Lead designer / producer:** Primary canonization actor. Reviews confirmed records, sets rationale confidence, canonizes. Also the primary query user for historical provenance.

**QA / release engineer:** Secondary query user. Uses the system during incident response and release preparation to understand what decisions preceded a change.

**Studio admin:** Configures domain labels, threshold overrides, manages archived versions.

---

## Flow 1: Lightweight Confirmation (In-Tool)

**Trigger:** Signal detection identifies a decision candidate. Signal score exceeds surface threshold. Notification dispatched.

**Where it happens:** Jira comment or Linear mention (in-tool, not requiring the dedicated UI).

**Steps:**
1. Team member sees notification in the ticket they were part of: "I detected a potential decision in this discussion: [proposed summary]. Is this accurate?"
2. Three action buttons: **Confirm** / **Reject** / **Needs Edit**
3. Team member reads the proposed summary

**Path A — Confirm:**
- Confirmation action logged (immutable)
- Deep extraction runs against the primary artifact
- Decision event transitions to `lifecycle_state: draft` with structured fields populated
- Team member receives a follow-up: "Draft created. Review it here: [link to dedicated UI]"

**Path B — Reject:**
- Rejection action logged (immutable)
- Decision event transitions to `lifecycle_state: rejected`
- No deep extraction runs
- Signal pattern stored as negative feedback

**Path C — Needs Edit:**
- Confirmation action logged with `action: needs_edit`
- Link opens the decision event in dedicated UI
- Deep extraction has already run so the UI shows pre-populated fields
- Flow continues into Flow 2

**Design notes:**
- The notification must be brief enough that a team member can make a Confirm/Reject decision in under 10 seconds for the common case
- The Confirm action should feel like "yes, this happened" — not "I've reviewed all the details"
- Full review happens in the dedicated UI, not in the in-tool notification

---

## Flow 2: Deep Editing and Canonization (Dedicated UI)

**Trigger:** User opens a decision event draft, either from a Confirm action (via follow-up link) or from the unconfirmed queue in the dedicated UI.

**Where it happens:** Dedicated provenance UI.

**Steps:**
1. User sees decision event with AI-extracted fields pre-populated:
   - Proposed summary
   - Trigger type (from extraction, editable)
   - Rationale (free text, AI-extracted, editable)
   - Affected systems (list, editable)
   - Alternatives considered (list with rejection reasons, editable)
   - event_at estimate (editable)
   - Source artifact link

2. User reviews each field. For each:
   - Accept as-is (no action)
   - Edit (freeform or structured)
   - Delete (field is wrong, not just imprecise)

3. User sets `rationale_confidence`:
   - `high`: rationale is explicitly stated and well-evidenced
   - `medium`: rationale is inferable from context
   - `low`: rationale is speculative
   - `unknown`: rationale cannot be recovered — user explicitly marks this

4. User optionally proposes lineage links: "this decision was a response to [existing event]" or "this decision supersedes [existing event]"

5. User clicks "Mark as Reviewed" → record transitions to `reviewed`

6. Optional: user clicks "Canonize" immediately → record transitions to `canonical`

   Or: user saves as `reviewed` and a producer/lead canonizes later

**Canonization gate:**
- `rationale_confidence` must be set (cannot be unset)
- `rationale` must be either populated or explicitly null with `rationale_confidence: unknown`
- System prompts: "Canonizing this record will make it part of the permanent operational memory. Confirm?"

---

## Flow 3: Natural Language Provenance Query

**Trigger:** User needs to understand why something is the way it is, what context existed before an event, or what decisions have been made in an area.

**Where it happens:** Dedicated UI, query interface.

**Example queries:**
- "Why was weapon damage reduced in Q1 2024?"
- "What did we believe about the economy system before the March incident?"
- "What decisions preceded the 1.4 patch?"
- "Show me all incident-driven balance decisions"

**Steps:**
1. User types natural language query
2. System classifies intent, constructs query plan (visible to user as "searching: temporal reconstruction + semantic search")
3. Results returned with evidence chain:
   - Answer text (grounded)
   - Source decision events (linked)
   - Epistemic state labels (active / superseded / contested)
   - Rationale confidence indicators
   - Source artifact links
   - "Show source quote" affordance per extracted field

4. If a provenance gap is found: "No canonical decision record exists for [system] in [period]." This is presented as actionable, not as an empty result:
   - "Propose a decision for this period?"
   - Link to manual proposal flow

---

## Flow 4: Temporal Reconstruction Query

**Trigger:** User needs to understand what was believed at a specific historical date — before an incident, before a patch, before a design review.

**Where it happens:** Dedicated UI, query interface.

**Example queries:**
- "What were the active canonical decisions about weapon balance on March 14, 2024?"
- "What context existed when patch 1.3 shipped?"
- "What did the team believe about TTK before the incident?"

**Steps:**
1. User provides a date reference (explicit or contextual: "before the March incident")
2. System runs temporal reconstruction query against `state_transitions`
3. Results show decision events that were `canonical + active` as of that date:
   - Events that have since been superseded are labeled "superseded [date]"
   - Events that have since been retracted are excluded from results
   - Each result shows its epistemic state as of the query date

4. User sees: "As of [date], the following decisions were canonical about [topic]:"

---

## Flow 5: Manual Decision Proposal

**Trigger:** User knows a decision occurred but the system did not detect it, or wants to add a historical decision that predates the system's ingestion range.

**Where it happens:** Dedicated UI, from any artifact view or from query results showing a provenance gap.

**Steps:**
1. User navigates to an artifact (or creates a new decision without an artifact)
2. Clicks "Propose as Decision"
3. Decision event created with `manually_proposed: true`, `signal_score: null`
4. User fills in fields directly (no AI extraction pre-fill if no artifact is linked)
5. User sets `rationale_confidence` and all structured fields
6. User clicks "Canonize" directly (bypass draft/reviewed — manual proposals are already human-authored)

This flow prevents AI visibility bias: only AI-detected decisions are surfaced by the pipeline, but any decision can be manually entered by humans who have direct knowledge of it.

---

## Flow 6: Reviewing New Evidence for Existing Canonical Record

**Trigger:** The pipeline detected new artifact content (evolved source document) linked to an existing canonical record. An "evidence flag" was created.

**Where it happens:** Dedicated UI notification or inbox.

**Steps:**
1. User sees: "New content appeared in [source ticket] after you canonized [decision event]. Would you like to review it?"
2. User views the new artifact version alongside the existing canonical record
3. Options:
   - **Incorporate**: open the decision event for revision, update fields based on new evidence
   - **Link as corroboration**: add the new artifact as an additional source without changing the canonical record
   - **Dismiss**: acknowledge the flag, no changes needed

Any changes made in option A create `state_transitions` entries with previous and new values.

---

## Flow 7: First-Time Setup (Empty-State Onboarding)

**Trigger:** A new studio deploys the system. No canonical records exist. The first user opens the UI.

**Where it happens:** Dedicated provenance UI, all views.

**What the user sees on day 0:**
- Timeline page: no canonical decisions displayed. The page shows coverage gaps by game system — a list of systems derived from domain label configuration with "0 decisions documented" per system. Each gap has a "Propose a decision for this system?" link.
- Confirmation queue: may be empty (if no artifacts have been ingested yet) or populated with early candidates from the first ingestion run. If empty, shows: "No candidates yet — artifacts are being ingested. Check back soon, or propose a decision manually."
- Query interface: fully functional. Queries return gap disclosures, not errors. The gap response includes: "No canonical decision record exists for [topic] yet — propose one?"

**Onboarding prompt:**
While artifacts ingest, the system surfaces a one-time prompt: "Start by recording a recent decision you know happened. This seeds your first canonical record and helps calibrate signal detection."

Link → Flow 5 (Manual Decision Proposal)

**First record milestone:**
When the first canonical record is created (either via pipeline confirmation or manual proposal), the timeline page transitions from empty-state mode to active mode, and the first record is prominently surfaced.

**Design notes:**
- The empty state should convey progress and formation, not absence
- Every empty-state view should name what is being formed ("Decision provenance for weapon_balance, economy, progression") rather than showing a generic "no results" message
- Confirmation queue empty-state should not say "nothing to review" — say "Checking for new candidates" with a timestamp of the last ingestion run

---

## Flow 8: Queue Decay Recovery

**Trigger:** Queue health metrics cross a warning or alert threshold (see adoption-playbook.md). Oldest candidate in queue is >14 days old, or confirmation throughput drops to 0 for 10+ days.

**Where it happens:** Dedicated provenance UI — queue health banner visible on all pages; confirmation queue page.

**What the lead sees:**
- A persistent queue health banner (top of every page): "Confirmation queue needs attention — 8 candidates awaiting review, oldest 21 days old."
- Clicking the banner opens the confirmation queue sorted by age (oldest first).

**On the confirmation queue during decay recovery:**
1. Queue shows candidate age prominently (e.g., "21 days ago") rather than burying the date
2. A "Dismiss with reason" button is available for each candidate (in addition to Confirm/Reject/Needs Edit)
3. Bulk "Dismiss all stale" option available for candidates older than N days — requires selecting a reason from a dropdown (not free text): "Not a decision-worthy discussion", "Already documented elsewhere", "Out of scope for this system"
4. The queue page shows a recommendation if ignored ratio is high: "Consider raising your signal threshold to reduce candidate volume"

**Bulk dismissal:**
- Each bulk dismissal creates one `ConfirmationAction` record per candidate with `action: bulk_dismissed` and the selected reason
- This prevents silent queue decay while maintaining the append-only action log
- Bulk-dismissed candidates transition to `lifecycle_state: REJECTED` via the transition service (not direct mutation)

**After recovery:**
Queue health banner clears when all metrics return to healthy range. The weekly confirmation rate is used as the trailing indicator.
