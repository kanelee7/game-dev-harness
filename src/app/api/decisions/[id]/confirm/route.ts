import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db/client'
import { transitionLifecycle } from '@/lib/state-machine'
import { runDeepExtraction } from '@/lib/pipeline/deep-extract'

const ALLOWED_ACTIONS = ['confirm', 'reject', 'needs_edit'] as const
type ConfirmationActionType = typeof ALLOWED_ACTIONS[number]

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    let body: Record<string, unknown>
    try {
      body = await req.json() as Record<string, unknown>
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
    }
    const { action, notes } = body as { action: ConfirmationActionType; notes?: string }
    // TODO: replace with authenticated user identity from session
    const actor: string = (body.actor as string | undefined) ?? 'demo-user'

    // Step 1: Validate action is one of the three allowed values
    if (!ALLOWED_ACTIONS.includes(action as ConfirmationActionType)) {
      return NextResponse.json(
        { error: `Invalid action. Must be one of: ${ALLOWED_ACTIONS.join(', ')}` },
        { status: 400 }
      )
    }

    // Step 2: Fetch current event to validate lifecycle state for the action
    const event = await prisma.decisionEvent.findUnique({
      where: { id: params.id },
    })

    if (!event) {
      return NextResponse.json({ error: 'Decision event not found' }, { status: 404 })
    }

    const { lifecycleState } = event

    // Lifecycle validation per action
    if (action === 'confirm') {
      // confirm requires lifecycleState === 'RAW'
      // Return 409 if DRAFT or beyond (extraction already ran), or if REJECTED/CANONICAL/ARCHIVED
      if (lifecycleState !== 'RAW') {
        return NextResponse.json(
          {
            error: lifecycleState === 'DRAFT'
              ? 'Cannot confirm: deep extraction has already run for this candidate.'
              : `Cannot confirm: record is in state ${lifecycleState}.`,
            lifecycleState,
          },
          { status: 409 }
        )
      }
    }

    if (action === 'needs_edit') {
      // needs_edit requires lifecycleState === 'RAW'
      if (lifecycleState !== 'RAW') {
        return NextResponse.json(
          { error: `Cannot request edit: record must be in RAW state, currently ${lifecycleState}.`, lifecycleState },
          { status: 409 }
        )
      }
    }

    if (action === 'reject') {
      // reject accepts RAW or DRAFT (reviewer can reject after seeing extraction)
      if (lifecycleState !== 'RAW' && lifecycleState !== 'DRAFT') {
        return NextResponse.json(
          { error: `Cannot reject: record is in state ${lifecycleState}.`, lifecycleState },
          { status: 409 }
        )
      }
    }

    // Step 3: Create ConfirmationAction row ALWAYS first, before any state transition
    // Audit record precedes action (Invariant 9.2 — ConfirmationAction is append-only)
    await prisma.confirmationAction.create({
      data: {
        decisionEventId: params.id,
        action,
        actor,
        notes: notes ?? null,
      },
    })

    // Step 4: Branch by action

    if (action === 'confirm') {
      // 'confirm': trigger deep extraction → event moves to DRAFT
      // ConfirmationAction already created above
      await runDeepExtraction(params.id, actor)
      const updated = await prisma.decisionEvent.findUniqueOrThrow({ where: { id: params.id } })
      return NextResponse.json({ status: 'draft', event: updated })
    }

    if (action === 'reject') {
      // 'reject': lifecycle transition to REJECTED
      // ConfirmationAction already created above
      await transitionLifecycle(params.id, 'REJECTED', actor, notes)
      return NextResponse.json({ status: 'rejected' })
    }

    // 'needs_edit': audit record only — event stays in RAW, no extraction, no state transition
    // ConfirmationAction already created above — that IS the complete action.
    // The candidate remains in RAW state pending further information.
    return NextResponse.json({ status: 'needs_edit' })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
