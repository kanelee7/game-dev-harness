# Draft Spec Outline

## Status

Pre-implementation. Architecture documentation is complete. This outline captures the structure of the formal implementation spec to be written before development begins.

The formal spec will be written by invoking the writing-plans process. This outline serves as the scaffold.

---

## System Identity

**Name (working):** Game Dev Context Harness

**One-line description:** A queryable operational memory and decision provenance system for game development teams.

**Core loop:**
```
artifact ingested
→ signal detected
→ candidate proposed
→ human confirms (in-tool, lightweight)
→ deep extraction runs
→ human reviews and canonizes (dedicated UI)
→ canonical decision record in operational memory
→ queryable by humans (now and historically)
→ (future) queryable by AI agents
```

---

## Spec Sections (to be written)

### 1. System Overview
- Product identity and differentiation from K9
- Core problem: decision provenance failures
- Primary users and their jobs
- MVP domain: live ops and balance management
- Architecture philosophy: detect presence first, extract meaning later

### 2. Data Model
- `artifacts` table and versioning semantics
- `signal_assessments` table
- `decision_events` table (all fields, grouped by population stage)
- `decision_sources` table (many-to-many)
- `lineage_edges` table
- `confirmation_actions` table
- `state_transitions` table (append-only log)
- JSONB usage policy and boundary rule
- pgvector extension setup

### 3. Lifecycle State Machine
- All states with definitions
- All transitions with preconditions
- Hard rules
- Canonization gate requirements
- State transition logging requirements

### 4. Epistemic State Machine
- All states with definitions (active, contested, superseded, retracted)
- All transitions with triggers
- Superseded vs. retracted distinction
- Revision vs. supersession distinction
- Epistemic state and temporal reconstruction interaction

### 5. Ingestion Pipeline
- Connector architecture (Jira, Linear)
- Artifact normalization format
- Artifact versioning and re-ingestion semantics
- Rule-based pre-filter (configurable labels and markers)
- Signal detection: prompt structure, signal types, output format
- Model versioning: model_version and prompt_hash requirements
- Candidate proposal: threshold configuration, candidate fields
- Notification dispatch: target selection, message format, webhook handling

### 6. Confirmation Workflow
- In-tool notification format and actions
- Webhook receiver: confirm/reject/needs_edit handling
- Confirmation action logging
- Deep extraction trigger and prompt structure
- Extraction span capture requirements
- Draft state entry and dedicated UI pre-population
- Reassessment semantics (existing candidate at various states)

### 7. Canonization Workflow
- Dedicated UI: field editing, rationale_confidence setting
- Canonization gate validation logic
- State transition logging on canonization
- Lineage link proposal and confirmation flow
- Supersession workflow (linking new to prior canonical event)

### 8. Retrieval Architecture
- Mode 1: Lookup — filter parameters, SQL structure
- Mode 2: Semantic search — embedding strategy, state filter, pgvector query
- Mode 3: Lineage traversal — recursive CTE structure, direction, confidence filter
- Mode 4: Temporal reconstruction — full algorithm, state_transitions join, superseded handling
- Intent classification: prompt structure, output schema
- Query composition: multi-mode orchestration logic
- Response generation: grounding prompt, citation format, gap disclosure
- Evidence chain UI: fields displayed, source quote affordance

### 9. Confidence Model
- Signal confidence: how calculated, stored, versioned
- Rationale confidence: enum values, UI enforcement of explicit setting
- Entity resolution confidence: default values, human confirmation mechanics
- Lineage confidence: decay logic, false-inference storage
- Temporal confidence: values and current non-use in reconstruction ranking

### 10. Extraction Provenance
- Span structure: artifact_id, comment_id, start, end, quote
- Storage in extraction_metadata JSONB
- Prompt instruction for span production
- Unidentifiable span representation
- "Show source quote" UI affordance
- v2 upgrade path to extraction_evidence table

### 11. User Flows
- Flow 1: Lightweight confirmation (in-tool)
- Flow 2: Deep editing and canonization (dedicated UI)
- Flow 3: Natural language provenance query
- Flow 4: Temporal reconstruction query
- Flow 5: Manual decision proposal
- Flow 6: New evidence review for existing canonical record

### 12. Non-Goals and Explicit Rejections
- (See docs/product/non-goals.md — to be incorporated)

### 13. MVP Scope and Success Criteria
- (See docs/product/mvp-scope.md — to be incorporated)

### 14. Architectural Risks
- Entity resolution quality as the central technical risk
- False merge vs. false split cost asymmetry
- NL intent classification errors compounding
- Confidence inflation from rubber-stamp confirmation
- Sparse lineage graph misread as complete provenance
- Retroactively captured decisions and temporal accuracy questions

### 15. Unresolved Questions
- Whether to weight temporal reconstruction results by event_at_confidence
- Whether to support a `captured_at <= X` query mode alongside `event_at <= X` reconstruction
- Decay rate for unconfirmed lineage confidence
- Threshold strategy for domain-specific signal detection overrides
- Whether extraction span accuracy should factor into rationale_confidence

---

## Document References

All architectural documentation lives in `docs/architecture/`. The spec will consolidate and formalize these into implementation-level specifications.

| Topic | Architecture doc |
|---|---|
| Storage model | `docs/architecture/storage-model.md` |
| Ingestion pipeline | `docs/architecture/ingestion-pipeline.md` |
| Signal detection | `docs/architecture/signal-detection.md` |
| Event model | `docs/architecture/event-model.md` |
| State machines | `docs/architecture/state-machines.md` |
| Lineage model | `docs/architecture/lineage-model.md` |
| Retrieval architecture | `docs/architecture/retrieval-architecture.md` |
| Temporal reconstruction | `docs/architecture/temporal-reconstruction.md` |
| Confidence model | `docs/architecture/confidence-model.md` |
| Extraction provenance | `docs/architecture/extraction-provenance.md` |
| MVP scope | `docs/product/mvp-scope.md` |
| Non-goals | `docs/product/non-goals.md` |
| User flows | `docs/product/user-flows.md` |
| Future directions | `docs/product/future-directions.md` |
