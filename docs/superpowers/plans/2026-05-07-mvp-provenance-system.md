# MVP Provenance System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a working end-to-end decision provenance system for game studios — from artifact ingestion through signal detection, human canonization, and temporal retrieval — demonstrating the core architectural thesis.

**Architecture:** Single Next.js 15 app (App Router) with a Postgres + pgvector backend via Prisma. No microservices. The pipeline runs server-side in API routes. UI is React with shadcn/ui. LLM calls use the Anthropic SDK (Claude) for signal detection and extraction, and OpenAI SDK for embeddings.

**Tech Stack:** Next.js 15, TypeScript, Prisma 5, PostgreSQL 16 + pgvector, Anthropic SDK (claude-sonnet-4-5), OpenAI SDK (text-embedding-3-small), shadcn/ui, Tailwind CSS, Vitest

---

## Scope: One Plan, Six Phases

This is one plan producing one working demo. Each phase produces testable software independently.

| Phase | What it builds | Testable without later phases |
|---|---|---|
| 1 | Project scaffold + DB schema | Schema migrations run cleanly |
| 2 | Ingestion + signal detection | Artifacts ingested, candidates created |
| 3 | Confirmation + deep extraction | Full pipeline: artifact → canonical draft |
| 4 | Canonization + state machine | State transitions enforced, lineage linked |
| 5 | Retrieval engine | All 4 query modes work via API |
| 6 | UI + demo data | Working demo, visually polished |

---

## Hardcoded vs. Configurable in MVP

**Hardcoded (env vars or constants, no UI):**
- Signal thresholds: `SURFACE_THRESHOLD=0.70`, `STORE_THRESHOLD=0.50`
- Domain labels: `['balance', 'hotfix', 'live-ops', 'incident', 'rollback', 'P0', 'P1']`
- LLM model: `claude-sonnet-4-5`
- Embedding model: `text-embedding-3-small` (1536 dims)
- Embedding dimensions: 1536

**Not built in MVP:**
- Real Jira/Linear API connectors (use mock ingestion endpoint)
- In-Jira/Linear notification bot (confirmation happens in-app)
- Slack integration
- Multi-tenant support
- Contradiction detection
- Historical bulk import
- Lineage confidence decay scheduler

---

## What NOT to Build

Do not build these. If tempted, stop and re-read this list:

- Jira/Linear OAuth or real API polling
- Outbound notifications (Slack, email, Jira comments)
- Multi-event extraction from a single artifact
- Contradiction detection
- `rollback` / `refinement` / `contradiction` lineage edge types
- Granular operational timestamps (discussed_at, approved_at, deployed_at)
- Multi-tenant schema
- Admin config UI
- Historical bulk import

---

## Highest-Risk Areas

1. **Temporal reconstruction SQL** — the `state_transitions` join logic is subtle. Test extensively with migration scenarios.
2. **LLM signal detection consistency** — Claude may return inconsistent JSON. Always validate schema and handle malformed responses.
3. **pgvector setup** — the extension must be enabled before Prisma migrations run. If it fails silently, semantic search is broken with no error.
4. **State machine bypass** — Prisma doesn't enforce enum transitions. The `transitionState()` service must be the only way lifecycle/epistemic states change.
5. **Prisma `Unsupported("vector(1536)")` field** — Prisma can't query this natively; all vector operations use `$queryRaw`.

---

## Testing Strategy

**Unit tests (Vitest, no database):**
- Pre-filter rules: given artifact metadata, returns correct pass/fail
- State machine: all valid and invalid transitions
- Temporal reconstruction query builder: given inputs, produces correct SQL structure

**Integration tests (Vitest + real test Postgres database):**
- Full ingestion → candidate creation pipeline
- Confirmation → deep extraction → draft state
- Canonization flow with lineage linking
- All four retrieval modes against seeded data
- Temporal reconstruction with deliberate supersession scenarios

**No E2E tests in MVP.** Playwright/Cypress adds setup overhead that isn't worth it for a single-developer portfolio project. Manual demo verification covers the UI.

**Test database:** A separate `DATABASE_URL_TEST` env var pointing to a local test database. Tests run `prisma migrate deploy` against it in `beforeAll`. Each test suite cleans its own data.

---

## Local Development Workflow

```
# Prerequisites:
# - PostgreSQL 16 with pgvector extension available
# - Node.js 20+
# - pnpm

# 1. Clone and install
pnpm install

# 2. Copy env
cp .env.example .env
# Fill in: DATABASE_URL, ANTHROPIC_API_KEY, OPENAI_API_KEY

# 3. Enable pgvector (run once in psql)
psql $DATABASE_URL -c "CREATE EXTENSION IF NOT EXISTS vector;"

# 4. Run migrations
pnpm prisma migrate dev

# 5. Seed demo data
pnpm prisma db seed

# 6. Start dev server
pnpm dev

# 7. Run tests
pnpm test           # unit tests
pnpm test:int       # integration tests (requires test DB)
```

---

## File Map

```
game-dev-context-harness/
├── prisma/
│   ├── schema.prisma
│   └── seed.ts
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx                          # redirects to /timeline
│   │   ├── api/
│   │   │   ├── artifacts/route.ts            # POST: mock artifact ingestion
│   │   │   ├── decisions/
│   │   │   │   ├── route.ts                  # GET: list decisions (queue, timeline)
│   │   │   │   └── [id]/
│   │   │   │       ├── route.ts              # GET: single decision
│   │   │   │       ├── confirm/route.ts      # POST: confirm/reject/needs_edit
│   │   │   │       ├── canonize/route.ts     # POST: canonize a reviewed decision
│   │   │   │       └── lineage/route.ts      # GET/POST: lineage edges
│   │   │   └── query/route.ts                # POST: NL provenance query
│   │   └── (app)/
│   │       ├── layout.tsx                    # nav shell
│   │       ├── timeline/page.tsx             # canonical decision timeline
│   │       ├── queue/page.tsx                # confirmation queue
│   │       ├── decisions/[id]/page.tsx       # decision detail + evidence chain
│   │       └── query/page.tsx                # NL query interface
│   ├── lib/
│   │   ├── db/
│   │   │   ├── client.ts                     # Prisma singleton
│   │   │   └── queries/
│   │   │       ├── decisions.ts              # typed query helpers
│   │   │       ├── artifacts.ts
│   │   │       ├── lineage.ts
│   │   │       └── temporal.ts               # temporal reconstruction SQL
│   │   ├── pipeline/
│   │   │   ├── ingest.ts                     # normalize raw input → Artifact
│   │   │   ├── prefilter.ts                  # rule-based signal pre-filter
│   │   │   ├── signal-detect.ts              # LLM signal classification
│   │   │   ├── candidates.ts                 # create DecisionEvent candidate
│   │   │   └── deep-extract.ts               # LLM structured extraction
│   │   ├── retrieval/
│   │   │   ├── lookup.ts                     # structured filter queries
│   │   │   ├── semantic.ts                   # pgvector similarity search
│   │   │   ├── lineage-query.ts              # recursive CTE traversal
│   │   │   ├── temporal-reconstruction.ts    # temporal state reconstruction
│   │   │   └── orchestrator.ts               # compose modes, generate response
│   │   ├── ai/
│   │   │   ├── signal-classifier.ts          # Claude signal detection prompt
│   │   │   ├── extractor.ts                  # Claude deep extraction prompt
│   │   │   ├── embeddings.ts                 # OpenAI embedding calls
│   │   │   └── intent-classifier.ts          # classify NL query intent
│   │   ├── state-machine.ts                  # lifecycle + epistemic transitions
│   │   └── types.ts                          # shared TypeScript types
│   └── components/
│       ├── decisions/
│       │   ├── DecisionCard.tsx
│       │   ├── DecisionDetail.tsx
│       │   └── EvidenceChain.tsx
│       ├── timeline/
│       │   └── DecisionTimeline.tsx
│       ├── queue/
│       │   └── ConfirmationQueue.tsx
│       └── query/
│           └── QueryInterface.tsx
├── tests/
│   ├── unit/
│   │   ├── prefilter.test.ts
│   │   ├── state-machine.test.ts
│   │   └── temporal-reconstruction.test.ts
│   └── integration/
│       ├── ingestion.test.ts
│       ├── confirmation.test.ts
│       └── retrieval.test.ts
├── .env.example
├── package.json
├── tsconfig.json
├── next.config.ts
└── vitest.config.ts
```

---

## API Surface

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/artifacts` | Ingest a mock ticket artifact |
| GET | `/api/decisions?state=RAW&state=DRAFT` | List decisions by state |
| GET | `/api/decisions/:id` | Get decision detail |
| POST | `/api/decisions/:id/confirm` | Confirm/reject/needs_edit |
| POST | `/api/decisions/:id/canonize` | Canonize a reviewed decision |
| GET | `/api/decisions/:id/lineage` | Get lineage edges for a decision |
| POST | `/api/decisions/:id/lineage` | Propose a lineage link |
| POST | `/api/query` | Natural language provenance query |

---

## Phase 1: Foundation

### Task 1: Project Scaffold

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `next.config.ts`
- Create: `vitest.config.ts`
- Create: `.env.example`
- Create: `src/app/layout.tsx`
- Create: `src/app/page.tsx`

- [ ] **Step 1: Initialize Next.js project**

```bash
npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --no-git
```

Expected: project scaffolded with `src/app/layout.tsx`, `src/app/page.tsx`, `tailwind.config.ts`.

- [ ] **Step 2: Install dependencies**

```bash
pnpm add @prisma/client @anthropic-ai/sdk openai
pnpm add -D prisma vitest @vitejs/plugin-react vite-tsconfig-paths
pnpm add lucide-react clsx tailwind-merge
npx shadcn@latest init
```

When shadcn prompts: style = Default, base color = Slate, CSS variables = yes.

```bash
npx shadcn@latest add button badge card separator textarea label input
```

- [ ] **Step 3: Configure Vitest**

Write `vitest.config.ts`:
```typescript
import { defineConfig } from 'vitest/config'
import tsconfigPaths from 'vite-tsconfig-paths'

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: 'node',
    globals: true,
  },
})
```

Write `package.json` test scripts (merge with existing):
```json
{
  "scripts": {
    "test": "vitest run tests/unit",
    "test:watch": "vitest tests/unit",
    "test:int": "vitest run tests/integration"
  }
}
```

- [ ] **Step 4: Create `.env.example`**

```bash
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/provenance_dev"
DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/provenance_test"
ANTHROPIC_API_KEY="sk-ant-..."
OPENAI_API_KEY="sk-..."
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

- [ ] **Step 5: Redirect root to timeline**

Write `src/app/page.tsx`:
```typescript
import { redirect } from 'next/navigation'

export default function Home() {
  redirect('/timeline')
}
```

- [ ] **Step 6: Commit**

```bash
git init
git add .
git commit -m "feat: initialize Next.js project with dependencies"
```

---

### Task 2: Database Schema

**Files:**
- Create: `prisma/schema.prisma`
- Create: `prisma/migrations/` (auto-generated)

- [ ] **Step 1: Initialize Prisma**

```bash
npx prisma init --datasource-provider postgresql
```

- [ ] **Step 2: Write schema**

Write `prisma/schema.prisma`:
```prisma
generator client {
  provider        = "prisma-client-js"
  previewFeatures = ["postgresqlExtensions"]
}

datasource db {
  provider   = "postgresql"
  url        = env("DATABASE_URL")
  extensions = [vector]
}

enum LifecycleState {
  RAW
  DRAFT
  REVIEWED
  CANONICAL
  ARCHIVED
  REJECTED
}

enum EpistemicState {
  ACTIVE
  CONTESTED
  SUPERSEDED
  RETRACTED
}

enum TriggerType {
  INCIDENT_DRIVEN
  TELEMETRY_DRIVEN
  DESIGN_AUTHORED
  COMMUNITY_DRIVEN
  EXTERNAL_DRIVEN
  PLANNED
  UNKNOWN
}

enum RationaleConfidence {
  HIGH
  MEDIUM
  LOW
  UNKNOWN
}

model Artifact {
  id                 String    @id @default(cuid())
  sourceType         String
  sourceId           String
  sourceUrl          String?
  artifactVersion    Int       @default(1)
  previousArtifactId String?
  previousArtifact   Artifact? @relation("ArtifactVersions", fields: [previousArtifactId], references: [id])
  nextVersions       Artifact[] @relation("ArtifactVersions")
  rawPayload         Json
  parsedContent      Json
  artifactType       String    @default("ticket")
  connectorVersion   String    @default("1.0.0")
  sourceCreatedAt    DateTime?
  sourceModifiedAt   DateTime?
  ingestedAt         DateTime  @default(now())

  signalAssessments SignalAssessment[]
  primaryDecisions  DecisionEvent[]   @relation("PrimaryArtifact")
  sources           DecisionSource[]
}

model SignalAssessment {
  id                String   @id @default(cuid())
  artifactId        String
  artifact          Artifact @relation(fields: [artifactId], references: [id])
  signalScore       Float
  detectedSignals   Json
  signalExplanation String?
  modelVersion      String
  promptHash        String
  assessedAt        DateTime @default(now())
}

model DecisionEvent {
  id                     String               @id @default(cuid())
  lifecycleState         LifecycleState       @default(RAW)
  epistemicState         EpistemicState?
  eventAt                DateTime?
  eventAtConfidence      String?
  firstEvidenceAt        DateTime?
  primaryArtifactId      String?
  primaryArtifact        Artifact?            @relation("PrimaryArtifact", fields: [primaryArtifactId], references: [id])
  confidenceScore        Float?
  proposedSummary        String?
  triggerHint            String?
  triggerType            TriggerType?
  rationale              String?
  rationaleConfidence    RationaleConfidence?
  affectedSystems        Json?
  alternativesConsidered Json?
  extractionMetadata     Json?
  extractionModelVersion String?
  manuallyProposed       Boolean              @default(false)
  confirmedBy            String?
  confirmedAt            DateTime?
  canonizedBy            String?
  canonizedAt            DateTime?
  supersededById         String?
  supersededBy           DecisionEvent?       @relation("Supersession", fields: [supersededById], references: [id])
  supersedes             DecisionEvent[]      @relation("Supersession")
  supersededAt           DateTime?
  embeddingUpdatedAt     DateTime?
  createdAt              DateTime             @default(now())

  sources          DecisionSource[]
  outgoingEdges    LineageEdge[]        @relation("SourceEvent")
  incomingEdges    LineageEdge[]        @relation("TargetEvent")
  confirmations    ConfirmationAction[]
  stateTransitions StateTransition[]
}

model DecisionSource {
  decisionEventId  String
  artifactId       String
  decisionEvent    DecisionEvent @relation(fields: [decisionEventId], references: [id])
  artifact         Artifact      @relation(fields: [artifactId], references: [id])
  contributionType String        @default("primary")
  confidence       Float         @default(1.0)

  @@id([decisionEventId, artifactId])
}

model LineageEdge {
  id            String        @id @default(cuid())
  sourceEventId String
  targetEventId String
  sourceEvent   DecisionEvent @relation("SourceEvent", fields: [sourceEventId], references: [id])
  targetEvent   DecisionEvent @relation("TargetEvent", fields: [targetEventId], references: [id])
  edgeType      String
  confidence    Float         @default(1.0)
  confirmedBy   String?
  createdAt     DateTime      @default(now())
}

model ConfirmationAction {
  id              String         @id @default(cuid())
  artifactId      String?
  decisionEventId String?
  decisionEvent   DecisionEvent? @relation(fields: [decisionEventId], references: [id])
  action          String
  actor           String
  notes           String?
  createdAt       DateTime       @default(now())
}

model StateTransition {
  id              String         @id @default(cuid())
  entityId        String
  entityType      String
  decisionEventId String?
  decisionEvent   DecisionEvent? @relation(fields: [decisionEventId], references: [id])
  field           String
  previousValue   String?
  newValue        String
  actor           String?
  reason          String?
  createdAt       DateTime       @default(now())

  @@index([entityId, field, createdAt])
}
```

- [ ] **Step 3: Enable pgvector and run migration**

```bash
psql $DATABASE_URL -c "CREATE EXTENSION IF NOT EXISTS vector;"
npx prisma migrate dev --name init
```

Expected: migration file created in `prisma/migrations/`, tables created.

- [ ] **Step 4: Add vector column via raw SQL migration**

The `vector` column cannot be expressed in Prisma schema directly for pgvector. Create a manual migration:

```bash
npx prisma migrate dev --name add_embedding_column --create-only
```

Edit the generated SQL file and add:
```sql
ALTER TABLE "DecisionEvent" ADD COLUMN "embedding" vector(1536);
CREATE INDEX ON "DecisionEvent" USING ivfflat (embedding vector_cosine_ops) WITH (lists = 10);
```

```bash
npx prisma migrate dev
```

- [ ] **Step 5: Create Prisma client singleton**

Write `src/lib/db/client.ts`:
```typescript
import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma
```

- [ ] **Step 6: Commit**

```bash
git add prisma/ src/lib/db/
git commit -m "feat: add database schema and Prisma setup"
```

---

### Task 3: Core Types and State Machine

**Files:**
- Create: `src/lib/types.ts`
- Create: `src/lib/state-machine.ts`
- Create: `tests/unit/state-machine.test.ts`

- [ ] **Step 1: Write shared types**

Write `src/lib/types.ts`:
```typescript
export type LifecycleState = 'RAW' | 'DRAFT' | 'REVIEWED' | 'CANONICAL' | 'ARCHIVED' | 'REJECTED'
export type EpistemicState = 'ACTIVE' | 'CONTESTED' | 'SUPERSEDED' | 'RETRACTED'
export type TriggerType = 'INCIDENT_DRIVEN' | 'TELEMETRY_DRIVEN' | 'DESIGN_AUTHORED' | 'COMMUNITY_DRIVEN' | 'EXTERNAL_DRIVEN' | 'PLANNED' | 'UNKNOWN'
export type RationaleConfidence = 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN'
export type ConfirmationAction = 'confirm' | 'reject' | 'needs_edit'
export type EdgeType = 'precedes' | 'supersedes' | 'responds_to'

export interface ParsedComment {
  commentId: string
  author: string
  timestamp: string
  text: string
}

export interface ParsedTicketContent {
  title: string
  description: string
  status: string
  labels: string[]
  assignees: string[]
  reporter: string
  comments: ParsedComment[]
  linkedIssues: string[]
  createdAt: string
  updatedAt: string
  resolvedAt?: string
}

export interface SignalDetectionResult {
  signalScore: number
  detectedSignals: string[]
  signalExplanation: string
  proposedSummary: string
  triggerHint: string
}

export interface ExtractionResult {
  rationale: string | null
  rationaleConfidence: RationaleConfidence
  triggerType: TriggerType
  affectedSystems: string[]
  alternativesConsidered: Array<{ description: string; rejectedBecause: string }>
  eventAtConfidence: 'high' | 'medium' | 'low'
  extractionMetadata: {
    rationaleSpans: ExtractionSpan[]
    triggerTypeSpans: ExtractionSpan[]
    alternativesSpans: ExtractionSpan[]
  }
}

export interface ExtractionSpan {
  commentId: string | null
  start: number
  end: number
  quote: string | null
}

export interface QueryIntent {
  intentType: 'direct_lookup' | 'historical_reconstruction' | 'similarity' | 'history_trace' | 'investigation'
  extractedEntities: string[]
  dateReference: string | null
  systemReference: string[]
}
```

- [ ] **Step 2: Write failing state machine tests**

Write `tests/unit/state-machine.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import { canTransitionLifecycle, canTransitionEpistemic } from '@/lib/state-machine'

describe('lifecycle state machine', () => {
  it('allows RAW → DRAFT', () => {
    expect(canTransitionLifecycle('RAW', 'DRAFT')).toBe(true)
  })
  it('allows RAW → REJECTED', () => {
    expect(canTransitionLifecycle('RAW', 'REJECTED')).toBe(true)
  })
  it('allows DRAFT → REVIEWED', () => {
    expect(canTransitionLifecycle('DRAFT', 'REVIEWED')).toBe(true)
  })
  it('allows DRAFT → REJECTED', () => {
    expect(canTransitionLifecycle('DRAFT', 'REJECTED')).toBe(true)
  })
  it('allows REVIEWED → CANONICAL', () => {
    expect(canTransitionLifecycle('REVIEWED', 'CANONICAL')).toBe(true)
  })
  it('allows CANONICAL → ARCHIVED', () => {
    expect(canTransitionLifecycle('CANONICAL', 'ARCHIVED')).toBe(true)
  })
  it('disallows REJECTED → DRAFT (terminal)', () => {
    expect(canTransitionLifecycle('REJECTED', 'DRAFT')).toBe(false)
  })
  it('disallows CANONICAL → DRAFT (no demotion)', () => {
    expect(canTransitionLifecycle('CANONICAL', 'DRAFT')).toBe(false)
  })
  it('disallows RAW → CANONICAL (skipping steps)', () => {
    expect(canTransitionLifecycle('RAW', 'CANONICAL')).toBe(false)
  })
})

describe('epistemic state machine', () => {
  it('allows ACTIVE → CONTESTED', () => {
    expect(canTransitionEpistemic('ACTIVE', 'CONTESTED')).toBe(true)
  })
  it('allows ACTIVE → SUPERSEDED', () => {
    expect(canTransitionEpistemic('ACTIVE', 'SUPERSEDED')).toBe(true)
  })
  it('allows ACTIVE → RETRACTED', () => {
    expect(canTransitionEpistemic('ACTIVE', 'RETRACTED')).toBe(true)
  })
  it('allows CONTESTED → ACTIVE', () => {
    expect(canTransitionEpistemic('CONTESTED', 'ACTIVE')).toBe(true)
  })
  it('allows CONTESTED → SUPERSEDED', () => {
    expect(canTransitionEpistemic('CONTESTED', 'SUPERSEDED')).toBe(true)
  })
  it('disallows SUPERSEDED → ACTIVE (terminal)', () => {
    expect(canTransitionEpistemic('SUPERSEDED', 'ACTIVE')).toBe(false)
  })
  it('disallows RETRACTED → ACTIVE (terminal)', () => {
    expect(canTransitionEpistemic('RETRACTED', 'ACTIVE')).toBe(false)
  })
})
```

- [ ] **Step 3: Run test to verify it fails**

```bash
pnpm test
```
Expected: FAIL — `canTransitionLifecycle` not found.

- [ ] **Step 4: Implement state machine**

Write `src/lib/state-machine.ts`:
```typescript
import { LifecycleState, EpistemicState } from './types'
import { prisma } from './db/client'

const LIFECYCLE_TRANSITIONS: Record<LifecycleState, LifecycleState[]> = {
  RAW: ['DRAFT', 'REJECTED'],
  DRAFT: ['REVIEWED', 'REJECTED'],
  REVIEWED: ['CANONICAL'],
  CANONICAL: ['ARCHIVED'],
  ARCHIVED: [],
  REJECTED: [],
}

const EPISTEMIC_TRANSITIONS: Record<EpistemicState, EpistemicState[]> = {
  ACTIVE: ['CONTESTED', 'SUPERSEDED', 'RETRACTED'],
  CONTESTED: ['ACTIVE', 'SUPERSEDED'],
  SUPERSEDED: [],
  RETRACTED: [],
}

export function canTransitionLifecycle(from: LifecycleState, to: LifecycleState): boolean {
  return LIFECYCLE_TRANSITIONS[from]?.includes(to) ?? false
}

export function canTransitionEpistemic(from: EpistemicState, to: EpistemicState): boolean {
  return EPISTEMIC_TRANSITIONS[from]?.includes(to) ?? false
}

export async function transitionLifecycle(
  decisionEventId: string,
  to: LifecycleState,
  actor: string,
  reason?: string
): Promise<void> {
  const event = await prisma.decisionEvent.findUniqueOrThrow({
    where: { id: decisionEventId },
    select: { lifecycleState: true },
  })

  if (!canTransitionLifecycle(event.lifecycleState as LifecycleState, to)) {
    throw new Error(
      `Invalid lifecycle transition: ${event.lifecycleState} → ${to}`
    )
  }

  await prisma.$transaction([
    prisma.decisionEvent.update({
      where: { id: decisionEventId },
      data: { lifecycleState: to },
    }),
    prisma.stateTransition.create({
      data: {
        entityId: decisionEventId,
        entityType: 'decision_event',
        decisionEventId,
        field: 'lifecycle_state',
        previousValue: event.lifecycleState,
        newValue: to,
        actor,
        reason,
      },
    }),
  ])
}

export async function transitionEpistemic(
  decisionEventId: string,
  to: EpistemicState,
  actor: string,
  reason?: string
): Promise<void> {
  const event = await prisma.decisionEvent.findUniqueOrThrow({
    where: { id: decisionEventId },
    select: { epistemicState: true },
  })

  const from = (event.epistemicState ?? 'ACTIVE') as EpistemicState

  if (!canTransitionEpistemic(from, to)) {
    throw new Error(`Invalid epistemic transition: ${from} → ${to}`)
  }

  await prisma.$transaction([
    prisma.decisionEvent.update({
      where: { id: decisionEventId },
      data: { epistemicState: to },
    }),
    prisma.stateTransition.create({
      data: {
        entityId: decisionEventId,
        entityType: 'decision_event',
        decisionEventId,
        field: 'epistemic_state',
        previousValue: from,
        newValue: to,
        actor,
        reason,
      },
    }),
  ])
}
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
pnpm test
```
Expected: all state machine tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/lib/ tests/unit/state-machine.test.ts
git commit -m "feat: add types and state machine with tests"
```

---

## Phase 2: Ingestion and Signal Detection

### Task 4: Mock Artifact Ingestion

**Files:**
- Create: `src/lib/pipeline/ingest.ts`
- Create: `src/app/api/artifacts/route.ts`
- Create: `tests/integration/ingestion.test.ts`

- [ ] **Step 1: Write failing integration test**

Write `tests/integration/ingestion.test.ts`:
```typescript
import { describe, it, expect, beforeAll } from 'vitest'
import { prisma } from '@/lib/db/client'
import { ingestMockArtifact } from '@/lib/pipeline/ingest'

beforeAll(async () => {
  await prisma.signalAssessment.deleteMany()
  await prisma.decisionSource.deleteMany()
  await prisma.decisionEvent.deleteMany()
  await prisma.artifact.deleteMany()
})

describe('artifact ingestion', () => {
  it('creates an artifact with parsed content', async () => {
    const artifact = await ingestMockArtifact({
      sourceId: 'GDE-001',
      title: 'Reduce weapon damage by 15%',
      description: 'TTK outliers in 95th percentile',
      status: 'Done',
      labels: ['balance'],
      reporter: 'designer@studio.com',
      comments: [
        {
          commentId: 'comment-1',
          author: 'designer@studio.com',
          timestamp: '2024-03-10T10:00:00Z',
          text: 'We decided to reduce damage because telemetry shows TTK outliers.',
        },
        {
          commentId: 'comment-2',
          author: 'lead@studio.com',
          timestamp: '2024-03-10T11:00:00Z',
          text: 'LGTM. Going with this.',
        },
      ],
    })

    expect(artifact.id).toBeDefined()
    expect(artifact.sourceType).toBe('mock_ticket')
    expect(artifact.sourceId).toBe('GDE-001')

    const parsed = artifact.parsedContent as { title: string; comments: unknown[] }
    expect(parsed.title).toBe('Reduce weapon damage by 15%')
    expect(parsed.comments).toHaveLength(2)
  })
})
```

- [ ] **Step 2: Run to verify it fails**

```bash
DATABASE_URL=$DATABASE_URL_TEST pnpm test:int tests/integration/ingestion.test.ts
```
Expected: FAIL — `ingestMockArtifact` not found.

- [ ] **Step 3: Implement ingestion**

Write `src/lib/pipeline/ingest.ts`:
```typescript
import { prisma } from '@/lib/db/client'
import { ParsedTicketContent } from '@/lib/types'
import { Artifact } from '@prisma/client'

interface MockTicketInput {
  sourceId: string
  title: string
  description: string
  status: string
  labels: string[]
  reporter: string
  assignees?: string[]
  comments: Array<{
    commentId: string
    author: string
    timestamp: string
    text: string
  }>
  linkedIssues?: string[]
  sourceCreatedAt?: string
  sourceModifiedAt?: string
}

export async function ingestMockArtifact(input: MockTicketInput): Promise<Artifact> {
  const parsedContent: ParsedTicketContent = {
    title: input.title,
    description: input.description,
    status: input.status,
    labels: input.labels,
    assignees: input.assignees ?? [],
    reporter: input.reporter,
    comments: input.comments,
    linkedIssues: input.linkedIssues ?? [],
    createdAt: input.sourceCreatedAt ?? new Date().toISOString(),
    updatedAt: input.sourceModifiedAt ?? new Date().toISOString(),
  }

  return prisma.artifact.create({
    data: {
      sourceType: 'mock_ticket',
      sourceId: input.sourceId,
      rawPayload: input as object,
      parsedContent: parsedContent as object,
      sourceCreatedAt: input.sourceCreatedAt ? new Date(input.sourceCreatedAt) : null,
      sourceModifiedAt: input.sourceModifiedAt ? new Date(input.sourceModifiedAt) : null,
    },
  })
}
```

- [ ] **Step 4: Write the API route**

Write `src/app/api/artifacts/route.ts`:
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { ingestMockArtifact } from '@/lib/pipeline/ingest'
import { runPipeline } from '@/lib/pipeline/candidates'

export async function POST(req: NextRequest) {
  const body = await req.json()

  const artifact = await ingestMockArtifact(body)
  const result = await runPipeline(artifact.id)

  return NextResponse.json({ artifact, pipeline: result }, { status: 201 })
}
```

- [ ] **Step 5: Run test to verify it passes**

```bash
DATABASE_URL=$DATABASE_URL_TEST pnpm test:int tests/integration/ingestion.test.ts
```
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/pipeline/ingest.ts src/app/api/artifacts/
git commit -m "feat: add mock artifact ingestion"
```

---

### Task 5: Pre-Filter and Signal Detection

**Files:**
- Create: `src/lib/pipeline/prefilter.ts`
- Create: `src/lib/ai/signal-classifier.ts`
- Create: `src/lib/pipeline/signal-detect.ts`
- Create: `tests/unit/prefilter.test.ts`

- [ ] **Step 1: Write pre-filter tests**

Write `tests/unit/prefilter.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import { passesPreFilter } from '@/lib/pipeline/prefilter'
import type { ParsedTicketContent } from '@/lib/types'

const base: ParsedTicketContent = {
  title: 'Some ticket',
  description: '',
  status: 'Open',
  labels: [],
  assignees: [],
  reporter: 'user@studio.com',
  comments: [],
  linkedIssues: [],
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z',
}

describe('pre-filter', () => {
  it('passes ticket with balance label', () => {
    expect(passesPreFilter({ ...base, labels: ['balance'] })).toBe(true)
  })
  it('passes ticket with hotfix label', () => {
    expect(passesPreFilter({ ...base, labels: ['hotfix'] })).toBe(true)
  })
  it('passes ticket with P0 in title', () => {
    expect(passesPreFilter({ ...base, title: '[P0] Production issue' })).toBe(true)
  })
  it('passes closed ticket with 3+ comments from 2+ authors', () => {
    const comments = [
      { commentId: '1', author: 'a@s.com', timestamp: '', text: 'x' },
      { commentId: '2', author: 'b@s.com', timestamp: '', text: 'y' },
      { commentId: '3', author: 'a@s.com', timestamp: '', text: 'z' },
    ]
    expect(passesPreFilter({ ...base, status: 'Done', comments })).toBe(true)
  })
  it('rejects open ticket with no signals', () => {
    expect(passesPreFilter(base)).toBe(false)
  })
  it('rejects closed ticket with only 1 commenter', () => {
    const comments = [
      { commentId: '1', author: 'a@s.com', timestamp: '', text: 'x' },
      { commentId: '2', author: 'a@s.com', timestamp: '', text: 'y' },
      { commentId: '3', author: 'a@s.com', timestamp: '', text: 'z' },
    ]
    expect(passesPreFilter({ ...base, status: 'Done', comments })).toBe(false)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
pnpm test
```
Expected: FAIL.

- [ ] **Step 3: Implement pre-filter**

Write `src/lib/pipeline/prefilter.ts`:
```typescript
import type { ParsedTicketContent } from '@/lib/types'

const DOMAIN_LABELS = ['balance', 'hotfix', 'live-ops', 'incident', 'rollback']
const URGENCY_PATTERNS = /\b(P0|P1|urgent|production issue|hotfix)\b/i
const CLOSED_STATUSES = ['done', 'closed', 'resolved', 'approved', 'fixed']

export function passesPreFilter(content: ParsedTicketContent): boolean {
  if (content.labels.some(l => DOMAIN_LABELS.includes(l.toLowerCase()))) return true

  if (URGENCY_PATTERNS.test(content.title)) return true

  if (content.linkedIssues.length > 0) return true

  const statusLower = content.status.toLowerCase()
  if (CLOSED_STATUSES.some(s => statusLower.includes(s))) {
    if (content.comments.length >= 3) {
      const uniqueAuthors = new Set(content.comments.map(c => c.author))
      if (uniqueAuthors.size >= 2) return true
    }
  }

  return false
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
pnpm test
```
Expected: all pre-filter tests pass.

- [ ] **Step 5: Implement signal classifier**

Write `src/lib/ai/signal-classifier.ts`:
```typescript
import Anthropic from '@anthropic-ai/sdk'
import { createHash } from 'crypto'
import type { ParsedTicketContent, SignalDetectionResult } from '@/lib/types'

const client = new Anthropic()

export const MODEL_VERSION = 'signal-detector-v1.0'
const SYSTEM_PROMPT = `You are a decision signal detector for game development provenance systems. Analyze ticket discussions and determine if a consequential decision was made. Respond with valid JSON only.`

function buildUserPrompt(content: ParsedTicketContent): string {
  return `Analyze this game development ticket discussion for decision signals.

Title: ${content.title}
Status: ${content.status}
Labels: ${content.labels.join(', ') || 'none'}

Comments:
${content.comments.map(c => `[${c.commentId} by ${c.author}]: ${c.text}`).join('\n\n')}

Score for these signal types:
- rationale: reasoning language ("because", "in order to", "we chose X")
- alternative_framing: comparative choice ("instead of", "considered X but chose Y")
- approval: affirmative closure ("LGTM", "approved", "going with this")
- outcome: consequence framing ("this should fix", "expected impact")
- incident_pressure: emergency context ("hotfix", "P0", "production issue", "rollback")
- change_coupling: references to state changes (commit SHAs, parameter values)
- domain_terminology: game terms (balance, TTK, damage, economy, drop rate)

Respond with this exact JSON:
{
  "signal_score": 0.0,
  "detected_signals": [],
  "signal_explanation": "1-2 sentences",
  "proposed_summary": "1-2 sentences describing what the decision appears to be about",
  "trigger_hint": "incident_driven|telemetry_driven|design_authored|community_driven|unknown"
}`
}

export function getPromptHash(content: ParsedTicketContent): string {
  return createHash('sha256').update(buildUserPrompt(content)).digest('hex').slice(0, 16)
}

export async function classifySignals(
  content: ParsedTicketContent
): Promise<SignalDetectionResult> {
  const response = await client.messages.create({
    model: 'claude-sonnet-4-5',
    max_tokens: 512,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: buildUserPrompt(content) }],
  })

  const text = response.content[0].type === 'text' ? response.content[0].text : ''

  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new Error('Signal classifier returned no JSON')

  const parsed = JSON.parse(jsonMatch[0])

  return {
    signalScore: Number(parsed.signal_score) || 0,
    detectedSignals: Array.isArray(parsed.detected_signals) ? parsed.detected_signals : [],
    signalExplanation: parsed.signal_explanation ?? '',
    proposedSummary: parsed.proposed_summary ?? '',
    triggerHint: parsed.trigger_hint ?? 'unknown',
  }
}
```

- [ ] **Step 6: Implement signal detection pipeline step**

Write `src/lib/pipeline/signal-detect.ts`:
```typescript
import { prisma } from '@/lib/db/client'
import { passesPreFilter } from './prefilter'
import { classifySignals, MODEL_VERSION, getPromptHash } from '@/lib/ai/signal-classifier'
import type { ParsedTicketContent } from '@/lib/types'

const SURFACE_THRESHOLD = Number(process.env.SURFACE_THRESHOLD ?? 0.70)
const STORE_THRESHOLD = Number(process.env.STORE_THRESHOLD ?? 0.50)

export interface SignalDetectResult {
  passed: boolean
  reason: string
  signalScore?: number
  assessmentId?: string
  shouldSurface?: boolean
}

export async function detectSignals(artifactId: string): Promise<SignalDetectResult> {
  const artifact = await prisma.artifact.findUniqueOrThrow({ where: { id: artifactId } })
  const content = artifact.parsedContent as ParsedTicketContent

  if (!passesPreFilter(content)) {
    return { passed: false, reason: 'pre-filter' }
  }

  const result = await classifySignals(content)

  const assessment = await prisma.signalAssessment.create({
    data: {
      artifactId,
      signalScore: result.signalScore,
      detectedSignals: result.detectedSignals,
      signalExplanation: result.signalExplanation,
      modelVersion: MODEL_VERSION,
      promptHash: getPromptHash(content),
    },
  })

  if (result.signalScore < STORE_THRESHOLD) {
    return { passed: false, reason: 'below-threshold', signalScore: result.signalScore }
  }

  return {
    passed: true,
    reason: 'ok',
    signalScore: result.signalScore,
    assessmentId: assessment.id,
    shouldSurface: result.signalScore >= SURFACE_THRESHOLD,
  }
}
```

- [ ] **Step 7: Commit**

```bash
git add src/lib/pipeline/prefilter.ts src/lib/ai/signal-classifier.ts src/lib/pipeline/signal-detect.ts tests/unit/prefilter.test.ts
git commit -m "feat: add pre-filter and LLM signal detection"
```

---

### Task 6: Candidate Creation

**Files:**
- Create: `src/lib/pipeline/candidates.ts`

- [ ] **Step 1: Implement candidate pipeline**

Write `src/lib/pipeline/candidates.ts`:
```typescript
import { prisma } from '@/lib/db/client'
import { detectSignals } from './signal-detect'
import { classifySignals } from '@/lib/ai/signal-classifier'
import type { ParsedTicketContent } from '@/lib/types'

export interface PipelineResult {
  status: 'skipped' | 'candidate_created' | 'below_threshold'
  reason: string
  decisionEventId?: string
  signalScore?: number
  shouldSurface?: boolean
}

export async function runPipeline(artifactId: string): Promise<PipelineResult> {
  const detection = await detectSignals(artifactId)

  if (!detection.passed) {
    return { status: 'skipped', reason: detection.reason }
  }

  if (!detection.shouldSurface) {
    return {
      status: 'below_threshold',
      reason: 'stored but not surfaced',
      signalScore: detection.signalScore,
    }
  }

  const artifact = await prisma.artifact.findUniqueOrThrow({ where: { id: artifactId } })
  const content = artifact.parsedContent as ParsedTicketContent
  const signals = await classifySignals(content)

  const resolvedAt = content.resolvedAt
    ? new Date(content.resolvedAt)
    : content.comments.length > 0
      ? new Date(content.comments[content.comments.length - 1].timestamp)
      : new Date()

  const event = await prisma.$transaction(async (tx) => {
    const de = await tx.decisionEvent.create({
      data: {
        lifecycleState: 'RAW',
        primaryArtifactId: artifactId,
        confidenceScore: detection.signalScore,
        proposedSummary: signals.proposedSummary,
        triggerHint: signals.triggerHint,
        eventAt: resolvedAt,
        firstEvidenceAt: artifact.sourceCreatedAt ?? new Date(),
      },
    })

    await tx.decisionSource.create({
      data: {
        decisionEventId: de.id,
        artifactId,
        contributionType: 'primary',
        confidence: 1.0,
      },
    })

    await tx.stateTransition.create({
      data: {
        entityId: de.id,
        entityType: 'decision_event',
        decisionEventId: de.id,
        field: 'lifecycle_state',
        previousValue: null,
        newValue: 'RAW',
        actor: 'system',
        reason: 'candidate created by pipeline',
      },
    })

    return de
  })

  return {
    status: 'candidate_created',
    reason: 'signal detected',
    decisionEventId: event.id,
    signalScore: detection.signalScore,
    shouldSurface: true,
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/pipeline/candidates.ts
git commit -m "feat: add candidate creation pipeline"
```

---

## Phase 3: Confirmation and Deep Extraction

### Task 7: Deep Extraction

**Files:**
- Create: `src/lib/ai/extractor.ts`
- Create: `src/lib/pipeline/deep-extract.ts`

- [ ] **Step 1: Implement extraction prompt**

Write `src/lib/ai/extractor.ts`:
```typescript
import Anthropic from '@anthropic-ai/sdk'
import type { ParsedTicketContent, ExtractionResult, TriggerType, RationaleConfidence } from '@/lib/types'

const client = new Anthropic()

export const EXTRACTION_MODEL_VERSION = 'extractor-v1.0'

function buildExtractionPrompt(content: ParsedTicketContent): string {
  return `Extract a structured provenance record from this game development ticket.

Title: ${content.title}
Status: ${content.status}
Labels: ${content.labels.join(', ') || 'none'}

Comments (use comment IDs in spans):
${content.comments.map(c => `[${c.commentId} by ${c.author} at ${c.timestamp}]:\n${c.text}`).join('\n\n')}

Extract this JSON. If rationale is genuinely unrecoverable, set rationale to null and rationale_confidence to "unknown".

{
  "rationale": "string or null",
  "rationale_confidence": "high|medium|low|unknown",
  "trigger_type": "incident_driven|telemetry_driven|design_authored|community_driven|external_driven|planned|unknown",
  "affected_systems": ["system1"],
  "alternatives_considered": [{"description": "option", "rejected_because": "reason"}],
  "event_at_confidence": "high|medium|low",
  "rationale_spans": [{"comment_id": "comment-N", "start": 0, "end": 50, "quote": "exact text"}],
  "trigger_type_spans": [],
  "alternatives_spans": []
}`
}

export async function extractDecision(content: ParsedTicketContent): Promise<ExtractionResult> {
  const response = await client.messages.create({
    model: 'claude-sonnet-4-5',
    max_tokens: 1024,
    system: 'You are a decision provenance extractor. Respond with valid JSON only.',
    messages: [{ role: 'user', content: buildExtractionPrompt(content) }],
  })

  const text = response.content[0].type === 'text' ? response.content[0].text : ''
  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new Error('Extractor returned no JSON')

  const p = JSON.parse(jsonMatch[0])

  return {
    rationale: p.rationale ?? null,
    rationaleConfidence: (p.rationale_confidence as RationaleConfidence) ?? 'UNKNOWN',
    triggerType: (p.trigger_type?.toUpperCase() as TriggerType) ?? 'UNKNOWN',
    affectedSystems: Array.isArray(p.affected_systems) ? p.affected_systems : [],
    alternativesConsidered: Array.isArray(p.alternatives_considered) ? p.alternatives_considered : [],
    eventAtConfidence: p.event_at_confidence ?? 'low',
    extractionMetadata: {
      rationaleSpans: Array.isArray(p.rationale_spans) ? p.rationale_spans : [],
      triggerTypeSpans: Array.isArray(p.trigger_type_spans) ? p.trigger_type_spans : [],
      alternativesSpans: Array.isArray(p.alternatives_spans) ? p.alternatives_spans : [],
    },
  }
}
```

- [ ] **Step 2: Implement deep extract pipeline step**

Write `src/lib/pipeline/deep-extract.ts`:
```typescript
import { prisma } from '@/lib/db/client'
import { extractDecision, EXTRACTION_MODEL_VERSION } from '@/lib/ai/extractor'
import { transitionLifecycle } from '@/lib/state-machine'
import type { ParsedTicketContent } from '@/lib/types'

export async function runDeepExtraction(decisionEventId: string, actor: string): Promise<void> {
  const event = await prisma.decisionEvent.findUniqueOrThrow({
    where: { id: decisionEventId },
    include: { primaryArtifact: true },
  })

  if (!event.primaryArtifact) throw new Error('No primary artifact for extraction')

  const content = event.primaryArtifact.parsedContent as ParsedTicketContent
  const extracted = await extractDecision(content)

  await prisma.decisionEvent.update({
    where: { id: decisionEventId },
    data: {
      triggerType: extracted.triggerType,
      rationale: extracted.rationale,
      rationaleConfidence: extracted.rationaleConfidence,
      affectedSystems: extracted.affectedSystems,
      alternativesConsidered: extracted.alternativesConsidered as object[],
      extractionMetadata: extracted.extractionMetadata as object,
      extractionModelVersion: EXTRACTION_MODEL_VERSION,
      confirmedBy: actor,
      confirmedAt: new Date(),
    },
  })

  await transitionLifecycle(decisionEventId, 'DRAFT', actor, 'deep extraction completed')
}
```

- [ ] **Step 3: Commit**

```bash
git add src/lib/ai/extractor.ts src/lib/pipeline/deep-extract.ts
git commit -m "feat: add deep extraction with span capture"
```

---

### Task 8: Confirmation API

**Files:**
- Create: `src/app/api/decisions/[id]/confirm/route.ts`
- Create: `src/app/api/decisions/route.ts`
- Create: `src/app/api/decisions/[id]/route.ts`

- [ ] **Step 1: Write decisions list and detail routes**

Write `src/app/api/decisions/route.ts`:
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db/client'

export async function GET(req: NextRequest) {
  const url = new URL(req.url)
  const states = url.searchParams.getAll('state')
  const limit = Number(url.searchParams.get('limit') ?? 50)

  const where = states.length > 0
    ? { lifecycleState: { in: states as any[] } }
    : {}

  const decisions = await prisma.decisionEvent.findMany({
    where,
    include: { primaryArtifact: true },
    orderBy: { createdAt: 'desc' },
    take: limit,
  })

  return NextResponse.json(decisions)
}
```

Write `src/app/api/decisions/[id]/route.ts`:
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db/client'

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const event = await prisma.decisionEvent.findUniqueOrThrow({
    where: { id: params.id },
    include: {
      primaryArtifact: true,
      sources: { include: { artifact: true } },
      outgoingEdges: { include: { targetEvent: true } },
      incomingEdges: { include: { sourceEvent: true } },
      confirmations: true,
      stateTransitions: { orderBy: { createdAt: 'asc' } },
    },
  })

  return NextResponse.json(event)
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const body = await req.json()
  const allowedFields = [
    'rationale', 'rationaleConfidence', 'triggerType',
    'affectedSystems', 'alternativesConsidered', 'eventAt',
  ]

  const data: Record<string, unknown> = {}
  for (const key of allowedFields) {
    if (key in body) data[key] = body[key]
  }

  const updated = await prisma.decisionEvent.update({
    where: { id: params.id },
    data,
  })

  return NextResponse.json(updated)
}
```

- [ ] **Step 2: Write confirm route**

Write `src/app/api/decisions/[id]/confirm/route.ts`:
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db/client'
import { transitionLifecycle } from '@/lib/state-machine'
import { runDeepExtraction } from '@/lib/pipeline/deep-extract'

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const { action, actor = 'demo-user', notes } = await req.json()

  if (!['confirm', 'reject', 'needs_edit'].includes(action)) {
    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  }

  await prisma.confirmationAction.create({
    data: {
      decisionEventId: params.id,
      action,
      actor,
      notes,
    },
  })

  if (action === 'reject') {
    await transitionLifecycle(params.id, 'REJECTED', actor, notes)
    return NextResponse.json({ status: 'rejected' })
  }

  await runDeepExtraction(params.id, actor)

  const event = await prisma.decisionEvent.findUniqueOrThrow({
    where: { id: params.id },
  })

  return NextResponse.json({ status: 'draft', event })
}
```

- [ ] **Step 3: Commit**

```bash
git add src/app/api/decisions/
git commit -m "feat: add confirmation API with deep extraction trigger"
```

---

## Phase 4: Canonization and Lineage

### Task 9: Canonization API

**Files:**
- Create: `src/app/api/decisions/[id]/canonize/route.ts`
- Create: `src/app/api/decisions/[id]/lineage/route.ts`

- [ ] **Step 1: Write canonization route**

Write `src/app/api/decisions/[id]/canonize/route.ts`:
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db/client'
import { transitionLifecycle, transitionEpistemic } from '@/lib/state-machine'
import { generateEmbedding } from '@/lib/ai/embeddings'

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const { actor = 'demo-user', supersededEventId } = await req.json()

  const event = await prisma.decisionEvent.findUniqueOrThrow({
    where: { id: params.id },
  })

  if (event.lifecycleState !== 'REVIEWED') {
    return NextResponse.json(
      { error: 'Decision must be in REVIEWED state to canonize' },
      { status: 400 }
    )
  }

  if (event.rationaleConfidence === null) {
    return NextResponse.json(
      { error: 'rationaleConfidence must be set before canonizing' },
      { status: 400 }
    )
  }

  await transitionLifecycle(params.id, 'CANONICAL', actor, 'canonized by user')

  await prisma.decisionEvent.update({
    where: { id: params.id },
    data: {
      epistemicState: 'ACTIVE',
      canonizedBy: actor,
      canonizedAt: new Date(),
    },
  })

  await prisma.stateTransition.create({
    data: {
      entityId: params.id,
      entityType: 'decision_event',
      decisionEventId: params.id,
      field: 'epistemic_state',
      previousValue: null,
      newValue: 'ACTIVE',
      actor,
      reason: 'initial canonical state',
    },
  })

  if (supersededEventId) {
    await transitionEpistemic(supersededEventId, 'SUPERSEDED', actor, `superseded by ${params.id}`)

    await prisma.decisionEvent.update({
      where: { id: supersededEventId },
      data: { supersededById: params.id, supersededAt: new Date() },
    })

    await prisma.lineageEdge.create({
      data: {
        sourceEventId: params.id,
        targetEventId: supersededEventId,
        edgeType: 'supersedes',
        confidence: 1.0,
        confirmedBy: actor,
      },
    })
  }

  const summary = event.proposedSummary ?? ''
  if (summary) {
    try {
      const embedding = await generateEmbedding(summary)
      await prisma.$executeRaw`
        UPDATE "DecisionEvent"
        SET embedding = ${embedding}::vector, "embeddingUpdatedAt" = NOW()
        WHERE id = ${params.id}
      `
    } catch {
      // embedding failure is non-fatal
    }
  }

  return NextResponse.json({ status: 'canonical' })
}
```

- [ ] **Step 2: Write lineage route**

Write `src/app/api/decisions/[id]/lineage/route.ts`:
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db/client'

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const [outgoing, incoming] = await Promise.all([
    prisma.lineageEdge.findMany({
      where: { sourceEventId: params.id },
      include: { targetEvent: true },
    }),
    prisma.lineageEdge.findMany({
      where: { targetEventId: params.id },
      include: { sourceEvent: true },
    }),
  ])

  return NextResponse.json({ outgoing, incoming })
}

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const { targetEventId, edgeType, actor = 'demo-user' } = await req.json()

  if (!['precedes', 'supersedes', 'responds_to'].includes(edgeType)) {
    return NextResponse.json({ error: 'Invalid edge type' }, { status: 400 })
  }

  const edge = await prisma.lineageEdge.create({
    data: {
      sourceEventId: params.id,
      targetEventId,
      edgeType,
      confidence: 1.0,
      confirmedBy: actor,
    },
  })

  return NextResponse.json(edge, { status: 201 })
}
```

- [ ] **Step 3: Add "Mark as Reviewed" to PATCH**

Add a `reviewed` action to `src/app/api/decisions/[id]/route.ts` PATCH handler (at end of existing PATCH, after field updates):

```typescript
// add this after the existing PATCH data update
if (body.action === 'mark_reviewed') {
  const { transitionLifecycle } = await import('@/lib/state-machine')
  await transitionLifecycle(params.id, 'REVIEWED', body.actor ?? 'demo-user')
}
```

- [ ] **Step 4: Commit**

```bash
git add src/app/api/decisions/
git commit -m "feat: add canonization, lineage, and review state transitions"
```

---

## Phase 5: Retrieval Engine

### Task 10: Embeddings and Semantic Search

**Files:**
- Create: `src/lib/ai/embeddings.ts`
- Create: `src/lib/retrieval/semantic.ts`

- [ ] **Step 1: Implement embeddings**

Write `src/lib/ai/embeddings.ts`:
```typescript
import OpenAI from 'openai'

const client = new OpenAI()

export async function generateEmbedding(text: string): Promise<number[]> {
  const response = await client.embeddings.create({
    model: 'text-embedding-3-small',
    input: text,
    dimensions: 1536,
  })
  return response.data[0].embedding
}
```

- [ ] **Step 2: Implement semantic search**

Write `src/lib/retrieval/semantic.ts`:
```typescript
import { prisma } from '@/lib/db/client'
import { generateEmbedding } from '@/lib/ai/embeddings'

export interface SemanticResult {
  id: string
  proposedSummary: string | null
  rationale: string | null
  triggerType: string | null
  epistemicState: string | null
  eventAt: Date | null
  similarity: number
}

export async function semanticSearch(
  query: string,
  limit = 5
): Promise<SemanticResult[]> {
  const embedding = await generateEmbedding(query)
  const vector = `[${embedding.join(',')}]`

  const results = await prisma.$queryRaw<SemanticResult[]>`
    SELECT
      id,
      "proposedSummary",
      rationale,
      "triggerType",
      "epistemicState",
      "eventAt",
      1 - (embedding <=> ${vector}::vector) as similarity
    FROM "DecisionEvent"
    WHERE "lifecycleState" = 'CANONICAL'
      AND "epistemicState" != 'RETRACTED'
      AND embedding IS NOT NULL
    ORDER BY embedding <=> ${vector}::vector
    LIMIT ${limit}
  `

  return results
}
```

- [ ] **Step 3: Commit**

```bash
git add src/lib/ai/embeddings.ts src/lib/retrieval/semantic.ts
git commit -m "feat: add embeddings and semantic search"
```

---

### Task 11: Lookup and Lineage Traversal

**Files:**
- Create: `src/lib/retrieval/lookup.ts`
- Create: `src/lib/retrieval/lineage-query.ts`

- [ ] **Step 1: Implement lookup**

Write `src/lib/retrieval/lookup.ts`:
```typescript
import { prisma } from '@/lib/db/client'
import type { TriggerType } from '@/lib/types'

export interface LookupFilters {
  triggerType?: TriggerType
  affectedSystem?: string
  actor?: string
  fromDate?: Date
  toDate?: Date
  epistemicState?: 'ACTIVE' | 'SUPERSEDED' | 'CONTESTED'
  limit?: number
}

export async function lookupDecisions(filters: LookupFilters) {
  const where: Record<string, unknown> = {
    lifecycleState: 'CANONICAL',
  }

  if (filters.triggerType) where.triggerType = filters.triggerType
  if (filters.actor) where.canonizedBy = filters.actor
  if (filters.epistemicState) where.epistemicState = filters.epistemicState
  else where.epistemicState = { not: 'RETRACTED' }

  if (filters.fromDate || filters.toDate) {
    where.eventAt = {}
    if (filters.fromDate) (where.eventAt as Record<string, Date>).gte = filters.fromDate
    if (filters.toDate) (where.eventAt as Record<string, Date>).lte = filters.toDate
  }

  if (filters.affectedSystem) {
    where.affectedSystems = { path: '$[*]', string_contains: filters.affectedSystem }
  }

  return prisma.decisionEvent.findMany({
    where: where as any,
    orderBy: { eventAt: 'desc' },
    take: filters.limit ?? 20,
    include: { primaryArtifact: true },
  })
}
```

- [ ] **Step 2: Implement lineage traversal**

Write `src/lib/retrieval/lineage-query.ts`:
```typescript
import { prisma } from '@/lib/db/client'

export interface LineageNode {
  id: string
  proposedSummary: string | null
  eventAt: Date | null
  triggerType: string | null
  epistemicState: string | null
  edgeType: string
  confidence: number
  depth: number
}

export async function traverseLineageBackward(
  eventId: string,
  maxDepth = 8
): Promise<LineageNode[]> {
  return prisma.$queryRaw<LineageNode[]>`
    WITH RECURSIVE lineage AS (
      SELECT
        le.target_event_id as event_id,
        le.edge_type,
        le.confidence,
        1 as depth
      FROM "LineageEdge" le
      WHERE le.source_event_id = ${eventId}
        AND le.confidence >= 0.4

      UNION ALL

      SELECT
        le.target_event_id,
        le.edge_type,
        le.confidence,
        l.depth + 1
      FROM "LineageEdge" le
      JOIN lineage l ON l.event_id = le.source_event_id
      WHERE le.confidence >= 0.4
        AND l.depth < ${maxDepth}
    )
    SELECT DISTINCT
      de.id,
      de."proposedSummary",
      de."eventAt",
      de."triggerType",
      de."epistemicState",
      l.edge_type as "edgeType",
      l.confidence,
      l.depth
    FROM lineage l
    JOIN "DecisionEvent" de ON de.id = l.event_id
    ORDER BY l.depth ASC
  `
}
```

- [ ] **Step 3: Commit**

```bash
git add src/lib/retrieval/lookup.ts src/lib/retrieval/lineage-query.ts
git commit -m "feat: add lookup and lineage traversal retrieval modes"
```

---

### Task 12: Temporal Reconstruction

**Files:**
- Create: `src/lib/retrieval/temporal-reconstruction.ts`
- Create: `tests/unit/temporal-reconstruction.test.ts`

- [ ] **Step 1: Write failing tests**

Write `tests/unit/temporal-reconstruction.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import { buildTemporalReconstructionSQL } from '@/lib/retrieval/temporal-reconstruction'

describe('temporal reconstruction SQL builder', () => {
  it('returns a query string containing key clauses', () => {
    const sql = buildTemporalReconstructionSQL(new Date('2024-03-15'))
    expect(sql).toContain('state_transitions')
    expect(sql).toContain('epistemic_state')
    expect(sql).toContain('CANONICAL')
    expect(sql).toContain('RETRACTED')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
pnpm test
```
Expected: FAIL.

- [ ] **Step 3: Implement temporal reconstruction**

Write `src/lib/retrieval/temporal-reconstruction.ts`:
```typescript
import { prisma } from '@/lib/db/client'

export function buildTemporalReconstructionSQL(queryDate: Date): string {
  return `
    WITH epistemic_at_date AS (
      SELECT DISTINCT ON (entity_id)
        entity_id,
        new_value as epistemic_state_at_date
      FROM "StateTransition"
      WHERE entity_type = 'decision_event'
        AND field = 'epistemic_state'
        AND created_at <= '${queryDate.toISOString()}'
      ORDER BY entity_id, created_at DESC
    )
    SELECT
      de.*,
      COALESCE(es.epistemic_state_at_date, 'ACTIVE') as epistemic_state_at_date
    FROM "DecisionEvent" de
    LEFT JOIN epistemic_at_date es ON es.entity_id = de.id
    WHERE de."lifecycleState" = 'CANONICAL'
      AND de."eventAt" <= '${queryDate.toISOString()}'
      AND COALESCE(es.epistemic_state_at_date, 'ACTIVE') != 'RETRACTED'
      AND (
        COALESCE(es.epistemic_state_at_date, 'ACTIVE') = 'ACTIVE'
        OR COALESCE(es.epistemic_state_at_date, 'ACTIVE') = 'CONTESTED'
        OR (
          COALESCE(es.epistemic_state_at_date, 'ACTIVE') = 'SUPERSEDED'
          AND (de."supersededAt" IS NULL OR de."supersededAt" > '${queryDate.toISOString()}')
        )
      )
    ORDER BY de."eventAt" DESC
  `
}

export interface TemporalReconstructionResult {
  id: string
  proposedSummary: string | null
  rationale: string | null
  triggerType: string | null
  epistemicStateAtDate: string
  eventAt: Date | null
  affectedSystems: unknown
  rationaleConfidence: string | null
}

export async function reconstructAtDate(
  queryDate: Date
): Promise<TemporalReconstructionResult[]> {
  const sql = buildTemporalReconstructionSQL(queryDate)
  return prisma.$queryRawUnsafe<TemporalReconstructionResult[]>(sql)
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
pnpm test
```
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/retrieval/temporal-reconstruction.ts tests/unit/temporal-reconstruction.test.ts
git commit -m "feat: add temporal reconstruction with state_transitions join"
```

---

### Task 13: NL Query Orchestrator and API

**Files:**
- Create: `src/lib/ai/intent-classifier.ts`
- Create: `src/lib/retrieval/orchestrator.ts`
- Create: `src/app/api/query/route.ts`

- [ ] **Step 1: Implement intent classifier**

Write `src/lib/ai/intent-classifier.ts`:
```typescript
import Anthropic from '@anthropic-ai/sdk'
import type { QueryIntent } from '@/lib/types'

const client = new Anthropic()

export async function classifyIntent(query: string): Promise<QueryIntent> {
  const response = await client.messages.create({
    model: 'claude-sonnet-4-5',
    max_tokens: 256,
    system: 'Classify a provenance query intent. Respond with JSON only.',
    messages: [{
      role: 'user',
      content: `Classify this query: "${query}"

Respond with:
{
  "intent_type": "direct_lookup|historical_reconstruction|similarity|history_trace|investigation",
  "extracted_entities": ["entity1"],
  "date_reference": "ISO date string or null",
  "system_reference": ["system1"]
}`
    }],
  })

  const text = response.content[0].type === 'text' ? response.content[0].text : '{}'
  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) return { intentType: 'investigation', extractedEntities: [], dateReference: null, systemReference: [] }

  const p = JSON.parse(jsonMatch[0])
  return {
    intentType: p.intent_type ?? 'investigation',
    extractedEntities: p.extracted_entities ?? [],
    dateReference: p.date_reference ?? null,
    systemReference: p.system_reference ?? [],
  }
}
```

- [ ] **Step 2: Implement orchestrator**

Write `src/lib/retrieval/orchestrator.ts`:
```typescript
import Anthropic from '@anthropic-ai/sdk'
import { classifyIntent } from '@/lib/ai/intent-classifier'
import { lookupDecisions } from './lookup'
import { semanticSearch } from './semantic'
import { reconstructAtDate } from './temporal-reconstruction'
import { traverseLineageBackward } from './lineage-query'

const client = new Anthropic()

export interface QueryResponse {
  answer: string
  evidenceChain: unknown[]
  modesUsed: string[]
  gaps: string[]
  queryDate?: string
}

export async function orchestrateQuery(query: string): Promise<QueryResponse> {
  const intent = await classifyIntent(query)
  const modesUsed: string[] = []
  const evidenceChain: unknown[] = []
  const gaps: string[] = []

  if (intent.intentType === 'historical_reconstruction' && intent.dateReference) {
    modesUsed.push('temporal_reconstruction')
    const results = await reconstructAtDate(new Date(intent.dateReference))
    if (results.length === 0) {
      gaps.push(`No canonical records found before ${intent.dateReference}`)
    } else {
      evidenceChain.push(...results)
    }
  }

  if (['similarity', 'investigation'].includes(intent.intentType)) {
    modesUsed.push('semantic_search')
    const results = await semanticSearch(query, 5)
    evidenceChain.push(...results)
  }

  if (intent.intentType === 'direct_lookup') {
    modesUsed.push('lookup')
    const results = await lookupDecisions({ limit: 10 })
    evidenceChain.push(...results)
  }

  if (evidenceChain.length === 0 && modesUsed.length === 0) {
    modesUsed.push('semantic_search')
    const results = await semanticSearch(query, 5)
    evidenceChain.push(...results)
    if (results.length === 0) {
      gaps.push(`No canonical decision records found for: "${query}"`)
    }
  }

  const evidenceSummary = evidenceChain
    .slice(0, 5)
    .map((e: any, i) => `[${i + 1}] ${e.proposedSummary ?? e.rationale ?? 'No summary'} (${e.triggerType ?? 'unknown trigger'})`)
    .join('\n')

  let answer = 'No canonical records found for this query.'

  if (evidenceChain.length > 0) {
    const response = await client.messages.create({
      model: 'claude-sonnet-4-5',
      max_tokens: 512,
      system: 'Answer provenance queries using only provided evidence. Cite evidence by number. Do not speculate beyond the evidence. If no relevant evidence exists, say so explicitly.',
      messages: [{
        role: 'user',
        content: `Query: "${query}"\n\nEvidence:\n${evidenceSummary}\n\nAnswer in 2-4 sentences, citing evidence numbers.`
      }],
    })
    answer = response.content[0].type === 'text' ? response.content[0].text : answer
  }

  return {
    answer,
    evidenceChain,
    modesUsed,
    gaps,
    queryDate: intent.dateReference ?? undefined,
  }
}
```

- [ ] **Step 3: Write query API route**

Write `src/app/api/query/route.ts`:
```typescript
import { NextRequest, NextResponse } from 'next/server'
import { orchestrateQuery } from '@/lib/retrieval/orchestrator'

export async function POST(req: NextRequest) {
  const { query } = await req.json()
  if (!query?.trim()) {
    return NextResponse.json({ error: 'query is required' }, { status: 400 })
  }
  const result = await orchestrateQuery(query)
  return NextResponse.json(result)
}
```

- [ ] **Step 4: Commit**

```bash
git add src/lib/ai/intent-classifier.ts src/lib/retrieval/orchestrator.ts src/app/api/query/
git commit -m "feat: add NL query orchestrator with multi-mode retrieval"
```

---

## Phase 6: UI and Demo Data

### Task 14: App Shell and Navigation

**Files:**
- Create: `src/app/(app)/layout.tsx`
- Create: `src/app/(app)/timeline/page.tsx`

- [ ] **Step 1: Create app shell**

Write `src/app/(app)/layout.tsx`:
```typescript
import Link from 'next/link'

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b bg-card px-6 py-3 flex items-center gap-6">
        <span className="font-semibold text-sm">Provenance</span>
        <Link href="/timeline" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
          Timeline
        </Link>
        <Link href="/queue" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
          Queue
        </Link>
        <Link href="/query" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
          Query
        </Link>
      </nav>
      <main className="max-w-5xl mx-auto px-6 py-8">
        {children}
      </main>
    </div>
  )
}
```

- [ ] **Step 2: Create timeline page (data fetch)**

Write `src/app/(app)/timeline/page.tsx`:
```typescript
import { prisma } from '@/lib/db/client'
import { DecisionTimeline } from '@/components/timeline/DecisionTimeline'

export default async function TimelinePage() {
  const decisions = await prisma.decisionEvent.findMany({
    where: {
      lifecycleState: 'CANONICAL',
      epistemicState: { not: 'RETRACTED' },
    },
    include: { primaryArtifact: true },
    orderBy: { eventAt: 'desc' },
  })

  return (
    <div>
      <h1 className="text-xl font-semibold mb-6">Decision Timeline</h1>
      <DecisionTimeline decisions={decisions} />
    </div>
  )
}
```

- [ ] **Step 3: Commit**

```bash
git add src/app/\(app\)/
git commit -m "feat: add app shell and timeline page"
```

---

### Task 15: Decision Timeline and Detail Components

**Files:**
- Create: `src/components/timeline/DecisionTimeline.tsx`
- Create: `src/components/decisions/DecisionCard.tsx`
- Create: `src/components/decisions/EvidenceChain.tsx`
- Create: `src/app/(app)/decisions/[id]/page.tsx`

- [ ] **Step 1: Create DecisionCard**

Write `src/components/decisions/DecisionCard.tsx`:
```typescript
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import Link from 'next/link'

const TRIGGER_COLORS: Record<string, string> = {
  INCIDENT_DRIVEN: 'destructive',
  TELEMETRY_DRIVEN: 'default',
  DESIGN_AUTHORED: 'secondary',
  COMMUNITY_DRIVEN: 'outline',
  UNKNOWN: 'outline',
}

const EPISTEMIC_LABELS: Record<string, string> = {
  ACTIVE: '',
  CONTESTED: '⚠ Contested',
  SUPERSEDED: '↩ Superseded',
}

interface DecisionCardProps {
  id: string
  proposedSummary: string | null
  rationale: string | null
  triggerType: string | null
  epistemicState: string | null
  rationaleConfidence: string | null
  eventAt: Date | null
  affectedSystems: unknown
}

export function DecisionCard(props: DecisionCardProps) {
  const systems = Array.isArray(props.affectedSystems) ? props.affectedSystems as string[] : []
  const epistemicLabel = props.epistemicState ? EPISTEMIC_LABELS[props.epistemicState] ?? '' : ''

  return (
    <Link href={`/decisions/${props.id}`}>
      <Card className="hover:bg-accent/50 transition-colors cursor-pointer">
        <CardHeader className="pb-2">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm font-medium leading-snug">
              {props.proposedSummary ?? 'No summary'}
            </p>
            <div className="flex items-center gap-1.5 shrink-0">
              {epistemicLabel && (
                <span className="text-xs text-muted-foreground">{epistemicLabel}</span>
              )}
              {props.triggerType && (
                <Badge variant={TRIGGER_COLORS[props.triggerType] as any ?? 'outline'} className="text-xs">
                  {props.triggerType.replace('_', ' ').toLowerCase()}
                </Badge>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            {props.eventAt && (
              <span>{new Date(props.eventAt).toLocaleDateString()}</span>
            )}
            {systems.length > 0 && (
              <span>{systems.join(', ')}</span>
            )}
            {props.rationaleConfidence === 'UNKNOWN' && (
              <span className="text-amber-500">rationale unknown</span>
            )}
          </div>
          {props.rationale && (
            <p className="mt-2 text-xs text-muted-foreground line-clamp-2">{props.rationale}</p>
          )}
        </CardContent>
      </Card>
    </Link>
  )
}
```

- [ ] **Step 2: Create timeline component**

Write `src/components/timeline/DecisionTimeline.tsx`:
```typescript
import { DecisionCard } from '@/components/decisions/DecisionCard'

interface Decision {
  id: string
  proposedSummary: string | null
  rationale: string | null
  triggerType: string | null
  epistemicState: string | null
  rationaleConfidence: string | null
  eventAt: Date | null
  affectedSystems: unknown
}

export function DecisionTimeline({ decisions }: { decisions: Decision[] }) {
  if (decisions.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No canonical decisions yet. Ingest artifacts and confirm candidates to build provenance.
      </p>
    )
  }

  return (
    <div className="space-y-3">
      {decisions.map((d) => (
        <DecisionCard key={d.id} {...d} />
      ))}
    </div>
  )
}
```

- [ ] **Step 3: Create evidence chain component**

Write `src/components/decisions/EvidenceChain.tsx`:
```typescript
'use client'
import { useState } from 'react'
import { ChevronDown, ChevronRight, ExternalLink } from 'lucide-react'

interface ExtractionSpan {
  commentId: string | null
  start: number
  end: number
  quote: string | null
}

interface ExtractionMetadata {
  rationaleSpans?: ExtractionSpan[]
  triggerTypeSpans?: ExtractionSpan[]
  alternativesSpans?: ExtractionSpan[]
}

interface EvidenceChainProps {
  rationale: string | null
  rationaleConfidence: string | null
  triggerType: string | null
  alternativesConsidered: unknown
  extractionMetadata: unknown
  sourceUrl?: string | null
}

export function EvidenceChain(props: EvidenceChainProps) {
  const [showSpans, setShowSpans] = useState<Record<string, boolean>>({})
  const meta = props.extractionMetadata as ExtractionMetadata | null
  const alts = Array.isArray(props.alternativesConsidered)
    ? props.alternativesConsidered as Array<{ description: string; rejectedBecause: string }>
    : []

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Rationale
            {props.rationaleConfidence && (
              <span className="ml-2 normal-case font-normal">
                ({props.rationaleConfidence.toLowerCase()} confidence)
              </span>
            )}
          </span>
          {meta?.rationaleSpans && meta.rationaleSpans.length > 0 && (
            <button
              onClick={() => setShowSpans(s => ({ ...s, rationale: !s.rationale }))}
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              {showSpans.rationale ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              source quote
            </button>
          )}
        </div>
        <p className="text-sm">
          {props.rationale ?? (
            <span className="text-muted-foreground italic">
              Rationale unrecovered — marked as unknown
            </span>
          )}
        </p>
        {showSpans.rationale && meta?.rationaleSpans?.map((span, i) => (
          span.quote && (
            <blockquote key={i} className="mt-2 border-l-2 border-muted pl-3 text-xs text-muted-foreground italic">
              "{span.quote}"
              {span.commentId && <span className="ml-2 not-italic">{span.commentId}</span>}
            </blockquote>
          )
        ))}
      </div>

      {alts.length > 0 && (
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-1">
            Alternatives Considered
          </p>
          <ul className="space-y-1">
            {alts.map((alt, i) => (
              <li key={i} className="text-sm">
                <span className="line-through text-muted-foreground">{alt.description}</span>
                <span className="text-muted-foreground ml-2 text-xs">— {alt.rejectedBecause}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {props.sourceUrl && (
        <a
          href={props.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ExternalLink size={12} /> View source artifact
        </a>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Create decision detail page**

Write `src/app/(app)/decisions/[id]/page.tsx`:
```typescript
import { prisma } from '@/lib/db/client'
import { notFound } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import { EvidenceChain } from '@/components/decisions/EvidenceChain'

export default async function DecisionDetailPage({
  params,
}: {
  params: { id: string }
}) {
  const event = await prisma.decisionEvent.findUnique({
    where: { id: params.id },
    include: {
      primaryArtifact: true,
      outgoingEdges: { include: { targetEvent: true } },
      incomingEdges: { include: { sourceEvent: true } },
      stateTransitions: { orderBy: { createdAt: 'asc' } },
    },
  })

  if (!event) notFound()

  return (
    <div className="space-y-8">
      <div>
        <div className="flex items-center gap-3 mb-2">
          <Badge variant="outline">{event.lifecycleState}</Badge>
          {event.epistemicState && <Badge>{event.epistemicState}</Badge>}
          {event.triggerType && (
            <Badge variant="secondary">{event.triggerType.replace('_', ' ')}</Badge>
          )}
        </div>
        <h1 className="text-lg font-semibold">{event.proposedSummary ?? 'Decision'}</h1>
        {event.eventAt && (
          <p className="text-sm text-muted-foreground mt-1">
            {new Date(event.eventAt).toLocaleDateString('en-US', {
              year: 'numeric', month: 'long', day: 'numeric',
            })}
          </p>
        )}
      </div>

      <EvidenceChain
        rationale={event.rationale}
        rationaleConfidence={event.rationaleConfidence}
        triggerType={event.triggerType}
        alternativesConsidered={event.alternativesConsidered}
        extractionMetadata={event.extractionMetadata}
        sourceUrl={event.primaryArtifact?.sourceUrl}
      />

      {(event.incomingEdges.length > 0 || event.outgoingEdges.length > 0) && (
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">
            Lineage
          </p>
          <div className="space-y-2">
            {event.incomingEdges.map(e => (
              <div key={e.id} className="text-sm">
                <span className="text-muted-foreground">{e.edgeType}: </span>
                <a href={`/decisions/${e.sourceEventId}`} className="underline">
                  {e.sourceEvent.proposedSummary ?? e.sourceEventId}
                </a>
              </div>
            ))}
            {event.outgoingEdges.map(e => (
              <div key={e.id} className="text-sm">
                <span className="text-muted-foreground">{e.edgeType}: </span>
                <a href={`/decisions/${e.targetEventId}`} className="underline">
                  {e.targetEvent.proposedSummary ?? e.targetEventId}
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">
          State History
        </p>
        <div className="space-y-1">
          {event.stateTransitions.map(t => (
            <div key={t.id} className="text-xs text-muted-foreground">
              {new Date(t.createdAt).toLocaleString()} —{' '}
              {t.field}: {t.previousValue ?? '∅'} → {t.newValue}
              {t.actor && <span> by {t.actor}</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 5: Commit**

```bash
git add src/components/ src/app/\(app\)/decisions/
git commit -m "feat: add timeline, decision detail, and evidence chain UI"
```

---

### Task 16: Confirmation Queue and Query UI

**Files:**
- Create: `src/components/queue/ConfirmationQueue.tsx`
- Create: `src/app/(app)/queue/page.tsx`
- Create: `src/components/query/QueryInterface.tsx`
- Create: `src/app/(app)/query/page.tsx`

- [ ] **Step 1: Create confirmation queue**

Write `src/components/queue/ConfirmationQueue.tsx`:
```typescript
'use client'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

interface QueueItem {
  id: string
  proposedSummary: string | null
  triggerHint: string | null
  confidenceScore: number | null
  createdAt: Date
}

export function ConfirmationQueue({ items }: { items: QueueItem[] }) {
  const [processing, setProcessing] = useState<string | null>(null)
  const [done, setDone] = useState<Set<string>>(new Set())

  async function handleAction(id: string, action: 'confirm' | 'reject') {
    setProcessing(id)
    await fetch(`/api/decisions/${id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, actor: 'demo-user' }),
    })
    setDone(d => new Set([...d, id]))
    setProcessing(null)
  }

  const pending = items.filter(i => !done.has(i.id))

  if (pending.length === 0) {
    return <p className="text-sm text-muted-foreground">No pending candidates.</p>
  }

  return (
    <div className="space-y-3">
      {pending.map(item => (
        <Card key={item.id}>
          <CardHeader className="pb-2">
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-medium">{item.proposedSummary ?? 'No summary'}</p>
              <div className="flex items-center gap-1.5 shrink-0">
                {item.confidenceScore && (
                  <Badge variant="outline" className="text-xs">
                    {Math.round(item.confidenceScore * 100)}% signal
                  </Badge>
                )}
                {item.triggerHint && (
                  <Badge variant="secondary" className="text-xs">{item.triggerHint}</Badge>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <p className="text-xs text-muted-foreground mb-3">
              Detected {new Date(item.createdAt).toLocaleString()}
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => handleAction(item.id, 'confirm')}
                disabled={processing === item.id}
              >
                {processing === item.id ? 'Processing…' : 'Confirm'}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleAction(item.id, 'reject')}
                disabled={processing === item.id}
              >
                Reject
              </Button>
              <Button size="sm" variant="ghost" asChild>
                <a href={`/decisions/${item.id}`}>Review</a>
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
```

Write `src/app/(app)/queue/page.tsx`:
```typescript
import { prisma } from '@/lib/db/client'
import { ConfirmationQueue } from '@/components/queue/ConfirmationQueue'

export default async function QueuePage() {
  const items = await prisma.decisionEvent.findMany({
    where: { lifecycleState: 'RAW' },
    orderBy: { createdAt: 'desc' },
  })

  return (
    <div>
      <h1 className="text-xl font-semibold mb-2">Confirmation Queue</h1>
      <p className="text-sm text-muted-foreground mb-6">
        {items.length} candidate{items.length !== 1 ? 's' : ''} awaiting review
      </p>
      <ConfirmationQueue items={items} />
    </div>
  )
}
```

- [ ] **Step 2: Create query interface**

Write `src/components/query/QueryInterface.tsx`:
```typescript
'use client'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'

interface QueryResult {
  answer: string
  evidenceChain: Array<{ proposedSummary?: string; rationale?: string; triggerType?: string; epistemicState?: string; similarity?: number }>
  modesUsed: string[]
  gaps: string[]
  queryDate?: string
}

export function QueryInterface() {
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<QueryResult | null>(null)

  async function handleQuery() {
    if (!query.trim()) return
    setLoading(true)
    const res = await fetch('/api/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    })
    setResult(await res.json())
    setLoading(false)
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Textarea
          placeholder="Why was weapon damage reduced in Q1 2024? What context existed before the March incident?"
          value={query}
          onChange={e => setQuery(e.target.value)}
          rows={3}
          onKeyDown={e => { if (e.key === 'Enter' && e.metaKey) handleQuery() }}
        />
        <Button onClick={handleQuery} disabled={loading || !query.trim()}>
          {loading ? 'Querying…' : 'Query Provenance'}
        </Button>
      </div>

      {result && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            {result.modesUsed.map(m => (
              <Badge key={m} variant="outline" className="text-xs">{m.replace('_', ' ')}</Badge>
            ))}
            {result.queryDate && (
              <span className="text-xs text-muted-foreground">as of {result.queryDate}</span>
            )}
          </div>

          <Card>
            <CardContent className="pt-4">
              <p className="text-sm leading-relaxed">{result.answer}</p>
            </CardContent>
          </Card>

          {result.gaps.length > 0 && (
            <div className="space-y-1">
              {result.gaps.map((g, i) => (
                <p key={i} className="text-xs text-amber-600">⚠ {g}</p>
              ))}
            </div>
          )}

          {result.evidenceChain.length > 0 && (
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">
                Evidence Chain ({result.evidenceChain.length})
              </p>
              <div className="space-y-2">
                {result.evidenceChain.slice(0, 5).map((e, i) => (
                  <div key={i} className="text-xs border rounded p-2 space-y-1">
                    <p className="font-medium">[{i + 1}] {e.proposedSummary ?? 'No summary'}</p>
                    {e.rationale && <p className="text-muted-foreground">{e.rationale}</p>}
                    <div className="flex gap-1.5">
                      {e.triggerType && <Badge variant="secondary" className="text-xs">{e.triggerType}</Badge>}
                      {e.epistemicState && <Badge variant="outline" className="text-xs">{e.epistemicState}</Badge>}
                      {e.similarity != null && (
                        <span className="text-muted-foreground">{Math.round(e.similarity * 100)}% match</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
```

Write `src/app/(app)/query/page.tsx`:
```typescript
import { QueryInterface } from '@/components/query/QueryInterface'

export default function QueryPage() {
  return (
    <div>
      <h1 className="text-xl font-semibold mb-2">Provenance Query</h1>
      <p className="text-sm text-muted-foreground mb-6">
        Ask about why decisions were made, what context existed at a point in time, or trace the history of a system.
      </p>
      <QueryInterface />
    </div>
  )
}
```

- [ ] **Step 3: Commit**

```bash
git add src/components/queue/ src/components/query/ src/app/\(app\)/queue/ src/app/\(app\)/query/
git commit -m "feat: add confirmation queue and NL query UI"
```

---

### Task 17: Demo Seed Data

**Files:**
- Create: `prisma/seed.ts`

- [ ] **Step 1: Write seed script**

Write `prisma/seed.ts`:
```typescript
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  console.log('Seeding demo data...')

  await prisma.stateTransition.deleteMany()
  await prisma.confirmationAction.deleteMany()
  await prisma.lineageEdge.deleteMany()
  await prisma.decisionSource.deleteMany()
  await prisma.decisionEvent.deleteMany()
  await prisma.signalAssessment.deleteMany()
  await prisma.artifact.deleteMany()

  const weapons = await prisma.decisionEvent.create({
    data: {
      lifecycleState: 'CANONICAL',
      epistemicState: 'ACTIVE',
      eventAt: new Date('2024-01-15'),
      eventAtConfidence: 'high',
      triggerType: 'TELEMETRY_DRIVEN',
      proposedSummary: 'Reduced weapon damage by 15% to address TTK outliers in competitive modes',
      rationale: 'Telemetry showed TTK in the 95th percentile was 40% faster than median, creating frustrating experiences in ranked play. The team analyzed 3 weeks of data before acting.',
      rationaleConfidence: 'HIGH',
      affectedSystems: ['weapon_balance', 'ttk_calculation'],
      alternativesConsidered: [
        { description: 'Ammo capacity reduction', rejectedBecause: 'Too broad — affects all game modes equally' },
        { description: 'Range penalty', rejectedBecause: 'Outlier was close-range only; range penalty would nerf utility' },
      ],
      canonizedBy: 'demo-user',
      canonizedAt: new Date('2024-01-16'),
    },
  })

  const incident = await prisma.decisionEvent.create({
    data: {
      lifecycleState: 'CANONICAL',
      epistemicState: 'ACTIVE',
      eventAt: new Date('2024-03-12'),
      eventAtConfidence: 'high',
      triggerType: 'INCIDENT_DRIVEN',
      proposedSummary: 'Emergency rollback of economy multiplier after P0 inflation incident',
      rationale: 'A misconfigured economy multiplier (2.5x instead of 1.1x) shipped in patch 1.4.2, causing hyperinflation in the soft currency economy within 3 hours. Rollback was executed without design review given severity.',
      rationaleConfidence: 'HIGH',
      affectedSystems: ['economy', 'currency_balance', 'drop_rates'],
      alternativesConsidered: [
        { description: 'Per-account correction script', rejectedBecause: 'Would take 4+ hours to run safely at scale — unacceptable during active incident' },
      ],
      canonizedBy: 'demo-user',
      canonizedAt: new Date('2024-03-13'),
    },
  })

  const postIncidentEconomy = await prisma.decisionEvent.create({
    data: {
      lifecycleState: 'CANONICAL',
      epistemicState: 'ACTIVE',
      eventAt: new Date('2024-03-20'),
      eventAtConfidence: 'medium',
      triggerType: 'DESIGN_AUTHORED',
      proposedSummary: 'Re-tuned economy multiplier to 1.15x with new staging validation gate',
      rationale: 'Post-incident review recommended a lower multiplier (1.15x vs original 1.1x) as compensation for the disruption, plus a new mandatory staging validation step for all economy parameters.',
      rationaleConfidence: 'HIGH',
      affectedSystems: ['economy', 'currency_balance'],
      alternativesConsidered: [],
      canonizedBy: 'demo-user',
      canonizedAt: new Date('2024-03-21'),
    },
  })

  const unknownRationale = await prisma.decisionEvent.create({
    data: {
      lifecycleState: 'CANONICAL',
      epistemicState: 'ACTIVE',
      eventAt: new Date('2023-11-08'),
      eventAtConfidence: 'low',
      triggerType: 'UNKNOWN',
      proposedSummary: 'Respawn timer changed from 8s to 12s in competitive mode',
      rationale: null,
      rationaleConfidence: 'UNKNOWN',
      affectedSystems: ['respawn_system', 'competitive_balance'],
      alternativesConsidered: [],
      canonizedBy: 'demo-user',
      canonizedAt: new Date('2024-04-01'),
    },
  })

  const supersededOld = await prisma.decisionEvent.create({
    data: {
      lifecycleState: 'CANONICAL',
      epistemicState: 'SUPERSEDED',
      eventAt: new Date('2023-09-15'),
      eventAtConfidence: 'high',
      triggerType: 'DESIGN_AUTHORED',
      proposedSummary: 'Set base weapon damage at 45 for launch balance',
      rationale: 'Launch balance targeting median TTK of 0.8s based on playtesting feedback.',
      rationaleConfidence: 'MEDIUM',
      affectedSystems: ['weapon_balance'],
      alternativesConsidered: [],
      canonizedBy: 'demo-user',
      canonizedAt: new Date('2023-09-16'),
      supersededById: weapons.id,
      supersededAt: new Date('2024-01-15'),
    },
  })

  const candidate = await prisma.decisionEvent.create({
    data: {
      lifecycleState: 'RAW',
      eventAt: new Date('2024-04-28'),
      confidenceScore: 0.82,
      proposedSummary: 'Potential balance decision: adjusted matchmaking spread to reduce skill gap variance',
      triggerHint: 'telemetry_driven',
    },
  })

  await prisma.lineageEdge.createMany({
    data: [
      {
        sourceEventId: weapons.id,
        targetEventId: supersededOld.id,
        edgeType: 'supersedes',
        confidence: 1.0,
        confirmedBy: 'demo-user',
      },
      {
        sourceEventId: postIncidentEconomy.id,
        targetEventId: incident.id,
        edgeType: 'responds_to',
        confidence: 1.0,
        confirmedBy: 'demo-user',
      },
      {
        sourceEventId: incident.id,
        targetEventId: supersededOld.id,
        edgeType: 'precedes',
        confidence: 0.6,
      },
    ],
  })

  const transitions = [
    { event: weapons, states: ['CANONICAL'] },
    { event: incident, states: ['CANONICAL'] },
    { event: postIncidentEconomy, states: ['CANONICAL'] },
    { event: unknownRationale, states: ['CANONICAL'] },
    { event: supersededOld, states: ['CANONICAL', 'SUPERSEDED'] },
    { event: candidate, states: ['RAW'] },
  ]

  for (const { event, states } of transitions) {
    for (let i = 0; i < states.length; i++) {
      await prisma.stateTransition.create({
        data: {
          entityId: event.id,
          entityType: 'decision_event',
          decisionEventId: event.id,
          field: i === states.length - 1 && states[i] === 'SUPERSEDED'
            ? 'epistemic_state'
            : 'lifecycle_state',
          previousValue: i === 0 ? null : states[i - 1],
          newValue: states[i],
          actor: 'seed',
          createdAt: new Date(event.eventAt!.getTime() + i * 86400000),
        },
      })
    }
    if (states.includes('CANONICAL')) {
      await prisma.stateTransition.create({
        data: {
          entityId: event.id,
          entityType: 'decision_event',
          decisionEventId: event.id,
          field: 'epistemic_state',
          previousValue: null,
          newValue: event.epistemicState ?? 'ACTIVE',
          actor: 'seed',
          createdAt: new Date(event.eventAt!.getTime() + 86400000),
        },
      })
    }
  }

  console.log('Seed complete.')
  console.log(`  ${await prisma.decisionEvent.count()} decision events`)
  console.log(`  ${await prisma.lineageEdge.count()} lineage edges`)
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
```

- [ ] **Step 2: Add seed script to package.json**

In `package.json`, add to the `prisma` key (or add it):
```json
{
  "prisma": {
    "seed": "ts-node --compiler-options {\"module\":\"CommonJS\"} prisma/seed.ts"
  }
}
```

Install `ts-node`:
```bash
pnpm add -D ts-node
```

- [ ] **Step 3: Run seed**

```bash
npx prisma db seed
```

Expected: "Seed complete. 6 decision events, 3 lineage edges"

- [ ] **Step 4: Commit**

```bash
git add prisma/seed.ts package.json
git commit -m "feat: add demo seed data with realistic game studio scenario"
```

---

### Task 18: Demo Verification

- [ ] **Step 1: Start dev server and verify timeline**

```bash
pnpm dev
```

Open `http://localhost:3000/timeline`. Expected: 4 canonical decisions visible (superseded one may appear with label), ordered by date descending.

- [ ] **Step 2: Verify confirmation queue**

Open `http://localhost:3000/queue`. Expected: 1 candidate pending. Click "Confirm". Expected: spins, then candidate disappears from queue.

- [ ] **Step 3: Verify decision detail and evidence chain**

Click through to a canonical decision from the timeline. Expected: rationale text visible, evidence chain shown, state history visible.

- [ ] **Step 4: Verify "unknown rationale" display**

Navigate to the respawn timer decision (no rationale). Expected: italic "Rationale unrecovered — marked as unknown" message with amber "rationale unknown" badge.

- [ ] **Step 5: Verify NL query**

Open `http://localhost:3000/query`. Type: "Why was weapon damage reduced?" Expected: answer cites the January 2024 decision, evidence chain shows 1-2 related events.

Type: "What was the canonical understanding of weapon balance before March 2024?" Expected: temporal reconstruction returns the original launch balance decision (superseded), labeled correctly.

- [ ] **Step 6: Verify provenance gap**

Query: "What decisions were made about the audio system?" Expected: answer says no canonical records found, gap displayed in amber.

- [ ] **Step 7: Final commit**

```bash
git add -A
git commit -m "feat: complete MVP provenance system demo"
```

---

## What a Working MVP Demo Looks Like

A recruiter or technical reviewer running the demo should be able to:

1. **Open `/timeline`** and see 4-5 canonical decisions ordered chronologically, each with trigger type badge and rationale preview. One shows "rationale unknown" in amber.

2. **Open `/queue`** and see a pending candidate with signal confidence score. Click Confirm → watch it move through deep extraction → navigate to the newly created draft.

3. **Navigate to the weapon damage decision** and see: full rationale with "source quote" expandable, alternatives considered with rejection reasons, lineage edge to the superseded launch decision, state transition history.

4. **Run the query** "Why was weapon damage reduced?" and get a grounded 3-sentence answer citing evidence [1] with the decision ID, trigger type, and rationale confidence.

5. **Run a temporal query** "What was the canonical understanding of weapon balance before the March 2024 incident?" and get the January 2024 decision as the active canonical record, with the September 2023 decision shown as superseded.

6. **Query an unknown system** and see the explicit provenance gap response — not an empty result, but "No canonical decision records found for: 'audio system'".

---

## Plan Amendments — Architecture Review 2026-05-07

These amendments supersede or supplement individual task steps where there is a conflict. Subagent implementers must read this section before starting any task. The original task steps remain as implementation scaffolding, but these amendments are authoritative where they differ.

**Cross-task constraint (all tasks):** No convenience state mutations. `lifecycleState` and `epistemicState` fields on `DecisionEvent` must only be changed through `transitionLifecycle` / `transitionEpistemic`. This applies in seed scripts, test fixtures, and all route handlers without exception.

**Cross-task constraint (all tasks):** Enum names and canonical terminology from `docs/terminology.md` are frozen vocabulary. Do not introduce synonyms or alternate naming patterns anywhere in code, tests, or comments.

---

### Task 3 amendment — Core Types and State Machine

- The `ExtractionSpan` type must make `start` and `end` optional: `start?: number | null`, `end?: number | null`. The `quote` field is the primary stable reference and must be non-null for any span that has a `comment_id`.
- Add `eventAtSource: string | null` to `ExtractionResult` in `types.ts`.

---

### Task 5 amendment — Pre-Filter and Signal Detection

- Ensure `SignalAssessment` records are queryable alongside their `ConfirmationAction` outcome (via FK on `DecisionEvent`). This `(signal_score, confirmation_outcome)` pairing is the calibration dataset. Add a comment in the signal-detect implementation pointing to this.

---

### Task 6 amendment — Candidate Creation

After the candidate `DecisionEvent` is created, run a pgvector similarity check against existing non-REJECTED events:

```typescript
// After creating the candidate, check for possible duplicates
const similar = await semanticSearch(candidate.proposedSummary, 3)
const possibleDuplicates = similar
  .filter(r => r.similarity > 0.85 && r.id !== candidate.id)
  .map(r => ({ id: r.id, similarity: r.similarity, proposedSummary: r.proposedSummary }))

if (possibleDuplicates.length > 0) {
  await prisma.decisionEvent.update({
    where: { id: candidate.id },
    data: {
      extractionMetadata: {
        ...(candidate.extractionMetadata as object ?? {}),
        possibleDuplicateOf: possibleDuplicates,
      },
    },
  })
}
```

Note: `semanticSearch` requires embeddings to exist for existing events. In the early stages of deployment (few or no embeddings), this check returns no results and is effectively a no-op. That is correct behavior.

---

### Task 7 amendment — Deep Extraction

- The extraction prompt must ask for `eventAtSource` (a text description of where the `event_at` timestamp estimate came from) alongside `event_at` and `event_at_confidence`. Example values: `"comment timestamp on [comment-id]"`, `"ticket resolvedAt field"`, `"human estimate"`, `"unknown — inferred from overall context"`.
- Add `eventAtSource: string | null` to the `ExtractionResult` type (parallel to `eventAtConfidence`).
- The prompt must ask for `comment_id` and `quote` as primary span references; `start`/`end` offsets as optional secondary. Make this explicit in the prompt instruction.
- After extraction, store `eventAtSource` in the `DecisionEvent` record (new column from migration 20260507000002).

---

### Task 8 amendment — Confirmation API

Add a queue health endpoint:

```typescript
// GET /api/decisions/queue-health
// Returns: { pendingCount, oldestAgeInDays, trailingConfirmationRate14d }
```

- `pendingCount`: count of `DecisionEvent` records with `lifecycleState IN ('RAW', 'DRAFT')` and `manuallyProposed = false`
- `oldestAgeInDays`: days since `createdAt` of the oldest such record
- `trailingConfirmationRate14d`: count of `ConfirmationAction` records created in last 14 days / count of candidates surfaced (above surface_threshold) in last 14 days

---

### Task 9 amendment — Canonization API

Before canonizing a record, check for `possibleDuplicateOf` in `extractionMetadata`. If present and not dismissed, return a 409 with body:

```json
{
  "error": "possible_duplicate_not_dismissed",
  "message": "This record may be a duplicate of an existing decision. Review and dismiss the flag before canonizing.",
  "possibleDuplicateOf": [...]
}
```

Accept a `duplicateDismissed: true` flag in the request body to bypass this check. When `duplicateDismissed: true` is passed, log the dismissal in `ConfirmationAction` with `action: "duplicate_dismissed"`.

---

### Task 11 amendment — Lookup and Lineage Traversal

- **No lineage confidence decay scheduler.** Lineage confidence is static after edge creation.
- Static confidence values: 1.0 (human-confirmed), 0.7 (AI-inferred with supporting evidence), 0.4 (speculative floor).
- The `confidence >= 0.4` filter in the recursive CTE remains correct.
- Do not implement any time-based decay logic.

---

### Task 12 amendment — Temporal Reconstruction

**Critical: column names in raw SQL must use camelCase.** The Prisma schema for `StateTransition` uses camelCase field names without `@map` annotations. PostgreSQL column names are therefore `"entityId"`, `"entityType"`, `"newValue"`, `"previousValue"`, `"createdAt"` — not `entity_id`, `new_value`, `created_at`. All `$queryRaw` calls in temporal reconstruction SQL must quote these column names exactly. The `field` string values (`'lifecycle_state'`, `'epistemic_state'`) are data values stored in the `"field"` column — those are correct as written.

Example of correct raw SQL structure:
```sql
SELECT DISTINCT ON ("entityId") "entityId", "newValue", "createdAt"
FROM "StateTransition"
WHERE "entityId" = ${eventId}
  AND "entityType" = 'decision_event'
  AND "field" = 'epistemic_state'
  AND "createdAt" <= ${queryDate}
ORDER BY "entityId", "createdAt" DESC
```

The `TemporalReconstructionResult` type must include per-result uncertainty fields:

```typescript
export interface TemporalReconstructionResult {
  id: string
  proposedSummary: string
  eventAt: Date | null
  eventAtConfidence: string | null
  eventAtSource: string | null       // new field
  epistemicStateAsOf: EpistemicState
  lifecycleState: LifecycleState
  rationaleConfidence: RationaleConfidence | null
  triggerType: TriggerType | null
}
```

The reconstruction response text must note when low-confidence events are present: "Results include decisions with approximate timestamps. Dates marked as approximate may be off by weeks."

Events with `event_at_confidence: 'low'` must be included in results and labeled in the response — not silently dropped.

---

### Task 13 amendment — NL Query Orchestrator and API

**Addition 1 — Rule-based temporal language detection (runs before LLM classifier):**

```typescript
const TEMPORAL_PATTERNS = [
  /\b(before|after|as of|during|prior to|at the time of)\b/i,
  /\b(what did we believe|what existed|what was the canonical|what context)\b/i,
  /\b(in [a-z]+ \d{4}|q[1-4] \d{4}|\d{4}-\d{2}-\d{2})\b/i,
  /\b(last week|last month|before the incident|before patch|before version)\b/i,
]

export function detectTemporalLanguage(query: string): boolean {
  return TEMPORAL_PATTERNS.some(p => p.test(query))
}
```

If `detectTemporalLanguage(query)` returns true, `TEMPORAL_RECONSTRUCTION` is included in the query plan unconditionally.

**Addition 2 — Classifier confidence disclosure:**

Add `classifierConfidence: number` to the intent classification output schema. If `classifierConfidence < 0.70`, append an ambiguity disclosure to the response:

```
"I interpreted this as a [intentType] query. If you were asking about historical state at a specific date, try rephrasing as: 'What was the canonical understanding of [topic] before [date]?'"
```

**Addition 3 — Admin signal stats endpoint (dev-only):**

```typescript
// GET /api/admin/signal-stats
// Returns confirmation rate by signal score bucket
// Only active when NODE_ENV !== 'production'
```

Returns:
```json
{
  "buckets": [
    { "range": "0.50-0.60", "total": 5, "confirmed": 1, "rejected": 2, "pending": 2 },
    { "range": "0.60-0.70", "total": 8, "confirmed": 3, "rejected": 4, "pending": 1 },
    { "range": "0.70-0.80", "total": 12, "confirmed": 9, "rejected": 2, "pending": 1 },
    { "range": "0.80-1.00", "total": 6, "confirmed": 6, "rejected": 0, "pending": 0 }
  ]
}
```

---

### Task 14 amendment — App Shell and Navigation

Add a persistent queue health indicator to the nav layout:

```tsx
// Fetches /api/decisions/queue-health on each page load
// Renders: "5 candidates · oldest 21 days" in amber if oldestAgeInDays >= 5
// Renders: "5 candidates · oldest 21 days" in red if oldestAgeInDays >= 14
// Renders: "N candidates" in muted text if all healthy
// Links to /queue on click
```

The indicator should be visible on every page in the nav bar — not just on the queue page.

---

### Task 15 amendment — Decision Timeline and Detail Components

**Confidence labels (replace raw enum display):**

| `rationaleConfidence` value | UI label |
|---|---|
| `HIGH` | Well-documented |
| `MEDIUM` | Partially documented |
| `LOW` | Weakly documented |
| `UNKNOWN` | Reasoning lost |
| null | Not yet set |

Primary label is shown inline. An expandable "show confidence detail" section reveals all relevant dimensions (signal confidence, rationale confidence, temporal confidence, event_at_source).

**Possible-duplicate warning:**

If `extractionMetadata.possibleDuplicateOf` is populated, render a warning card above the decision fields:

```
⚠ This record may overlap with: "[proposedSummary of possible duplicate]"
[View possible duplicate] [Dismiss flag]
```

**Evidence chain / "show source quote":**

Renders the `quote` field from the extraction span. Does NOT attempt to reconstruct highlight from character offsets. For spans with `quote: null`, displays: "Interpreted from overall discussion context — no specific passage identified."

---

### Task 16 amendment — Confirmation Queue and Query UI

**Queue health indicator on queue page:**

Show queue age per candidate (e.g., "21 days ago") prominently — not buried in the timestamp.

**Bulk dismissal:**

Add "Dismiss with reason" to each candidate in addition to Confirm/Reject/Needs Edit. Reason is required (dropdown, not free text): `["Not a decision-worthy discussion", "Already documented elsewhere", "Out of scope"]`.

Bulk dismiss transitions candidate to `lifecycleState: REJECTED` via `transitionLifecycle` — not by direct write.

Creates `ConfirmationAction` with `action: "bulk_dismissed"` and the selected reason in `notes`.

**Signal confidence as triage indicator:**

Show signal confidence (from `SignalAssessment`) as the primary confidence indicator in the confirmation queue. Rationale confidence is not set at this stage and must not be shown.

---

### Task 17 amendment — Demo Seed Data

The seed must produce a realistic 30-day studio history, not just technically varied data:

- **Timeline span:** decisions with `event_at` spread across the past 90 days (not all clustered at one point)
- **Coverage:** 3–4 distinct game systems (weapon balance, economy, progression, matchmaking)
- **eventAtSource:** every canonical decision must have a populated `eventAtSource` value
- **Temporal uncertainty demo:** at least one decision with `event_at_confidence: 'LOW'` and a realistic `event_at_source: "unknown — inferred from context"`
- **Stale candidate:** one RAW candidate with `createdAt` set >14 days ago — triggers queue health warning in demo
- **Provenance gaps:** at least 2 game systems with no canonical records (for gap disclosure demo)
- **Supersession chain:** at least one pair where decision B supersedes decision A, both for the same system, with `event_at` spaced at least 30 days apart
- **Possible-duplicate flag:** one candidate with `extractionMetadata.possibleDuplicateOf` populated (to demonstrate the warning UI)
- Seed commit message: `feat: add demo seed data — realistic 30-day studio history`

---

### Task 18 amendment — Demo Verification

Add these verification steps:

**Empty-state verification (add as Step 1, renumber existing steps):**
- Temporarily drop seed data and reload timeline — verify empty state shows coverage gap prompts per system, not a blank screen
- Verify confirmation queue empty state shows "Checking for new candidates" with last ingestion timestamp
- Re-seed before continuing

**Queue health verification (add as new step after queue verification):**
- Verify queue health indicator in nav shows amber warning (stale candidate in seed data)
- Click indicator → navigates to /queue
- Verify stale candidate shows "21+ days ago" age prominently

**eventAtSource display (add as new step):**
- Navigate to decision with `event_at_confidence: LOW`
- Expand confidence detail — verify `event_at_source` value is visible
- Verify timestamp is labeled "Approximate date" in the UI

**Cold-start demo scenario (add at end):**
Run through: open empty-state timeline → query interface → receive gap disclosure → click "Propose a decision" → manual proposal flow → first canonical record appears on timeline.

This demonstrates: retroactive extraction, human canonization, provenance integrity, temporal reconstruction, evidence chain surfacing, and gap disclosure — the core architectural thesis.
