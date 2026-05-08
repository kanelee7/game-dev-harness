import { prisma } from '@/lib/db/client'
import { detectSignals } from './signal-detect'
import { findPossibleDuplicates } from '@/lib/retrieval/semantic'
import type { ParsedTicketContent, PossibleDuplicate } from '@/lib/types'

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
  const content = artifact.parsedContent as unknown as ParsedTicketContent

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
        proposedSummary: detection.proposedSummary ?? null,
        triggerHint: detection.triggerHint ?? null,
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

  // Duplicate check (no-op when no embeddings exist in DB)
  if (detection.proposedSummary) {
    const similar = await findPossibleDuplicates(detection.proposedSummary, 3)
    const possibleDuplicates: PossibleDuplicate[] = similar
      .filter(r => r.similarity > 0.85 && r.id !== event.id)
      .map(r => ({ id: r.id, similarity: r.similarity, proposedSummary: r.proposedSummary ?? '' }))

    if (possibleDuplicates.length > 0) {
      await prisma.decisionEvent.update({
        where: { id: event.id },
        data: {
          extractionMetadata: {
            ...(event.extractionMetadata != null
              ? (event.extractionMetadata as Record<string, unknown>)
              : {}),
            possibleDuplicateOf: possibleDuplicates,
          },
        },
      })
    }
  }

  return {
    status: 'candidate_created',
    reason: 'signal detected',
    decisionEventId: event.id,
    signalScore: detection.signalScore,
    shouldSurface: true,
  }
}
