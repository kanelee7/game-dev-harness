import { prisma } from '@/lib/db/client'
import { generateEmbedding } from '@/lib/ai/embeddings'
import type { TriggerType, EpistemicState } from '@prisma/client'

export interface SemanticResult {
  id: string
  proposedSummary: string | null
  similarity: number
}

export async function findPossibleDuplicates(text: string, limit: number, excludeId?: string): Promise<SemanticResult[]> {
  // Early-deploy no-op: if no events have embeddings, return immediately
  const embeddedCount = await prisma.decisionEvent.count({
    where: { embeddingUpdatedAt: { not: null } },
  })
  if (embeddedCount === 0) return []

  const embedding = await generateEmbedding(text)
  const vector = `[${embedding.join(',')}]`

  const results = excludeId
    ? await prisma.$queryRaw<SemanticResult[]>`
        SELECT
          id,
          "proposedSummary",
          1 - (embedding <=> ${vector}::vector) as similarity
        FROM "DecisionEvent"
        WHERE "lifecycleState" != 'REJECTED'
          AND "embeddingUpdatedAt" IS NOT NULL
          AND id != ${excludeId}
        ORDER BY embedding <=> ${vector}::vector
        LIMIT ${limit}
      `
    : await prisma.$queryRaw<SemanticResult[]>`
        SELECT
          id,
          "proposedSummary",
          1 - (embedding <=> ${vector}::vector) as similarity
        FROM "DecisionEvent"
        WHERE "lifecycleState" != 'REJECTED'
          AND "embeddingUpdatedAt" IS NOT NULL
        ORDER BY embedding <=> ${vector}::vector
        LIMIT ${limit}
      `
  return results
}

export interface SemanticSearchResult {
  id: string
  proposedSummary: string | null
  rationale: string | null
  triggerType: TriggerType | null
  epistemicState: EpistemicState | null
  eventAt: Date | null
  similarity: number
}

export async function semanticSearch(
  query: string,
  limit = 5
): Promise<SemanticSearchResult[]> {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)))

  // Early-exit: avoid OpenAI API call if no canonical embeddings exist
  const embeddedCount = await prisma.decisionEvent.count({
    where: {
      lifecycleState: 'CANONICAL',
      embeddingUpdatedAt: { not: null },
    },
  })
  if (embeddedCount === 0) return []

  const embedding = await generateEmbedding(query)
  const vector = `[${embedding.join(',')}]`

  // SUPERSEDED, ACTIVE, and CONTESTED results are included intentionally —
  // historical provenance must remain distinguishable from ACTIVE records,
  // not silently suppressed. Callers are responsible for surfacing
  // epistemicState to users.
  const results = await prisma.$queryRaw<SemanticSearchResult[]>`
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
      AND "epistemicState" IN ('ACTIVE', 'CONTESTED', 'SUPERSEDED')
      AND "embeddingUpdatedAt" IS NOT NULL
    ORDER BY embedding <=> ${vector}::vector
    LIMIT ${safeLimit}
  `

  return results
}
