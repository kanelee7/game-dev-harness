import { prisma } from '@/lib/db/client'
import { extractDecision, EXTRACTION_MODEL_VERSION, getExtractionPromptHash } from '@/lib/ai/extractor'
import { transitionLifecycle } from '@/lib/state-machine'
import type { ParsedTicketContent } from '@/lib/types'

export async function runDeepExtraction(decisionEventId: string, actor: string): Promise<void> {
  const event = await prisma.decisionEvent.findUniqueOrThrow({
    where: { id: decisionEventId },
    include: { primaryArtifact: true },
  })

  if (!event.primaryArtifact) {
    throw new Error(`runDeepExtraction: no primary artifact for decision event ${decisionEventId}`)
  }

  const content = event.primaryArtifact.parsedContent as unknown as ParsedTicketContent
  const artifactId = event.primaryArtifact.id

  const extracted = await extractDecision(content)
  const promptHash = getExtractionPromptHash(content)

  // Backfill artifactId into all span objects (extractor sets '' as placeholder)
  const backfill = (spans: typeof extracted.extractionMetadata.rationaleSpans) =>
    spans.map(s => ({ ...s, artifactId }))

  const extractionMetadata: Record<string, unknown> = {
    promptHash,
    rationaleSpans: backfill(extracted.extractionMetadata.rationaleSpans),
    triggerTypeSpans: backfill(extracted.extractionMetadata.triggerTypeSpans),
    alternativesSpans: backfill(extracted.extractionMetadata.alternativesSpans),
    affectedSystemsSpans: backfill(extracted.extractionMetadata.affectedSystemsSpans),
  }

  // Preserve possibleDuplicateOf from Task 6 candidate creation if present
  if (event.extractionMetadata != null) {
    const existing = event.extractionMetadata as Record<string, unknown>
    if ('possibleDuplicateOf' in existing) {
      extractionMetadata['possibleDuplicateOf'] = existing['possibleDuplicateOf']
    }
  }

  await prisma.decisionEvent.update({
    where: { id: decisionEventId },
    data: {
      triggerType: extracted.triggerType,
      rationale: extracted.rationale,
      rationaleConfidence: extracted.rationaleConfidence,
      affectedSystems: extracted.affectedSystems,
      alternativesConsidered: extracted.alternativesConsidered as object[],
      eventAt: extracted.eventAt ? new Date(extracted.eventAt) : undefined,
      eventAtConfidence: extracted.eventAtConfidence,
      eventAtSource: extracted.eventAtSource,
      extractionMetadata: extractionMetadata as object,
      extractionModelVersion: EXTRACTION_MODEL_VERSION,
      confirmedBy: actor,
      confirmedAt: new Date(),
    },
  })

  await transitionLifecycle(decisionEventId, 'DRAFT', actor, 'deep extraction completed')
}
