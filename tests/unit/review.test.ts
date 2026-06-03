import { describe, it, expect, beforeEach, vi } from 'vitest'
import { prisma } from '@/lib/db/client'
import { POST } from '@/app/api/decisions/[id]/review/route'
import { NextRequest } from 'next/server'

// Mock prisma
vi.mock('@/lib/db/client', () => ({
  prisma: {
    decisionEvent: {
      findUnique: vi.fn(),
      update: vi.fn(),
      findUniqueOrThrow: vi.fn(),
    },
    stateTransition: {
      createMany: vi.fn(),
      create: vi.fn(),
    },
    confirmationAction: {
      create: vi.fn(),
    },
    $transaction: vi.fn((callback) => callback(prisma)),
  },
}))

// Mock state machine
vi.mock('@/lib/state-machine', () => ({
  transitionLifecycle: vi.fn().mockResolvedValue(undefined),
}))

describe('HITL Review API', () => {
  const mockId = 'test-id'
  const mockActor = 'reviewer-1'

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should transition DRAFT to REVIEWED and log modifications', async () => {
    const mockEvent = {
      id: mockId,
      lifecycleState: 'DRAFT',
      proposedSummary: 'Original AI Summary',
      rationale: 'Original AI Rationale',
      triggerType: 'UNKNOWN',
    }

    vi.mocked(prisma.decisionEvent.findUnique).mockResolvedValue(mockEvent as any)
    vi.mocked(prisma.decisionEvent.findUniqueOrThrow).mockResolvedValue({ ...mockEvent, lifecycleState: 'REVIEWED' } as any)

    const payload = {
      proposedSummary: 'Updated Human Summary',
      rationale: 'Original AI Rationale', // Unchanged
      actor: mockActor,
      notes: 'Corrected the summary based on domain knowledge'
    }

    const req = new NextRequest(`http://localhost/api/decisions/${mockId}/review`, {
      method: 'POST',
      body: JSON.stringify(payload),
    })

    const response = await POST(req, { params: Promise.resolve({ id: mockId }) })
    const data = await response.json()

    expect(response.status).toBe(200)
    expect(data.status).toBe('reviewed')
    expect(data.modifications).toBe(1)

    // Verify modifications were tracked
    expect(prisma.stateTransition.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({
          field: 'proposedSummary',
          previousValue: 'Original AI Summary',
          newValue: 'Updated Human Summary',
          actor: mockActor,
          reason: 'human_modification'
        })
      ])
    })

    // Verify review action was logged
    expect(prisma.confirmationAction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: 'review',
        actor: mockActor,
        notes: payload.notes
      })
    })
  })

  it('should reject review if state is not DRAFT', async () => {
    vi.mocked(prisma.decisionEvent.findUnique).mockResolvedValue({
      id: mockId,
      lifecycleState: 'RAW',
    } as any)

    const req = new NextRequest(`http://localhost/api/decisions/${mockId}/review`, {
      method: 'POST',
      body: JSON.stringify({ proposedSummary: 'Change' }),
    })

    const response = await POST(req, { params: Promise.resolve({ id: mockId }) })
    expect(response.status).toBe(409)
  })
})
