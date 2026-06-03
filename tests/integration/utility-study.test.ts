import { vi, describe, it, expect, beforeEach } from 'vitest'
import { prisma } from '@/lib/db/client'
import { ingestMockArtifact } from '@/lib/pipeline/ingest'
import { runPipeline } from '@/lib/pipeline/candidates'
import { transitionLifecycle } from '@/lib/state-machine'
import * as signalClassifier from '@/lib/ai/signal-classifier'
import * as extractor from '@/lib/ai/extractor'

// Mock the AI calls
vi.mock('@/lib/ai/signal-classifier', async (importOriginal) => {
  const actual = await importOriginal<typeof signalClassifier>()
  return {
    ...actual,
    classifySignals: vi.fn(),
  }
})

vi.mock('@/lib/ai/extractor', async (importOriginal) => {
  const actual = await importOriginal<typeof extractor>()
  return {
    ...actual,
    extractDecision: vi.fn(),
  }
})

describe('Operational Utility Study Execution', () => {
  beforeEach(async () => {
    // We don't truncate here because we want to see the results if needed, 
    // but vitest setup.ts usually handles it or we use a clean test DB.
    // However, for this study, we want a clean slate.
    await prisma.$executeRaw`TRUNCATE TABLE "Artifact" CASCADE`
    await prisma.$executeRaw`TRUNCATE TABLE "DecisionEvent" CASCADE`
  })

  it('Scenario 1: Critical Exploit Response', async () => {
    const input = {
      sourceId: 'GDE-101',
      title: 'Infinite gold exploit in trading',
      description: 'Players reported a duplication bug when trading items in a specific sequence.',
      status: 'Closed',
      labels: ['hotfix', 'incident'],
      reporter: 'security-lead@studio.com',
      comments: [
        {
          commentId: 'c1',
          author: 'dev1@studio.com',
          timestamp: '2026-06-02T09:00:00Z',
          text: 'Confirmed the duplication bug. It happens if you cancel the trade on the last frame.',
        },
        {
          commentId: 'c2',
          author: 'lead@studio.com',
          timestamp: '2026-06-02T10:00:00Z',
          text: 'We need to disable trading immediately while we fix this. Also, ban all accounts that exploited this over 1M gold.',
        },
        {
          commentId: 'c3',
          author: 'op@studio.com',
          timestamp: '2026-06-02T10:30:00Z',
          text: 'Trading disabled globally. Bans applied to 42 accounts.',
        }
      ]
    }

    // Mock Signal Detection
    vi.mocked(signalClassifier.classifySignals).mockResolvedValueOnce({
      result: {
        signalScore: 0.95,
        detectedSignals: ['incident_pressure', 'rationale', 'approval'],
        signalExplanation: 'Urgent exploit response with clear action and approval.',
        proposedSummary: 'Disable trading globally and ban exploiters due to infinite gold bug.',
        triggerHint: 'INCIDENT_DRIVEN'
      },
      modelUsed: 'mock-model'
    })

    // 1. Ingest
    const { artifact } = await ingestMockArtifact(input)
    
    // 2. Run Pipeline (Signal Detect + Candidate)
    const pipelineResult = await runPipeline(artifact.id)
    expect(pipelineResult.status).toBe('candidate_created')
    const deId = pipelineResult.decisionEventId!

    // Mock Deep Extraction
    vi.mocked(extractor.extractDecision).mockResolvedValueOnce({
      rationale: 'Prevent economy inflation from infinite gold exploit.',
      rationaleConfidence: 'HIGH',
      triggerType: 'INCIDENT_DRIVEN',
      affectedSystems: ['Trading', 'Economy', 'Account Management'],
      alternativesConsidered: [
        { description: 'Patch without disabling', rejectedBecause: 'Too risky, exploit is spreading fast.' }
      ],
      eventAt: '2026-06-02T10:00:00Z',
      eventAtConfidence: 'high',
      eventAtSource: 'comment c2',
      extractionMetadata: {
        rationaleSpans: [],
        triggerTypeSpans: [],
        alternativesSpans: [],
        affectedSystemsSpans: []
      }
    })

    // 3. Simulate Review (moves to DRAFT)
    // In real app this is POST /api/decisions/[id]/confirm
    // Here we call the logic directly
    const { runDeepExtraction } = await import('@/lib/pipeline/deep-extract')
    await runDeepExtraction(deId, 'demo-user')

    // 4. Move to REVIEWED and CANONICAL
    await transitionLifecycle(deId, 'REVIEWED', 'demo-user', 'human review')
    await transitionLifecycle(deId, 'CANONICAL', 'demo-user', 'canonized')

    const final = await prisma.decisionEvent.findUniqueOrThrow({ where: { id: deId } })
    expect(final.lifecycleState).toBe('CANONICAL')
    expect(final.triggerType).toBe('INCIDENT_DRIVEN')
  })

  it('Scenario 2: Emergency Server Rollback', async () => {
    const input = {
      sourceId: 'GDE-102',
      title: 'Inventory corruption after v1.2 patch',
      description: 'Major data corruption detected in player inventories following the v1.2 deployment.',
      status: 'Closed',
      labels: ['hotfix', 'rollback'],
      reporter: 'qa-lead@studio.com',
      comments: [
        {
          commentId: 'c1',
          author: 'dev2@studio.com',
          timestamp: '2026-06-02T11:00:00Z',
          text: 'We found the bug in the migration script. About 5% of users have lost items.',
        },
        {
          commentId: 'c2',
          author: 'producer@studio.com',
          timestamp: '2026-06-02T11:15:00Z',
          text: 'Should we try a surgical fix or rollback?',
        },
        {
          commentId: 'c3',
          author: 'cto@studio.com',
          timestamp: '2026-06-02T11:30:00Z',
          text: 'Rollback is safer. We have clean backups from 6 hours ago. Let\'s do it.',
        }
      ]
    }

    vi.mocked(signalClassifier.classifySignals).mockResolvedValueOnce({
      result: {
        signalScore: 0.98,
        detectedSignals: ['incident_pressure', 'alternative_framing', 'rationale', 'approval'],
        signalExplanation: 'High-stakes rollback decision with explicit trade-off discussion.',
        proposedSummary: 'Rollback server by 6 hours to resolve inventory corruption.',
        triggerHint: 'INCIDENT_DRIVEN'
      },
      modelUsed: 'mock-model'
    })

    const { artifact } = await ingestMockArtifact(input)
    const pipelineResult = await runPipeline(artifact.id)
    const deId = pipelineResult.decisionEventId!

    vi.mocked(extractor.extractDecision).mockResolvedValueOnce({
      rationale: 'Rollback chosen over surgical fix to ensure data integrity for all affected players.',
      rationaleConfidence: 'HIGH',
      triggerType: 'INCIDENT_DRIVEN',
      affectedSystems: ['Persistence', 'Inventory', 'Infrastructure'],
      alternativesConsidered: [
        { description: 'Surgical fix', rejectedBecause: 'Too complex to verify for 5% of the user base quickly.' }
      ],
      eventAt: '2026-06-02T11:30:00Z',
      eventAtConfidence: 'high',
      eventAtSource: 'comment c3',
      extractionMetadata: {
        rationaleSpans: [], triggerTypeSpans: [], alternativesSpans: [], affectedSystemsSpans: []
      }
    })

    const { runDeepExtraction } = await import('@/lib/pipeline/deep-extract')
    await runDeepExtraction(deId, 'demo-user')
    await transitionLifecycle(deId, 'REVIEWED', 'demo-user', 'human review')
    await transitionLifecycle(deId, 'CANONICAL', 'demo-user', 'canonized')

    const final = await prisma.decisionEvent.findUniqueOrThrow({ where: { id: deId } })
    expect(final.lifecycleState).toBe('CANONICAL')
    expect(final.triggerType).toBe('INCIDENT_DRIVEN')
  })

  it('Scenario 3: Event Reward Incident', async () => {
    const input = {
      sourceId: 'GDE-103',
      title: 'Lunar New Year event rewards misconfigured',
      description: 'Players are receiving 10x the intended Lunar Gems.',
      status: 'Closed',
      labels: ['incident', 'live-ops'],
      reporter: 'live-ops@studio.com',
      comments: [
        {
          commentId: 'c1',
          author: 'analyst@studio.com',
          timestamp: '2026-06-02T12:00:00Z',
          text: 'The Gem faucet is wide open. We\'ve already over-injected 500M Gems.',
        },
        {
          commentId: 'c2',
          author: 'lead-designer@studio.com',
          timestamp: '2026-06-02T12:15:00Z',
          text: 'Clawing them back will cause a PR nightmare. Let\'s let them keep it, but nerf the rewards for the next 3 weeks to compensate.',
        }
      ]
    }

    vi.mocked(signalClassifier.classifySignals).mockResolvedValueOnce({
      result: {
        signalScore: 0.85,
        detectedSignals: ['incident_pressure', 'rationale', 'outcome'],
        signalExplanation: 'Economy correction decision following a configuration error.',
        proposedSummary: 'Allow players to keep over-awarded gems but reduce future rewards.',
        triggerHint: 'INCIDENT_DRIVEN'
      },
      modelUsed: 'mock-model'
    })

    const { artifact } = await ingestMockArtifact(input)
    const pipelineResult = await runPipeline(artifact.id)
    const deId = pipelineResult.decisionEventId!

    vi.mocked(extractor.extractDecision).mockResolvedValueOnce({
      rationale: 'Avoid community backlash from currency clawback by adjusting future faucets.',
      rationaleConfidence: 'HIGH',
      triggerType: 'INCIDENT_DRIVEN',
      affectedSystems: ['Economy', 'LiveOps', 'Events'],
      alternativesConsidered: [
        { description: 'Currency clawback', rejectedBecause: 'High risk of player churn and PR damage.' }
      ],
      eventAt: '2026-06-02T12:15:00Z',
      eventAtConfidence: 'high',
      eventAtSource: 'comment c2',
      extractionMetadata: {
        rationaleSpans: [], triggerTypeSpans: [], alternativesSpans: [], affectedSystemsSpans: []
      }
    })

    const { runDeepExtraction } = await import('@/lib/pipeline/deep-extract')
    await runDeepExtraction(deId, 'demo-user')
    await transitionLifecycle(deId, 'REVIEWED', 'demo-user', 'human review')
    await transitionLifecycle(deId, 'CANONICAL', 'demo-user', 'canonized')

    const final = await prisma.decisionEvent.findUniqueOrThrow({ where: { id: deId } })
    expect(final.lifecycleState).toBe('CANONICAL')
  })

  it('Scenario 4: Community Escalation', async () => {
    const input = {
      sourceId: 'GDE-104',
      title: 'Camouflage skin visibility issue',
      description: 'Top-tier players are complaining that the "Ghillie" skin is invisible on the "Forest" map.',
      status: 'Closed',
      labels: ['community', 'balance'],
      reporter: 'cm@studio.com',
      comments: [
        {
          commentId: 'c1',
          author: 'designer@studio.com',
          timestamp: '2026-06-02T13:00:00Z',
          text: 'Telemetry shows players wearing this skin have a 10% higher survival rate on Forest map.',
        },
        {
          commentId: 'c2',
          author: 'art-lead@studio.com',
          timestamp: '2026-06-02T13:30:00Z',
          text: 'We can add a red outline or brighten the textures. Let\'s brighten the textures by 20%.',
        }
      ]
    }

    vi.mocked(signalClassifier.classifySignals).mockResolvedValueOnce({
      result: {
        signalScore: 0.75,
        detectedSignals: ['domain_terminology', 'rationale', 'approval'],
        signalExplanation: 'Aesthetic adjustment driven by competitive balance concerns.',
        proposedSummary: 'Brighten Ghillie skin textures to improve visibility on Forest map.',
        triggerHint: 'COMMUNITY_DRIVEN'
      },
      modelUsed: 'mock-model'
    })

    const { artifact } = await ingestMockArtifact(input)
    const pipelineResult = await runPipeline(artifact.id)
    const deId = pipelineResult.decisionEventId!

    vi.mocked(extractor.extractDecision).mockResolvedValueOnce({
      rationale: 'Address competitive imbalance caused by unintentional camouflage effect.',
      rationaleConfidence: 'MEDIUM',
      triggerType: 'COMMUNITY_DRIVEN',
      affectedSystems: ['Art', 'Balance', 'Combat'],
      alternativesConsidered: [
        { description: 'Add red outline', rejectedBecause: 'Breaks immersion too much compared to texture tweak.' }
      ],
      eventAt: '2026-06-02T13:30:00Z',
      eventAtConfidence: 'medium',
      eventAtSource: 'comment c2',
      extractionMetadata: {
        rationaleSpans: [], triggerTypeSpans: [], alternativesSpans: [], affectedSystemsSpans: []
      }
    })

    const { runDeepExtraction } = await import('@/lib/pipeline/deep-extract')
    await runDeepExtraction(deId, 'demo-user')
    await transitionLifecycle(deId, 'REVIEWED', 'demo-user', 'human review')
    await transitionLifecycle(deId, 'CANONICAL', 'demo-user', 'canonized')

    const final = await prisma.decisionEvent.findUniqueOrThrow({ where: { id: deId } })
    expect(final.lifecycleState).toBe('CANONICAL')
  })

  it('Scenario 5: Balance Controversy', async () => {
    const input = {
      sourceId: 'GDE-105',
      title: 'Hero "Astra" meta dominance',
      description: 'Astra has reached a 70% win rate in Master rank.',
      status: 'Closed',
      labels: ['balance'],
      reporter: 'balance-lead@studio.com',
      comments: [
        {
          commentId: 'c1',
          author: 'designer1@studio.com',
          timestamp: '2026-06-02T14:00:00Z',
          text: 'Her ultimate is charging too fast. Players can use it every fight.',
        },
        {
          commentId: 'c2',
          author: 'designer-lead@studio.com',
          timestamp: '2026-06-02T14:30:00Z',
          text: 'Increase ultimate cost by 25%. We considered reducing damage but that ruins her feel.',
        }
      ]
    }

    vi.mocked(signalClassifier.classifySignals).mockResolvedValueOnce({
      result: {
        signalScore: 0.88,
        detectedSignals: ['domain_terminology', 'alternative_framing', 'rationale'],
        signalExplanation: 'Balance adjustment with explicit trade-off between feel and power.',
        proposedSummary: 'Increase Astra ultimate cost by 25% to reduce meta dominance.',
        triggerHint: 'TELEMETRY_DRIVEN'
      },
      modelUsed: 'mock-model'
    })

    const { artifact } = await ingestMockArtifact(input)
    const pipelineResult = await runPipeline(artifact.id)
    const deId = pipelineResult.decisionEventId!

    vi.mocked(extractor.extractDecision).mockResolvedValueOnce({
      rationale: 'Reduce ultimate frequency while preserving hero combat identity.',
      rationaleConfidence: 'HIGH',
      triggerType: 'TELEMETRY_DRIVEN',
      affectedSystems: ['Combat', 'Balance', 'Hero System'],
      alternativesConsidered: [
        { description: 'Reduce damage', rejectedBecause: 'Ruins the "feel" of the hero for players.' }
      ],
      eventAt: '2026-06-02T14:30:00Z',
      eventAtConfidence: 'high',
      eventAtSource: 'comment c2',
      extractionMetadata: {
        rationaleSpans: [], triggerTypeSpans: [], alternativesSpans: [], affectedSystemsSpans: []
      }
    })

    const { runDeepExtraction } = await import('@/lib/pipeline/deep-extract')
    await runDeepExtraction(deId, 'demo-user')
    await transitionLifecycle(deId, 'REVIEWED', 'demo-user', 'human review')
    await transitionLifecycle(deId, 'CANONICAL', 'demo-user', 'canonized')

    const final = await prisma.decisionEvent.findUniqueOrThrow({ where: { id: deId } })
    expect(final.lifecycleState).toBe('CANONICAL')
  })
})
