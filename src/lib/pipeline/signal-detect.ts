import { prisma } from '@/lib/db/client'
import { passesPreFilter } from './prefilter'
import { classifySignals, MODEL_VERSION, getPromptHash } from '@/lib/ai/signal-classifier'
import type { ParsedTicketContent } from '@/lib/types'

const SURFACE_THRESHOLD = Number(process.env.SURFACE_THRESHOLD ?? 0.70)
const STORE_THRESHOLD = Number(process.env.STORE_THRESHOLD ?? 0.50)

if (isNaN(SURFACE_THRESHOLD) || isNaN(STORE_THRESHOLD)) {
  throw new Error('signal-detect: SURFACE_THRESHOLD and STORE_THRESHOLD must be numeric')
}

export interface SignalDetectResult {
  passed: boolean
  reason: 'pre-filter' | 'below-threshold' | 'ok'
  signalScore?: number
  assessmentId?: string
  shouldSurface?: boolean
  proposedSummary?: string
  triggerHint?: string
}

// Calibration dataset: SignalAssessment.signalScore paired with ConfirmationAction.action.
// Join path: SignalAssessment.artifactId → Artifact.primaryDecisions → DecisionEvent.id
//            → ConfirmationAction.decisionEventId
// This (score, outcome) pairing is queryable via /api/admin/signal-stats (Task 8).
export async function detectSignals(artifactId: string): Promise<SignalDetectResult> {
  const artifact = await prisma.artifact.findUniqueOrThrow({ where: { id: artifactId } })

  const content = artifact.parsedContent as unknown as ParsedTicketContent

  if (!passesPreFilter(content)) {
    return { passed: false, reason: 'pre-filter' }
  }

  const { result, modelUsed } = await classifySignals(content)

  const assessment = await prisma.signalAssessment.create({
    data: {
      artifactId,
      signalScore: result.signalScore,
      detectedSignals: result.detectedSignals,
      signalExplanation: result.signalExplanation,
      modelVersion: modelUsed,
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
    proposedSummary: result.proposedSummary,
    triggerHint: result.triggerHint,
  }
}
