import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db/client'
import { transitionLifecycle } from '@/lib/state-machine'
import { TriggerType } from '@prisma/client'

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

    const {
      proposedSummary,
      rationale,
      triggerType,
      notes,
      actor = 'demo-user'
    } = body as {
      proposedSummary?: string;
      rationale?: string;
      triggerType?: TriggerType;
      notes?: string;
      actor?: string;
    }

    // Step 1: Fetch current state
    const event = await prisma.decisionEvent.findUnique({
      where: { id },
    })

    if (!event) {
      return NextResponse.json({ error: 'Decision event not found' }, { status: 404 })
    }

    if (event.lifecycleState !== 'DRAFT') {
      return NextResponse.json(
        { error: `Cannot review: record must be in DRAFT state, currently ${event.lifecycleState}.` },
        { status: 409 }
      )
    }

    // Step 2: Identify modifications and log transitions
    const updates: Record<string, any> = {}
    const transitions: any[] = []

    const checkChange = (field: string, newValue: any, currentValue: any) => {
      if (newValue !== undefined && newValue !== currentValue) {
        updates[field] = newValue
        transitions.push({
          entityId: id,
          entityType: 'decision_event',
          decisionEventId: id,
          field,
          previousValue: currentValue ? String(currentValue) : null,
          newValue: String(newValue),
          actor,
          reason: 'human_modification',
        })
      }
    }

    checkChange('proposedSummary', proposedSummary, event.proposedSummary)
    checkChange('rationale', rationale, event.rationale)
    checkChange('triggerType', triggerType, event.triggerType)

    // Step 3: Atomic update and transition
    await prisma.$transaction(async (tx) => {
      // 1. Update modified fields
      if (Object.keys(updates).length > 0) {
        await tx.decisionEvent.update({
          where: { id },
          data: updates,
        })
        
        // 2. Create state transition records for fields
        await tx.stateTransition.createMany({
          data: transitions,
        })
      }

      // 3. Create ConfirmationAction for the review
      await tx.confirmationAction.create({
        data: {
          decisionEventId: id,
          action: 'review',
          actor,
          notes: notes || (Object.keys(updates).length > 0 ? 'Reviewed with modifications' : 'Reviewed without modifications'),
        },
      })
    })

    // 4. Lifecycle transition to REVIEWED (this also creates a StateTransition for lifecycle_state)
    await transitionLifecycle(id, 'REVIEWED', actor, 'human review completed')

    const updated = await prisma.decisionEvent.findUniqueOrThrow({ where: { id } })
    return NextResponse.json({ status: 'reviewed', event: updated, modifications: Object.keys(updates).length })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
