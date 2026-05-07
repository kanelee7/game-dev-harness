import { LifecycleState, EpistemicState } from './types'

const LIFECYCLE_TRANSITIONS: Record<LifecycleState, LifecycleState[]> = {
  RAW: ['DRAFT', 'REJECTED'],
  DRAFT: ['REVIEWED', 'REJECTED'],
  REVIEWED: ['CANONICAL'],
  CANONICAL: ['ARCHIVED'],
  ARCHIVED: [],
  REJECTED: [],
}

const EPISTEMIC_TRANSITIONS: Record<EpistemicState, EpistemicState[]> = {
  ACTIVE: ['CONTESTED', 'SUPERSEDED', 'RETRACTED'],
  CONTESTED: ['ACTIVE', 'SUPERSEDED'],
  SUPERSEDED: [],
  RETRACTED: [],
}

export function canTransitionLifecycle(from: LifecycleState, to: LifecycleState): boolean {
  return LIFECYCLE_TRANSITIONS[from]?.includes(to) ?? false
}

export function canTransitionEpistemic(from: EpistemicState, to: EpistemicState): boolean {
  return EPISTEMIC_TRANSITIONS[from]?.includes(to) ?? false
}

export async function transitionLifecycle(
  decisionEventId: string,
  to: LifecycleState,
  actor: string,
  reason?: string
): Promise<void> {
  const { prisma } = await import('./db/client')
  const event = await prisma.decisionEvent.findUniqueOrThrow({
    where: { id: decisionEventId },
    select: { lifecycleState: true },
  })

  const from = event.lifecycleState as LifecycleState

  if (!canTransitionLifecycle(from, to)) {
    throw new Error(`Invalid lifecycle transition: ${from} → ${to}`)
  }

  await prisma.$transaction([
    prisma.decisionEvent.update({
      where: { id: decisionEventId },
      data: { lifecycleState: to },
    }),
    prisma.stateTransition.create({
      data: {
        entityId: decisionEventId,
        entityType: 'decision_event',
        decisionEventId,
        field: 'lifecycle_state',
        previousValue: from,
        newValue: to,
        actor,
        reason,
      },
    }),
  ])
}

export async function transitionEpistemic(
  decisionEventId: string,
  to: EpistemicState,
  actor: string,
  reason?: string
): Promise<void> {
  const { prisma } = await import('./db/client')
  const event = await prisma.decisionEvent.findUniqueOrThrow({
    where: { id: decisionEventId },
    select: { epistemicState: true },
  })

  const from = (event.epistemicState ?? 'ACTIVE') as EpistemicState

  if (!canTransitionEpistemic(from, to)) {
    throw new Error(`Invalid epistemic transition: ${from} → ${to}`)
  }

  await prisma.$transaction([
    prisma.decisionEvent.update({
      where: { id: decisionEventId },
      data: { epistemicState: to },
    }),
    prisma.stateTransition.create({
      data: {
        entityId: decisionEventId,
        entityType: 'decision_event',
        decisionEventId,
        field: 'epistemic_state',
        previousValue: from,
        newValue: to,
        actor,
        reason,
      },
    }),
  ])
}
