import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db/client'

// Allowed editable fields for PATCH (provisional draft fields from AI extraction)
const EDITABLE_FIELDS = [
  'rationale',
  'rationaleConfidence',
  'triggerType',
  'affectedSystems',
  'alternativesConsidered',
  'eventAt',
] as const
type EditableField = typeof EDITABLE_FIELDS[number]

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const event = await prisma.decisionEvent.findUnique({
      where: { id },
      include: {
        primaryArtifact: true,
        sources: { include: { artifact: true } },
        confirmations: true,
        stateTransitions: { orderBy: { createdAt: 'asc' } },
        outgoingEdges: true,
        incomingEdges: true,
      },
    })

    if (!event) {
      return NextResponse.json({ error: 'Decision event not found' }, { status: 404 })
    }

    return NextResponse.json(event)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function PATCH(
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

    // Step 1: Fetch current event to get lifecycleState
    const current = await prisma.decisionEvent.findUnique({
      where: { id },
    })

    if (!current) {
      return NextResponse.json({ error: 'Decision event not found' }, { status: 404 })
    }

    const { lifecycleState } = current

    // Step 2: Lifecycle gate
    if (lifecycleState === 'CANONICAL') {
      return NextResponse.json(
        { error: 'Cannot edit a canonical record through this endpoint. Use the revision workflow.' },
        { status: 409 }
      )
    }

    if (lifecycleState === 'RAW' || lifecycleState === 'REJECTED' || lifecycleState === 'ARCHIVED') {
      return NextResponse.json(
        { error: 'Record is not in an editable state', lifecycleState },
        { status: 400 }
      )
    }

    if (body.action === 'mark_reviewed') {
      if (lifecycleState !== 'DRAFT') {
        return NextResponse.json(
          { error: 'mark_reviewed requires DRAFT state', lifecycleState },
          { status: 409 }
        )
      }
      const { transitionLifecycle } = await import('@/lib/state-machine')
      const actor: string = (body.actor as string | undefined) ?? 'demo-user'
      await transitionLifecycle(id, 'REVIEWED', actor, 'marked as reviewed')
      const updated = await prisma.decisionEvent.findUniqueOrThrow({ where: { id } })
      return NextResponse.json(updated)
    }

    // Build the update data from allowed editable fields only
    const updateData: Partial<Record<EditableField, unknown>> = {}
    for (const field of EDITABLE_FIELDS) {
      if (field in body) {
        updateData[field] = body[field]
      }
    }

    if (lifecycleState === 'DRAFT') {
      // Step 4: DRAFT — apply update directly (fields are provisional from AI extraction)
      // No StateTransition needed for draft edits
      const updated = await prisma.decisionEvent.update({
        where: { id },
        data: updateData as Parameters<typeof prisma.decisionEvent.update>[0]['data'],
      })
      return NextResponse.json(updated)
    }

    // Step 5: REVIEWED — apply update AND create StateTransition rows for each changed field
    const actor = (body.actor as string | undefined) ?? 'demo-user'

    // Determine which fields actually changed
    type ChangedEntry = { field: string; prev: unknown; next: unknown }
    const changedFields: ChangedEntry[] = []
    for (const field of EDITABLE_FIELDS) {
      if (!(field in body)) continue
      const currentValue = current[field as keyof typeof current]
      const newValue = body[field]
      // Compare by JSON serialization to handle objects/arrays
      if (JSON.stringify(currentValue) !== JSON.stringify(newValue)) {
        changedFields.push({ field, prev: currentValue, next: newValue })
      }
    }

    // Run update and all StateTransition creates in a single transaction
    const stateTransitionCreates = changedFields.map(({ field, prev, next }) =>
      prisma.stateTransition.create({
        data: {
          entityId: id,
          entityType: 'decision_event',
          decisionEventId: id,
          field,
          previousValue: JSON.stringify(prev),
          newValue: JSON.stringify(next),
          actor,
          // TODO: field-level revision history is recorded in StateTransition for MVP.
          // If revision audit volume becomes significant, this may need a dedicated
          // DecisionRevision table to avoid overloading state_transitions with
          // field-change semantics alongside lifecycle-change semantics.
          reason: 'field edit during review',
        },
      })
    )

    const [updated] = await prisma.$transaction([
      prisma.decisionEvent.update({
        where: { id },
        data: updateData as Parameters<typeof prisma.decisionEvent.update>[0]['data'],
      }),
      ...stateTransitionCreates,
    ])

    return NextResponse.json(updated)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
