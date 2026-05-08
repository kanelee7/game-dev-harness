import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db/client'
import { LifecycleState } from '@prisma/client'

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url)

    const VALID_LIFECYCLE_STATES = new Set<string>(['RAW', 'DRAFT', 'REVIEWED', 'CANONICAL', 'ARCHIVED', 'REJECTED'])
    const rawStates = url.searchParams.getAll('state')
    const invalidStates = rawStates.filter(s => !VALID_LIFECYCLE_STATES.has(s))
    if (invalidStates.length > 0) {
      return NextResponse.json(
        { error: `Invalid state values: ${invalidStates.join(', ')}` },
        { status: 400 }
      )
    }
    const states = rawStates as LifecycleState[]

    const rawLimit = url.searchParams.get('limit')
    const parsedLimit = rawLimit !== null ? parseInt(rawLimit, 10) : 50
    const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 200) : 50

    const decisions = await prisma.decisionEvent.findMany({
      where: states.length > 0 ? { lifecycleState: { in: states } } : {},
      include: { primaryArtifact: true },
      orderBy: { createdAt: 'desc' },
      take: limit,
    })

    return NextResponse.json(decisions)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
