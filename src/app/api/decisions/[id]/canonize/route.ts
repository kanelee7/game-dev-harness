import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db/client'
import { transitionLifecycle, transitionEpistemic } from '@/lib/state-machine'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    // Step 1 — Parse body (with JSON error guard)
    let body: Record<string, unknown>
    try {
      body = await req.json() as Record<string, unknown>
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
    }
    const actor: string = (body.actor as string | undefined) ?? 'demo-user'
    const supersededEventId = body.supersededEventId as string | undefined
    const duplicateDismissed = body.duplicateDismissed === true

    // TODO: Future revision flows may require a canonization-time semantic snapshot
    // (immutable copy of rationale, triggerType, affectedSystems, extractionMetadata)
    // to support point-in-time reconstruction without relying on StateTransition history.
    // MVP stores current canonical state only — revisions will overwrite fields in place.

    // Step 2 — Fetch event
    const event = await prisma.decisionEvent.findUnique({ where: { id } })
    if (!event) {
      return NextResponse.json({ error: 'Decision event not found' }, { status: 404 })
    }

    // Step 3 — Lifecycle gate
    if (event.lifecycleState !== 'REVIEWED') {
      return NextResponse.json(
        { error: 'Decision must be in REVIEWED state to canonize', lifecycleState: event.lifecycleState },
        { status: 409 }
      )
    }

    // Step 3.5 — Pre-validate superseded event (before any writes)
    let supersededEventRecord: { epistemicState: string | null } | null = null
    if (supersededEventId) {
      supersededEventRecord = await prisma.decisionEvent.findUnique({
        where: { id: supersededEventId },
        select: { epistemicState: true },
      })
      if (!supersededEventRecord) {
        return NextResponse.json(
          { error: 'Superseded event not found', supersededEventId },
          { status: 400 }
        )
      }
      const allowedFromStates = ['ACTIVE', 'CONTESTED']
      if (!allowedFromStates.includes(supersededEventRecord.epistemicState ?? '')) {
        return NextResponse.json(
          {
            error: 'Superseded event cannot be superseded',
            reason: `epistemicState is ${supersededEventRecord.epistemicState ?? 'null'} — only ACTIVE or CONTESTED records can be superseded`,
            supersededEventId,
          },
          { status: 409 }
        )
      }
    }

    // Step 4 — possibleDuplicateOf check
    const extractionMetadata = event.extractionMetadata as Record<string, unknown> | null
    const possibleDuplicateOf = extractionMetadata?.possibleDuplicateOf
    const hasDuplicates = Array.isArray(possibleDuplicateOf) && possibleDuplicateOf.length > 0

    if (hasDuplicates && !duplicateDismissed) {
      return NextResponse.json(
        {
          error: 'possible_duplicate_not_dismissed',
          message: 'This record may be a duplicate of an existing decision. Review and dismiss the flag before canonizing.',
          possibleDuplicateOf,
        },
        { status: 409 }
      )
    }

    // If dismissing duplicates, create audit record BEFORE lifecycle transition
    if (duplicateDismissed && hasDuplicates) {
      await prisma.confirmationAction.create({
        data: {
          action: 'duplicate_dismissed',
          actor,
          decisionEventId: id,
        },
      })
    }

    // Step 5 — Lifecycle transition
    await transitionLifecycle(id, 'CANONICAL', actor, 'canonized by user')

    // Step 6 — Epistemic bootstrap (atomic)
    // Cannot use transitionEpistemic for null → ACTIVE: the state machine defaults
    // null → ACTIVE for the from-state, then canTransitionEpistemic('ACTIVE', 'ACTIVE') returns false.
    await prisma.$transaction([
      prisma.decisionEvent.update({
        where: { id },
        data: { epistemicState: 'ACTIVE', canonizedBy: actor, canonizedAt: new Date() },
      }),
      prisma.stateTransition.create({
        data: {
          entityId: id,
          entityType: 'decision_event',
          decisionEventId: id,
          field: 'epistemic_state',
          previousValue: null,
          newValue: 'ACTIVE',
          actor,
          reason: 'initial canonical state',
        },
      }),
    ])

    // Step 7 — Supersession (if supersededEventId provided)
    if (supersededEventId) {
      await transitionEpistemic(supersededEventId, 'SUPERSEDED', actor, `superseded by ${id}`)

      await prisma.$transaction([
        prisma.decisionEvent.update({
          where: { id: supersededEventId },
          data: { supersededById: id, supersededAt: new Date() },
        }),
        prisma.lineageEdge.create({
          data: {
            sourceEventId: id,
            targetEventId: supersededEventId,
            edgeType: 'supersedes',
            confidence: 1.0,
            confirmedBy: actor,
          },
        }),
      ])
    }

    // Step 8 — Embedding (non-fatal)
    const summary = event.proposedSummary ?? ''
    if (summary) {
      try {
        const { generateEmbedding } = await import('@/lib/ai/embeddings')
        const embedding = await generateEmbedding(summary)
        await prisma.$executeRaw`
          UPDATE "DecisionEvent"
          SET embedding = ${`[${embedding.join(',')}]`}::vector, "embeddingUpdatedAt" = NOW()
          WHERE id = ${id}
            AND "lifecycleState" = 'CANONICAL'
            AND "epistemicState" IN ('ACTIVE', 'CONTESTED')
        `
      } catch {
        // embedding failure is non-fatal — record exists as canonical without duplicate-detection coverage
      }
    }

    // Step 9 — Return full event
    const updated = await prisma.decisionEvent.findUniqueOrThrow({ where: { id } })
    return NextResponse.json({ status: 'canonical', event: updated })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
