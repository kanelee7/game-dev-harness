import { describe, it, expect, beforeEach } from 'vitest'
import { prisma } from '@/lib/db/client'
import { ingestMockArtifact, type MockTicketInput } from '@/lib/pipeline/ingest'

beforeEach(async () => {
  // Test-only teardown. TRUNCATE...CASCADE is required because Artifact has a self-referential FK
  // (previousArtifactId) that Prisma's deleteMany() cannot resolve without deleting rows in reverse
  // version order via prisma.artifact.delete(), which violates Invariant 1.1 (no delete on Artifact).
  // Raw SQL is justified here per Invariant 9.4: Prisma query builder is insufficient for FK-safe
  // bulk deletion of self-referential records.
  await prisma.$executeRaw`TRUNCATE TABLE "Artifact" CASCADE`
})

const BASE_INPUT: MockTicketInput = {
  sourceId: 'GDE-001',
  title: 'Reduce weapon damage by 15%',
  description: 'TTK outliers in 95th percentile',
  status: 'In Progress',
  labels: ['balance'],
  reporter: 'designer@studio.com',
  comments: [
    {
      commentId: 'comment-1',
      author: 'designer@studio.com',
      timestamp: '2024-03-10T10:00:00Z',
      text: 'We decided to reduce damage because telemetry shows TTK outliers.',
    },
  ],
}

describe('ingestMockArtifact', () => {
  it('Test 1: ingest first artifact version', async () => {
    const result = await ingestMockArtifact(BASE_INPUT)

    expect(result.artifact.id).toBeDefined()
    expect(result.artifact.sourceType).toBe('mock_ticket')
    expect(result.artifact.sourceId).toBe('GDE-001')
    expect(result.artifact.artifactVersion).toBe(1)
    expect(result.artifact.previousArtifactId).toBeNull()
    expect(result.isNewVersion).toBe(true)
    expect(result.reassessmentNeeded).toBe(false)
    expect((result.artifact.parsedContent as { title: string }).title).toBe('Reduce weapon damage by 15%')
    expect((result.artifact.parsedContent as { comments: unknown[] }).comments).toHaveLength(1)
  })

  it('Test 2: re-ingest unchanged artifact does not create duplicate version', async () => {
    await ingestMockArtifact(BASE_INPUT)
    const second = await ingestMockArtifact(BASE_INPUT)

    expect(second.isNewVersion).toBe(false)
    expect(second.reassessmentNeeded).toBe(false)

    const count = await prisma.artifact.count({ where: { sourceId: 'GDE-001' } })
    expect(count).toBe(1)
  })

  it('Test 3: meaningful update creates new artifact version', async () => {
    await ingestMockArtifact(BASE_INPUT)
    const second = await ingestMockArtifact({ ...BASE_INPUT, status: 'Done' })

    expect(second.isNewVersion).toBe(true)
    expect(second.artifact.artifactVersion).toBe(2)

    const count = await prisma.artifact.count({ where: { sourceId: 'GDE-001' } })
    expect(count).toBe(2)
  })

  it('Test 4: previousArtifactId links versions correctly', async () => {
    const v1 = await ingestMockArtifact(BASE_INPUT)
    const v2 = await ingestMockArtifact({ ...BASE_INPUT, status: 'Done' })

    expect(v2.artifact.previousArtifactId).toBe(v1.artifact.id)
  })

  it('Test 5: rawPayload is preserved immutably', async () => {
    const result = await ingestMockArtifact(BASE_INPUT)
    const raw = result.artifact.rawPayload as MockTicketInput

    expect(raw.sourceId).toBe(BASE_INPUT.sourceId)
    expect(raw.title).toBe(BASE_INPUT.title)
    expect(raw.comments.length).toBe(BASE_INPUT.comments.length)

    // Fetch from DB to confirm no drift
    const fetched = await prisma.artifact.findUniqueOrThrow({ where: { id: result.artifact.id } })
    expect(JSON.stringify(fetched.rawPayload)).toBe(JSON.stringify(result.artifact.rawPayload))
  })

  it('Test 6: trivial update does not trigger reassessment behavior', async () => {
    await ingestMockArtifact(BASE_INPUT)
    const second = await ingestMockArtifact({ ...BASE_INPUT, assignees: ['newperson@studio.com'] })

    expect(second.isNewVersion).toBe(false)
    expect(second.reassessmentNeeded).toBe(false)

    const count = await prisma.artifact.count({ where: { sourceId: 'GDE-001' } })
    expect(count).toBe(1)
  })

  it('Test 7: meaningful update is marked for future reassessment', async () => {
    await ingestMockArtifact(BASE_INPUT)
    const second = await ingestMockArtifact({
      ...BASE_INPUT,
      comments: [
        ...BASE_INPUT.comments,
        {
          commentId: 'comment-2',
          author: 'lead@studio.com',
          timestamp: '2024-03-10T11:00:00Z',
          text: 'Approved. This change addresses the TTK outlier problem effectively.',
        },
      ],
    })

    expect(second.isNewVersion).toBe(true)
    expect(second.reassessmentNeeded).toBe(true)
    expect(second.changeReasons.length).toBeGreaterThan(0)
  })

  it('Test 8: sourceType/sourceId identity works across versions', async () => {
    const v1 = await ingestMockArtifact(BASE_INPUT)
    expect(v1.isNewVersion).toBe(true)

    const v2 = await ingestMockArtifact({ ...BASE_INPUT, status: 'Done' })
    expect(v2.isNewVersion).toBe(true)

    const v3 = await ingestMockArtifact({
      ...BASE_INPUT,
      status: 'Done',
      comments: [
        ...BASE_INPUT.comments,
        {
          commentId: 'comment-3',
          author: 'lead@studio.com',
          timestamp: '2024-03-10T12:00:00Z',
          text: 'Confirmed. Shipping this fix to live servers as hotfix release.',
        },
      ],
    })
    expect(v3.isNewVersion).toBe(true)

    const allVersions = await prisma.artifact.findMany({
      where: { sourceType: 'mock_ticket', sourceId: 'GDE-001' },
      orderBy: { artifactVersion: 'asc' },
    })

    expect(allVersions).toHaveLength(3)
    expect(allVersions.every((a) => a.sourceType === 'mock_ticket')).toBe(true)
    expect(allVersions.every((a) => a.sourceId === 'GDE-001')).toBe(true)
    expect(allVersions[0].artifactVersion).toBe(1)
    expect(allVersions[1].artifactVersion).toBe(2)
    expect(allVersions[2].artifactVersion).toBe(3)
    expect(allVersions[1].previousArtifactId).toBe(allVersions[0].id)
    expect(allVersions[2].previousArtifactId).toBe(allVersions[1].id)
  })
})
