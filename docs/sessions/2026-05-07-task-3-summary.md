# Session Summary — 2026-05-07

**Session end state:** Task 3 complete. Foundation layer finished. Ready for Task 4.

---

## Completed Work

### Tasks
- **Task 1** (Project Scaffold) — Next.js 16, TypeScript, Tailwind v4, shadcn/ui, Vitest configured
- **Task 2** (Database Schema) — Prisma schema with all 4 enums and 7 tables; 3 migrations created (not yet applied)
- **Task 3** (Core Types and State Machine) — `types.ts`, `state-machine.ts`, unit tests passing

### Architecture Review
An external architecture review was incorporated before Task 4. All review decisions are finalized. Key outputs:
- `docs/superpowers/specs/2026-05-07-architecture-review-response.md` — verdict per critique
- `docs/product/adoption-playbook.md` — new doc: 30/60/90 day arc, queue health thresholds, empty-state UX philosophy
- Plan amendments section appended to `docs/superpowers/plans/2026-05-07-mvp-provenance-system.md`
- 12 existing architecture and product docs updated

---

## Architectural Decisions Finalized

**Prisma v7 (not v5 as plan assumed).** The `url` field was removed from the `datasource db {}` block in `schema.prisma` and lives in `prisma.config.ts`. This is correct Prisma v7 behavior. Downstream tasks must not re-add `url` to the schema block.

**Dynamic Prisma import in state-machine.ts.** `await import('./db/client')` inside async transition functions, not a top-level import. Keeps pure predicate functions DB-free for unit tests. Integration tests call the async functions with a live client — no issue.

**Static lineage confidence.** Decay is deferred to v2. MVP values: 1.0 (human-confirmed), 0.7 (AI-inferred), 0.4 (speculative floor). No scheduler.

**Possible-duplicate detection via JSONB.** Flagged as `extractionMetadata.possibleDuplicateOf` on the candidate — no new schema column. Similarity threshold: 0.85. Canonization requires explicit dismissal flag if set.

**Extraction span hierarchy.** `comment_id + quote` is the stable primary reference. `start`/`end` offsets are optional metadata. "Show source quote" renders the `quote` field — no offset reconstruction.

**Confidence UX.** Multi-dimensional model preserved internally. UI collapses to primary label: `HIGH → "Well-documented"`, `MEDIUM → "Partially documented"`, `LOW → "Weakly documented"`, `UNKNOWN → "Reasoning lost"`. Expandable detail shows dimensional breakdown.

**Queue health as first-class concern.** Thresholds: throughput ≥3 actions/week (alert: 0 for 10+ days), median age <5 days (alert: >14), ignored ratio <30% (alert: >60%). Queue health indicator visible in nav on every page.

**eventAtSource column.** Added to `DecisionEvent` schema (migration `20260507000002`). Populated during deep extraction. Surfaced in temporal reconstruction results alongside `eventAtConfidence`.

---

## Implementation Deviations from Original Plan

| Area | Plan | Actual | Impact |
|---|---|---|---|
| Prisma version | v5 | v7 | `prisma.config.ts` manages datasource URL; schema `datasource db {}` omits `url` field |
| shadcn init | Interactive (Slate, CSS vars) | `--defaults` flag | Functionally equivalent; color can be adjusted in `components.json` |
| lucide-react | v0.x assumed | v1.14.0 installed | Legitimate version; package moved to v1.x |
| Prisma import in state-machine | Top-level `import { prisma }` | `await import('./db/client')` inside async fns | Better: pure functions remain DB-free for unit tests |
| `ConfirmationAction` type name | `ConfirmationAction` | `ConfirmationActionType` | Avoids collision with Prisma model name `ConfirmationAction` |
| Test count | "21 tests" | 21 tests, 22 assertions | One test block has two assertions; minor counting difference |
| Task 3 types | As originally specified | Includes review amendments: `eventAtSource`, `classifierConfidence`, `PossibleDuplicate`, `bulk_dismissed`/`duplicate_dismissed` in `ConfirmationActionType` | Forward-compatible; downstream tasks should not re-add these |

---

## Review Feedback Incorporated

All 9 critiques from the architecture review were accepted or partially accepted. The most operationally significant changes:

1. **Adoption dynamics** — empty-state UX philosophy, 30/60/90 day arc, seed data requirements revised
2. **Queue decay** — named failure mode with metrics and thresholds; bulk dismissal with required reason; queue health in nav
3. **Threshold calibration** — calibration playbook added to signal-detection.md; `/api/admin/signal-stats` endpoint added to Task 13
4. **Entity resolution** — possible-duplicate surfacing at candidate creation; `responds_to` as the manual deduplication path
5. **Timestamp uncertainty** — `eventAtSource` column; temporal reconstruction must surface confidence and source per result; low-confidence events included with labels (not dropped)
6. **NL query guardrails** — `detectTemporalLanguage()` runs before intent classifier; temporal reconstruction included unconditionally if temporal language detected; `classifierConfidence < 0.70` triggers ambiguity disclosure
7. **Confidence UX** — collapsed primary label with expandable detail; context-specific primary dimension
8. **Extraction span practicality** — `quote` is primary; offsets optional in `ExtractionSpan` type
9. **Lineage decay** — removed from MVP entirely; static confidence values

---

## Unresolved Risks

**PostgreSQL not installed.** All 3 migrations have been created but not applied. Integration tests (from Task 4 onward) require a running PostgreSQL 16 instance with the pgvector extension. This is a manual prerequisite — see Task 4 prerequisites below.

**Task 12 SQL column names.** The plan's original temporal reconstruction SQL uses snake_case column names (`entity_id`, `new_value`, `created_at`) but actual Prisma-generated PostgreSQL columns are camelCase (`entityId`, `newValue`, `createdAt`). Correction is documented in the Task 12 plan amendment — implementer must use quoted camelCase in all `$queryRaw` calls against `StateTransition`.

**Signal detection consistency.** Claude may return inconsistent JSON from signal detection prompts. Schema validation and error handling for malformed LLM responses must be implemented in Task 5. This is documented in the plan's "Highest-Risk Areas" section.

**Embedding cold start.** Possible-duplicate detection (Task 6 amendment) requires embeddings to exist for pgvector similarity search. On day 0 with no embeddings, the check is a no-op — correct behavior, but the absence of any duplicates detected in early stages is expected, not a bug.

---

## Test Coverage

| Layer | Tests | Status |
|---|---|---|
| Unit — state machine predicates | 21 (22 assertions) | ✅ Passing |
| Unit — pre-filter rules | 0 | Not yet (Task 5) |
| Unit — temporal reconstruction SQL builder | 0 | Not yet (Task 12) |
| Integration — ingestion pipeline | 0 | Not yet (Task 4) |
| Integration — confirmation flow | 0 | Not yet (Task 8) |
| Integration — retrieval modes | 0 | Not yet (Tasks 10–13) |
| E2E | None planned | Explicitly not in MVP scope |

Test command reference:
- `pnpm test` → `vitest run tests/unit`
- `pnpm test:int` → `vitest run tests/integration`

---

## Migration Status

| Migration | Purpose | Status |
|---|---|---|
| `20260507000000_init` | Full schema — all 7 tables, 4 enums, indexes | Created, not applied |
| `20260507000001_add_embedding_column` | `vector(1536)` column + ivfflat index on `DecisionEvent` | Created, not applied |
| `20260507000002_add_event_at_source` | `eventAtSource TEXT` on `DecisionEvent` | Created, not applied |

To apply all migrations to a fresh database:
```bash
psql postgresql://postgres:postgres@localhost:5432/postgres -c "CREATE DATABASE provenance_dev;"
psql postgresql://postgres:postgres@localhost:5432/postgres -c "CREATE DATABASE provenance_test;"
psql postgresql://postgres:postgres@localhost:5432/provenance_dev -c "CREATE EXTENSION IF NOT EXISTS vector;"
psql postgresql://postgres:postgres@localhost:5432/provenance_test -c "CREATE EXTENSION IF NOT EXISTS vector;"
npx prisma migrate deploy
```

---

## Current Implementation Boundary

**Implemented:**
```
src/
  lib/
    db/client.ts          ← Prisma singleton
    types.ts              ← all shared TypeScript types
    state-machine.ts      ← transition enforcement layer
prisma/
  schema.prisma           ← full schema with all 3 migrations
tests/
  unit/
    state-machine.test.ts ← 21 unit tests (passing)
```

**Not yet implemented (everything else):**
- `src/lib/pipeline/` — ingestion, pre-filter, signal detection, candidates, extraction
- `src/lib/retrieval/` — all 4 query modes + orchestrator
- `src/lib/ai/` — signal classifier, extractor, embeddings, intent classifier
- `src/app/api/` — all API routes
- `src/app/(app)/` — all UI pages
- `src/components/` — all UI components
- `prisma/seed.ts` — demo seed data

---

## Task 4 Prerequisites

Task 4 (Mock Artifact Ingestion) is the first task that requires a real database connection.

**Before dispatching the Task 4 subagent, ensure:**
1. PostgreSQL 16 is running locally with pgvector extension available
2. `provenance_dev` and `provenance_test` databases created
3. `CREATE EXTENSION IF NOT EXISTS vector;` run in both databases
4. `npx prisma migrate deploy` applied successfully
5. `.env` file has valid `DATABASE_URL` and `DATABASE_URL_TEST`
6. `ANTHROPIC_API_KEY` and `OPENAI_API_KEY` in `.env` (Task 5 needs them, but Task 4 itself doesn't)

**Task 4 creates:**
- `src/lib/pipeline/ingest.ts` — `ingestMockArtifact()` function
- `src/app/api/artifacts/route.ts` — POST endpoint
- `tests/integration/ingestion.test.ts` — integration test (requires DB)

**Task 4 subagent must read:**
- `docs/terminology.md`
- `docs/architecture/ingestion-pipeline.md` — Stage 1 (Connector) is what Task 4 implements
- `docs/architecture/event-model.md` — for `parsedContent` structure
- `docs/product/non-goals.md`
- Plan amendments section (bottom of `docs/superpowers/plans/2026-05-07-mvp-provenance-system.md`)

**Key constraint reminder for all future subagents:**
- No direct writes to `lifecycleState` or `epistemicState` — use `transitionLifecycle` / `transitionEpistemic` from `src/lib/state-machine.ts`
- All enum values are frozen vocabulary from `docs/terminology.md`
- `ExtractionSpan.start`/`end` are optional; `quote` is the primary span reference
- `ExtractionResult` includes `eventAtSource: string | null`
