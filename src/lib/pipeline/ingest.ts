import { Artifact, Prisma } from '@prisma/client'
import { prisma } from '@/lib/db/client'
import { ParsedTicketContent } from '@/lib/types'

export interface MockTicketInput {
  sourceId: string
  title: string
  description: string
  status: string
  labels: string[]
  reporter: string
  assignees?: string[]
  comments: Array<{ commentId: string; author: string; timestamp: string; text: string }>
  linkedIssues?: string[]
  sourceCreatedAt?: string
  sourceModifiedAt?: string
}

export interface IngestResult {
  artifact: Artifact
  isNewVersion: boolean
  reassessmentNeeded: boolean
  changeReasons: string[]
}

const RESOLVED_STATUSES = new Set(['done', 'closed', 'resolved', 'approved', 'fixed'])

const DOMAIN_LABELS = new Set(['balance', 'hotfix', 'live-ops', 'incident', 'rollback'])

const COMMIT_PR_REF_PATTERN = /^(#\d+|[0-9a-f]{7,40}|https?:\/\/)/i

function buildParsedContent(input: MockTicketInput): ParsedTicketContent {
  const statusLower = input.status.toLowerCase()
  const isResolved = RESOLVED_STATUSES.has(statusLower)

  const parsed: ParsedTicketContent = {
    title: input.title,
    description: input.description,
    status: input.status,
    labels: input.labels,
    assignees: input.assignees ?? [],
    reporter: input.reporter,
    comments: input.comments,
    linkedIssues: input.linkedIssues ?? [],
    createdAt: input.sourceCreatedAt ?? new Date().toISOString(),
    updatedAt: input.sourceModifiedAt ?? new Date().toISOString(),
  }

  if (isResolved) {
    parsed.resolvedAt = input.sourceModifiedAt ?? new Date().toISOString()
  }

  return parsed
}

function analyzeChanges(
  previous: ParsedTicketContent,
  current: ParsedTicketContent,
): { isMeaningful: boolean; reasons: string[] } {
  const reasons: string[] = []

  // Check for new substantive comments (>= 5 words)
  const previousCommentIds = new Set(previous.comments.map((c) => c.commentId))
  const newComments = current.comments.filter((c) => !previousCommentIds.has(c.commentId))
  const substantiveNewComments = newComments.filter(
    (c) => c.text.split(/\s+/).length >= 5,
  )
  if (substantiveNewComments.length > 0) {
    reasons.push(`${substantiveNewComments.length} new substantive comment(s) added`)
  }

  // Check for transition INTO resolved — movement between resolved statuses (done→closed)
  // is intentionally not tracked: both are terminal states with no new decision signal.
  const previousStatusLower = previous.status.toLowerCase()
  const currentStatusLower = current.status.toLowerCase()
  if (RESOLVED_STATUSES.has(currentStatusLower) && !RESOLVED_STATUSES.has(previousStatusLower)) {
    reasons.push(`Status resolved: ${previous.status} → ${current.status}`)
  }

  // Check for new commit/PR refs in linkedIssues
  const previousLinkedIssues = new Set(previous.linkedIssues)
  const newLinkedIssues = current.linkedIssues.filter(
    (issue) => !previousLinkedIssues.has(issue) && COMMIT_PR_REF_PATTERN.test(issue),
  )
  if (newLinkedIssues.length > 0) {
    reasons.push(`${newLinkedIssues.length} new commit/PR reference(s) added`)
  }

  // Check for new domain labels
  const previousLabelsLower = new Set(previous.labels.map((l) => l.toLowerCase()))
  const newDomainLabels = current.labels.filter(
    (label) =>
      DOMAIN_LABELS.has(label.toLowerCase()) && !previousLabelsLower.has(label.toLowerCase()),
  )
  if (newDomainLabels.length > 0) {
    reasons.push(`New domain label(s) added: ${newDomainLabels.join(', ')}`)
  }

  return { isMeaningful: reasons.length > 0, reasons }
}

export async function ingestMockArtifact(input: MockTicketInput): Promise<IngestResult> {
  const parsedContent = buildParsedContent(input)

  // Query for the latest existing artifact by sourceType + sourceId
  const existing = await prisma.artifact.findFirst({
    where: {
      sourceType: 'mock_ticket',
      sourceId: input.sourceId,
    },
    orderBy: { artifactVersion: 'desc' },
  })

  if (!existing) {
    // First ingest: create version 1
    const artifact = await prisma.artifact.create({
      data: {
        sourceType: 'mock_ticket',
        sourceId: input.sourceId,
        sourceUrl: null,
        artifactVersion: 1,
        previousArtifactId: null,
        rawPayload: input as unknown as Prisma.InputJsonValue,
        parsedContent: parsedContent as unknown as Prisma.InputJsonValue,
        artifactType: 'ticket',
        connectorVersion: '1.0.0',
        sourceCreatedAt: input.sourceCreatedAt ? new Date(input.sourceCreatedAt) : null,
        sourceModifiedAt: input.sourceModifiedAt ? new Date(input.sourceModifiedAt) : null,
      },
    })

    return {
      artifact,
      isNewVersion: true,
      reassessmentNeeded: false,
      changeReasons: [],
    }
  }

  // Existing artifact found — compare parsed content
  const existingParsedContent = existing.parsedContent as unknown as ParsedTicketContent
  const { isMeaningful, reasons } = analyzeChanges(existingParsedContent, parsedContent)

  if (!isMeaningful) {
    return {
      artifact: existing,
      isNewVersion: false,
      reassessmentNeeded: false,
      changeReasons: [],
    }
  }

  // Meaningful change: create new version
  const newArtifact = await prisma.artifact.create({
    data: {
      sourceType: 'mock_ticket',
      sourceId: input.sourceId,
      sourceUrl: null,
      artifactVersion: existing.artifactVersion + 1,
      previousArtifactId: existing.id,
      rawPayload: input as object,
      parsedContent: parsedContent as object,
      artifactType: 'ticket',
      connectorVersion: '1.0.0',
      sourceCreatedAt: input.sourceCreatedAt ? new Date(input.sourceCreatedAt) : null,
      sourceModifiedAt: input.sourceModifiedAt ? new Date(input.sourceModifiedAt) : null,
    },
  })

  return {
    artifact: newArtifact,
    isNewVersion: true,
    reassessmentNeeded: true,
    changeReasons: reasons,
  }
}
