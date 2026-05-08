import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db/client'

export async function GET() {
  try {
    const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000)

    // Pending candidates: RAW or DRAFT, pipeline-created (not manually proposed)
    const pending = await prisma.decisionEvent.findMany({
      where: {
        lifecycleState: { in: ['RAW', 'DRAFT'] },
        manuallyProposed: false,
      },
      select: { createdAt: true },
      orderBy: { createdAt: 'asc' },
    })

    const pendingCount = pending.length
    const oldestAgeInDays = pendingCount > 0
      ? Math.floor((Date.now() - pending[0].createdAt.getTime()) / 86_400_000)
      : null

    // Trailing confirmation rate: human decisions / surfaced candidates in last 14 days.
    // DecisionEvent rows are only created when signalScore >= SURFACE_THRESHOLD,
    // so their count approximates surfaced candidates. This is an approximation —
    // precise calibration requires joining SignalAssessment.signalScore against
    // the SURFACE_THRESHOLD env var value at time of assessment.
    const [recentActions, recentCandidates] = await Promise.all([
      prisma.confirmationAction.count({
        where: {
          createdAt: { gte: fourteenDaysAgo },
          action: { in: ['confirm', 'reject'] },
        },
      }),
      prisma.decisionEvent.count({
        where: {
          createdAt: { gte: fourteenDaysAgo },
          manuallyProposed: false,
        },
      }),
    ])

    const trailingConfirmationRate14d = recentCandidates > 0
      ? recentActions / recentCandidates
      : null

    return NextResponse.json({ pendingCount, oldestAgeInDays, trailingConfirmationRate14d })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
