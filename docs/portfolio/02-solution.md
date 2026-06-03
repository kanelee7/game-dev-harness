# Solution: AI-Powered Decision Provenance System

## Overview
The system enables game studios to capture, structure, and retrieve the reasoning behind consequential decisions. It acts as a "provenance engine" that bridges the gap between raw developer discussions (Jira/Linear) and canonical operational history.

## Core Pillars

### 1. Passive Ingestion & Signal Detection
The system monitors existing workflows (Jira tickets) without adding a documentation burden. It uses rule-based filters and LLM-based signal detection to identify when a choice has been made.

### 2. Human-in-the-Loop Confirmation
To maintain high integrity, AI-detected signals are presented as **candidates**. A human (Lead Designer or Producer) confirms or rejects the candidate, ensuring only operationally valid reasoning enters the canonical layer.

### 3. Deep Semantic Extraction
Once confirmed, the system performs a deep extraction pass to structure the rationale, trigger type (e.g., incident-driven vs. telemetry-driven), affected systems, and alternatives considered.

### 4. Temporal Reconstruction & Lineage
The system maintains an append-only log of all state transitions. This supports "time-travel" queries (e.g., "What did we believe about this system before the incident?"), preserving the lineage of how decisions evolve.

## Technical Architecture
- **Pipeline:** Sequential stages (Connector → Pre-Filter → Signal Detection → Candidate Proposal → Confirmation).
- **Storage:** Postgres with pgvector for semantic similarity and duplicate detection.
- **AI Layer:** Model-versioned prompts for consistent signal scoring and extraction.

## Status

### Implemented
- Sequential ingestion pipeline with 5 distinct stages.
- Signal detection logic with model versioning and prompt hashing.
- Lifecycle and Epistemic state machines for decision integrity.
- Semantic duplicate detection to prevent redundant records.

### Tested
- Integration tests for the full ingestion-to-canonization workflow.
- Unit tests for state machine transitions and pre-filtering logic.
- Mock connectors for simulating Jira/Linear data.

### Validated
- Successful execution of 5 realistic game studio scenarios (Exploit, Rollback, Economy, Visibility, Balance).
- Verification of "provenance gap" identification when no record is found.

### Roadmap
- Production-grade connectors for Jira REST API and Linear GraphQL API.
- Automated notification dispatch via Slack and in-tool comments.
- Historical bulk ingestion for seeding existing projects.
