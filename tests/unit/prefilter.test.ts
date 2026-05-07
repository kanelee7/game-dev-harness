import { describe, it, expect } from 'vitest'
import { passesPreFilter } from '@/lib/pipeline/prefilter'
import type { ParsedTicketContent } from '@/lib/types'

const base: ParsedTicketContent = {
  title: 'Some ticket',
  description: '',
  status: 'Open',
  labels: [],
  assignees: [],
  reporter: 'user@studio.com',
  comments: [],
  linkedIssues: [],
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z',
}

describe('passesPreFilter', () => {
  it('passes ticket with balance label', () => {
    expect(passesPreFilter({ ...base, labels: ['balance'] })).toBe(true)
  })

  it('passes ticket with hotfix label', () => {
    expect(passesPreFilter({ ...base, labels: ['hotfix'] })).toBe(true)
  })

  it('passes ticket with P0 in title', () => {
    expect(passesPreFilter({ ...base, title: '[P0] Production issue' })).toBe(true)
  })

  it('passes closed ticket with 3+ comments from 2+ authors', () => {
    const comments = [
      { commentId: '1', author: 'a@s.com', timestamp: '', text: 'x' },
      { commentId: '2', author: 'b@s.com', timestamp: '', text: 'y' },
      { commentId: '3', author: 'a@s.com', timestamp: '', text: 'z' },
    ]
    expect(passesPreFilter({ ...base, status: 'Done', comments })).toBe(true)
  })

  it('rejects open ticket with no signals', () => {
    expect(passesPreFilter(base)).toBe(false)
  })

  it('rejects closed ticket with only 1 commenter', () => {
    const comments = [
      { commentId: '1', author: 'a@s.com', timestamp: '', text: 'x' },
      { commentId: '2', author: 'a@s.com', timestamp: '', text: 'y' },
      { commentId: '3', author: 'a@s.com', timestamp: '', text: 'z' },
    ]
    expect(passesPreFilter({ ...base, status: 'Done', comments })).toBe(false)
  })
})
