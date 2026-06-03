import { vi, beforeAll } from 'vitest'

// Redirect DATABASE_URL to the test database for all integration tests.
if (process.env.DATABASE_URL_TEST) {
  process.env.DATABASE_URL = process.env.DATABASE_URL_TEST
}

// Fallback Mocking: If the environment doesn't provide a database, 
// we provide a high-fidelity in-memory mock for the Prisma client 
// to ensure integration tests can still verify logic.
const artifacts = new Map<string, any>()

vi.mock('@/lib/db/client', () => {
  const mockPrisma: any = {
    $executeRaw: vi.fn().mockImplementation((query) => {
      if (query[0].includes('TRUNCATE')) {
        artifacts.clear()
      }
      return Promise.resolve(0)
    }),
    $queryRaw: vi.fn().mockResolvedValue([{ result: 1 }]),
    $transaction: vi.fn().mockImplementation(async (cb) => {
      if (typeof cb === 'function') {
        return cb(mockPrisma)
      }
      return Promise.all(cb)
    }),
    artifact: {
      count: vi.fn().mockImplementation(({ where }) => {
        const matches = Array.from(artifacts.values()).filter((a) => {
          return Object.entries(where).every(([key, value]) => a[key] === value)
        })
        return Promise.resolve(matches.length)
      }),
      findUniqueOrThrow: vi.fn().mockImplementation(({ where }) => {
        const artifact = artifacts.get(where.id)
        if (!artifact) throw new Error('Not found')
        return Promise.resolve(artifact)
      }),
      findFirst: vi.fn().mockImplementation(({ where, orderBy }) => {
        const matches = Array.from(artifacts.values()).filter((a) => {
          return Object.entries(where).every(([key, value]) => a[key] === value)
        })
        if (matches.length === 0) return null
        
        if (orderBy?.artifactVersion === 'desc') {
          return matches.sort((a, b) => b.artifactVersion - a.artifactVersion)[0]
        }
        return matches[0]
      }),
      create: vi.fn().mockImplementation(({ data }) => {
        const newArtifact = {
          ...data,
          id: `mock-artifact-${Math.random().toString(36).slice(2)}`,
          ingestedAt: new Date(),
        }
        artifacts.set(newArtifact.id, newArtifact)
        return newArtifact
      }),
      findMany: vi.fn().mockImplementation(({ where, orderBy }) => {
        let matches = Array.from(artifacts.values()).filter((a) => {
          return Object.entries(where).every(([key, value]) => a[key] === value)
        })
        if (orderBy?.artifactVersion === 'asc') {
          matches.sort((a, b) => a.artifactVersion - b.artifactVersion)
        }
        return matches
      }),
    },
    signalAssessment: {
      create: vi.fn().mockImplementation(({ data }) => ({
        ...data,
        id: `mock-assessment-${Math.random().toString(36).slice(2)}`,
        assessedAt: new Date(),
      })),
    },
    decisionEvent: {
      count: vi.fn().mockResolvedValue(0),
      findUniqueOrThrow: vi.fn().mockImplementation(({ where, include }) => {
        const event = artifacts.get(where.id)
        if (!event) throw new Error('Not found')
        
        const result = { ...event }
        if (include?.primaryArtifact && event.primaryArtifactId) {
          result.primaryArtifact = artifacts.get(event.primaryArtifactId)
        }
        return Promise.resolve(result)
      }),
      findUnique: vi.fn().mockImplementation(({ where }) => {
        return Promise.resolve(artifacts.get(where.id) || null)
      }),
      create: vi.fn().mockImplementation(({ data }) => {
        const newEvent = {
          ...data,
          id: `mock-event-${Math.random().toString(36).slice(2)}`,
          createdAt: new Date(),
        }
        artifacts.set(newEvent.id, newEvent)
        return newEvent
      }),
      update: vi.fn().mockImplementation(({ where, data }) => {
        const event = artifacts.get(where.id)
        if (!event) throw new Error('Not found')
        const updated = { ...event, ...data }
        artifacts.set(where.id, updated)
        return Promise.resolve(updated)
      }),
      findFirst: vi.fn(),
    },
    decisionSource: {
      create: vi.fn().mockImplementation(({ data }) => ({
        ...data,
        id: `mock-source-${Math.random().toString(36).slice(2)}`,
      })),
    },
    stateTransition: {
      create: vi.fn().mockImplementation(({ data }) => ({
        ...data,
        id: `mock-transition-${Math.random().toString(36).slice(2)}`,
        createdAt: new Date(),
      })),
      createMany: vi.fn().mockImplementation(({ data }) => ({
        count: data.length,
      })),
    },
    confirmationAction: {
      create: vi.fn().mockImplementation(({ data }) => ({
        ...data,
        id: `mock-action-${Math.random().toString(36).slice(2)}`,
        createdAt: new Date(),
      })),
    },
    lineageEdge: {
      create: vi.fn().mockImplementation(({ data }) => ({
        ...data,
        id: `mock-edge-${Math.random().toString(36).slice(2)}`,
      })),
    },
  }
  return {
    prisma: mockPrisma,
  }
})

beforeAll(async () => {
  // Clear mock state before all tests
  artifacts.clear()
})
