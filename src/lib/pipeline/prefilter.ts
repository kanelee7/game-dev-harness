import type { ParsedTicketContent } from '@/lib/types'

const LABEL_SIGNALS = new Set(['balance', 'hotfix', 'live-ops', 'incident', 'rollback'])

const TITLE_SIGNAL_PATTERN = /\b(P0|P1|urgent|production issue|hotfix)\b/i

const CLOSED_STATUSES = new Set(['done', 'closed', 'resolved', 'approved', 'fixed'])

export function passesPreFilter(content: ParsedTicketContent): boolean {
  // Check labels
  if (content.labels.some(label => LABEL_SIGNALS.has(label.toLowerCase()))) {
    return true
  }

  // Check title
  if (TITLE_SIGNAL_PATTERN.test(content.title)) {
    return true
  }

  // Check linked issues
  if (content.linkedIssues.length > 0) {
    return true
  }

  // Check closed status with sufficient comments and distinct authors
  if (CLOSED_STATUSES.has(content.status.toLowerCase())) {
    if (content.comments.length >= 3) {
      const distinctAuthors = new Set(content.comments.map(c => c.author))
      if (distinctAuthors.size >= 2) {
        return true
      }
    }
  }

  return false
}
