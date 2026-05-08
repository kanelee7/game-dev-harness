import { prisma } from '@/lib/db/client'
import { generateEmbedding } from '@/lib/ai/embeddings'

export interface SemanticResult {
  id: string
  proposedSummary: string | null
  similarity: number
}

export async function findPossibleDuplicates(text: string, limit: number): Promise<SemanticResult[]> {
  // Early-deploy no-op: if no events have embeddings, return immediately
  const embeddedCount = await prisma.decisionEvent.count({
    where: { embeddingUpdatedAt: { not: null } },
  })
  if (embeddedCount === 0) return []

  const embedding = await generateEmbedding(text)
  const vector = `[${embedding.join(',')}]`

  const results = await prisma.$queryRaw<SemanticResult[]>`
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
