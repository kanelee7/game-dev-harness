import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db/client'

const VALID_EDGE_TYPES = ['precedes', 'supersedes', 'responds_to'] as const
type EdgeType = typeof VALID_EDGE_TYPES[number]

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const [outgoing, incoming] = await Promise.all([
      prisma.lineageEdge.findMany({
        where: { sourceEventId: id },
        include: { targetEvent: true },
      }),
      prisma.lineageEdge.findMany({
        where: { targetEventId: id },
        include: { sourceEvent: true },
      }),
    ])
    return NextResponse.json({ outgoing, incoming })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    let body: Record<string, unknown>
    try {
      body = await req.json() as Record<string, unknown>
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
    }

    const targetEventId = body.targetEventId as string | undefined
    const edgeType = body.edgeType as string | undefined
    const actor: string = (body.actor as string | undefined) ?? 'demo-user'

    if (!targetEventId) {
      return NextResponse.json({ error: 'targetEventId is required' }, { status: 400 })
    }

    if (!edgeType || !VALID_EDGE_TYPES.includes(edgeType as EdgeType)) {
      return NextResponse.json(
        { error: `edgeType must be one of: ${VALID_EDGE_TYPES.join(', ')}` },
        { status: 400 }
      )
    }

    if (targetEventId === id) {
      return NextResponse.json({ error: 'Self-referential lineage edges are not permitted' }, { status: 400 })
    }

    const sourceEvent = await prisma.decisionEvent.findUnique({ where: { id } })
    if (!sourceEvent) {
      return NextResponse.json({ error: 'Source event not found' }, { status: 404 })
    }

    const targetEvent = await prisma.decisionEvent.findUnique({ where: { id: targetEventId } })
    if (!targetEvent) {
      return NextResponse.json({ error: 'Target event not found' }, { status: 404 })
    }

    const edge = await prisma.lineageEdge.create({
      data: {
        sourceEventId: id,
        targetEventId,
        edgeType,
        confidence: 1.0,
        confirmedBy: actor,
      },
    })

    return NextResponse.json(edge, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
