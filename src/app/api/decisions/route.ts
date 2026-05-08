import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db/client'
import { LifecycleState } from '@prisma/client'

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url)
    const states = url.searchParams.getAll('state') as LifecycleState[]
    const limit = Math.min(Number(url.searchParams.get('limit') ?? 50), 200)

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
