# Session Summary — 2026-05-07

**Session end state:** Task 4 complete. Mock artifact ingestion with versioning implemented. Ready for Task 5.

---

## Completed Work

### Task 4: Mock Artifact Ingestion

Pre-task infrastructure created this session:
- `docker-compose.yml` — `pgvector/pgvector:pg16` service definition
- `scripts/db-setup.sh` / `scripts/db-reset-test.sh` — DB lifecycle scripts
- `tests/integration/setup.ts` — redirects `DATABASE_URL → DATABASE_URL_TEST` for integration runs
- All 3 migrations verified applied cleanly to both `provenance_dev` and `provenance_test`

Task 4 implementation:
- `src/lib/pipeline/ingest.ts` — `ingestMockArtifact()`, `analyzeChanges()`
- `src/app/api/artifacts/route.ts` — `POST /api/artifacts`
- `tests/integration/ingestion.test.ts` — 8 integration tests
- `src/lib/db/client.ts` — updated to use `@prisma/adapter-pg` (see Prisma v7 adapter note below)

---

## Implemented Behavior

**`ingestMockArtifact(input: MockTicketInput): Promise<IngestResult>`**

Idempotent, versioned ingestion:
1. Query latest existing artifact by `sourceType='mock_ticket'` + `sourceId`
2. If none: create version 1, return `{ isNewVersion: true, reassessmentNeeded: false }`
3. If exists: call `analyzeChanges(existingParsedContent, newParsedContent)`
4. If no meaningful change: return existing artifact, `{ isNewVersion: false, reassessmentNeeded: false }`
5. If meaningful change: create version N+1 with `previousArtifactId: existing.id`, return `{ isNewVersion: true, reassessmentNeeded: true, changeReasons }`

**`analyzeChanges()` — meaningful change triggers:**
- New comments by `commentId` not in previous, with `text.split(/\s+/).length >= 5`
- Status transition into resolved: `['done', 'closed', 'resolved', 'approved', 'fixed']` (only INTO resolved — done→closed is intentionally not tracked; both are terminal states)
- New items in `linkedIssues` matching `/^(#\d+|[0-9a-f]{7,40}|https?:\/\/)/i`
- New domain labels: `['balance', 'hotfix', 'live-ops', 'incident', 'rollback']`

**Trivial changes (no new version):**
- Assignee changes
- Description/title reformatting with no structural change
- Label renames that don't add domain labels

**`IngestResult` shape:**
```typescript
{ artifact: Artifact, isNewVersion: boolean, reassessmentNeeded: boolean, changeReasons: string[] }
```

**Invariants upheld:**
- `rawPayload: input as unknown as Prisma.InputJsonValue` — verbatim, untransformed
- `parsedContent` normalized separately from rawPayload
- No `prisma.artifact.update()` — append-only, always `prisma.artifact.create()`
- No state machine calls — artifacts have no lifecycle state
- No LLM calls — all change detection is deterministic

---

## Integration Test Coverage

| # | Test | Scenario |
|---|---|---|
| 1 | Ingest first version | v1 created, version=1, previousArtifactId=null, reassessmentNeeded=false |
| 2 | Re-ingest unchanged | Same input twice → count=1, isNewVersion=false |
| 3 | Meaningful update creates version | status→Done triggers v2, count=2 |
| 4 | previousArtifactId link | v2.previousArtifactId === v1.id |
| 5 | rawPayload immutability | Round-trip fetch matches original via JSON.stringify |
| 6 | Trivial update ignored | Assignee change → count=1, reassessmentNeeded=false |
| 7 | Meaningful update flagged | New substantive comment → reassessmentNeeded=true, changeReasons populated |
| 8 | sourceType/sourceId identity | 3-version chain with correct version numbers and FK chain |

`beforeEach` cleanup: `TRUNCATE TABLE "Artifact" CASCADE` via `$executeRaw`. TRUNCATE is required because `previousArtifactId` self-referential FK prevents `deleteMany()` without deleting in reverse order — which would require `prisma.artifact.delete()`, violating Invariant 1.1. Documented per Invariant 9.4.

---

## Deviations from Original Plan

| Area | Plan | Actual | Impact |
|---|---|---|---|
| `ingestMockArtifact` return type | Returns `Artifact` directly | Returns `IngestResult` (artifact + isNewVersion + reassessmentNeeded + changeReasons) | Required by Task 4 versioning scope; downstream tasks should consume `IngestResult.artifact` |
| Task 4 scope | Simple single-version ingest | Full versioning with `analyzeChanges()`, idempotency, and reassessment flag | Extended scope specified by user; no plan steps missed |
| API route | Calls `runPipeline(artifact.id)` after ingest | Returns `IngestResult` directly, no pipeline call | Pipeline (Tasks 5–6) not yet implemented; route will be updated when Task 6 lands |
| `@prisma/adapter-pg` | Not in original plan | Added as required dependency | See Prisma v7 adapter note below |

---

## Prisma v7 Adapter Note

**`db/client.ts` uses `@prisma/adapter-pg` (runtime dependency).**

The `schema.prisma` datasource block has no `url` field — Prisma v7 moved datasource URL to `prisma.config.ts`. However, `prisma.config.ts` only configures CLI operations (migrations, studio). It does not configure the runtime `PrismaClient`. Without the driver adapter, the client has no connection string at runtime and throws `PrismaClientConstructorValidationError`.

`PrismaPg` adapter is the runtime connection path for this Prisma v7 setup:
```typescript
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL })
return new PrismaClient({ adapter, log: [...] })
```

**Required packages:** `@prisma/adapter-pg` (dep), `pg` (dep), `@types/pg` (devDep). The `@types/pg` was incorrectly placed in `dependencies` by the subagent and corrected to `devDependencies` during code quality review.

---

## Reassessment Heuristic Note

The 5-word minimum for "substantive" comments is a heuristic, not a calibrated threshold. Risks:
- **Too permissive:** Short substantive comments ("Approved.", "LGTM.") may be missed
- **Too strict:** Long formatting noise may occasionally slip through

The word-count threshold is module-level (`c.text.split(/\s+/).length >= 5`) and can be adjusted without interface changes. The correct calibration point is after signal detection (Task 5) provides ground truth about which artifact versions actually contain decision signals — the threshold should be raised or lowered based on false positives/negatives in the signal detection pass.

The 5-word floor also does not account for comment edit distance — a single-word edit to an existing long comment creates a new `commentId` (in real connectors) and would appear as a new substantive comment. Mock ingestion avoids this by using stable `commentId` values.

---

## Current Ingestion Invariants

These are behavioral contracts that downstream tasks must not break:

1. **Artifact identity** is `(sourceType, sourceId)` — not the row ID. Same source = same identity across versions.
2. **First ingest** always produces `artifactVersion: 1`. Never start at 0.
3. **Re-ingest of unchanged input** is idempotent — returns existing artifact, count unchanged.
4. **New version** always sets `previousArtifactId` to the immediately prior version's ID (not the chain root).
5. **`rawPayload`** is the verbatim `MockTicketInput` object. No transformation, no normalization, no field selection.
6. **`reassessmentNeeded`** is a return-value signal only — not persisted to the DB. Signal detection (Task 5) decides whether to re-run on new artifact versions.
7. **The artifact table is append-only** — Task 5 and beyond must not call `prisma.artifact.update()` for any reason.

---

## Unresolved Risks

**Real connector payload divergence.** `rawPayload` stores the `MockTicketInput` JS object. When real Jira/Linear connectors are added (deferred from MVP), the raw payload shape will be the actual API response (nested JSON, different field names). `parsedContent` normalization isolates downstream code from this, but `rawPayload` comparison logic (e.g., in future diff tooling) will need to be connector-aware.

**Comment ID stability.** `analyzeChanges` detects new comments by `commentId`. Mock ingestion uses stable string IDs (`'comment-1'`, `'comment-2'`). Real connectors must produce stable, immutable comment IDs — if Jira/Linear assigns new IDs on comment edits, edited comments would appear as new comments and trigger unnecessary reassessment.

**5-word comment threshold.** See reassessment heuristic note above. Threshold is not calibrated against real signal detection outcomes.

**API route scope.** `POST /api/artifacts` currently returns `IngestResult` directly with no pipeline call. When Task 6 (Candidate Creation) lands, the route must be updated to call `runPipeline(result.artifact.id)` for new versions. The update must only trigger for `result.isNewVersion && result.reassessmentNeeded`.

---

## Task 5 Prerequisites

Task 5 (Pre-Filter and Signal Detection) requires:

1. `ANTHROPIC_API_KEY` set in `.env` — signal classifier uses Claude
2. Prisma client functional (confirmed in Task 4 integration tests)
3. `provenance_test` database has `SignalAssessment` table (confirmed — migration 1 creates it)

**Task 5 subagent must read:**
- `docs/terminology.md`
- `docs/architecture/invariants.md`
- `docs/architecture/ingestion-pipeline.md` — Stage 2 (Pre-Filter) and Stage 3 (Signal Detection)
- `docs/architecture/signal-detection.md`
- Task 5 amendment in `docs/superpowers/plans/2026-05-07-mvp-provenance-system.md` (bottom section)

**Task 5 creates:**
- `src/lib/pipeline/prefilter.ts` — `passesPreFilter(content: ParsedTicketContent): boolean`
- `src/lib/ai/signal-classifier.ts` — Claude prompt + `classifySignals()` + `getPromptHash()`
- `src/lib/pipeline/signal-detect.ts` — `detectSignals(artifactId: string): Promise<SignalDetectResult>`
- `tests/unit/prefilter.test.ts` — pure unit tests, no DB

**Task 5 amendment (from architecture review):**
- `signal-detect.ts` must include a comment noting that `(SignalAssessment.signalScore, ConfirmationAction.action)` pairs are the calibration dataset for threshold tuning. The `SignalAssessment` FK chain is: `SignalAssessment.artifactId → Artifact.id`, then `Artifact.id → DecisionEvent.primaryArtifactId`, then `DecisionEvent.id → ConfirmationAction.decisionEventId`. The comment should point to this join path.
- Do not call `detectSignals` from the artifact route yet — that happens when Task 6 wires the full pipeline.

**Key constraint reminders for Task 5 subagent:**
- `SignalAssessment` rows are append-only (Invariant 1.3) — no updates after creation
- Signal detection does not create `DecisionEvent` records — that is Task 6
- LLM response schema must be validated; handle malformed JSON gracefully
- `promptHash` is the SHA-256 of the user prompt, truncated to 16 chars — enables detection of stale assessments when the prompt changes
- `MODEL_VERSION` must be a string constant, not an env var — it is part of the audit record

---

## Migration Status

| Migration | Status |
|---|---|
| `20260507000000_init` | Applied to both databases |
| `20260507000001_add_embedding_column` | Applied to both databases |
| `20260507000002_add_event_at_source` | Applied to both databases |

Test command reference:
- `pnpm test` → unit tests (21 passing)
- `pnpm test:int` → integration tests (8 passing)
- `pnpm db:reset:test` → drop/recreate/migrate provenance_test
