export type LifecycleState = 'RAW' | 'DRAFT' | 'REVIEWED' | 'CANONICAL' | 'ARCHIVED' | 'REJECTED'
export type EpistemicState = 'ACTIVE' | 'CONTESTED' | 'SUPERSEDED' | 'RETRACTED'
export type TriggerType = 'INCIDENT_DRIVEN' | 'TELEMETRY_DRIVEN' | 'DESIGN_AUTHORED' | 'COMMUNITY_DRIVEN' | 'EXTERNAL_DRIVEN' | 'PLANNED' | 'UNKNOWN'
export type RationaleConfidence = 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN'
export type ConfirmationActionType = 'confirm' | 'reject' | 'needs_edit' | 'bulk_dismissed' | 'duplicate_dismissed'
export type EdgeType = 'precedes' | 'supersedes' | 'responds_to'

export interface ParsedComment {
  commentId: string
  author: string
  timestamp: string
  text: string
}

export interface ParsedTicketContent {
  title: string
  description: string
  status: string
  labels: string[]
  assignees: string[]
  reporter: string
  comments: ParsedComment[]
  linkedIssues: string[]
  createdAt: string
  updatedAt: string
  resolvedAt?: string
}

export interface SignalDetectionResult {
  signalScore: number
  detectedSignals: string[]
  signalExplanation: string
  proposedSummary: string
  triggerHint: string
}

export interface ExtractionSpan {
  artifactId: string
  commentId: string | null
  quote: string | null
  start?: number | null
  end?: number | null
}

export interface ExtractionResult {
  rationale: string | null
  rationaleConfidence: RationaleConfidence
  triggerType: TriggerType
  affectedSystems: string[]
  alternativesConsidered: Array<{ description: string; rejectedBecause: string }>
  eventAt: string | null
  eventAtConfidence: 'high' | 'medium' | 'low'
  eventAtSource: string | null
  extractionMetadata: {
    rationaleSpans: ExtractionSpan[]
    triggerTypeSpans: ExtractionSpan[]
    alternativesSpans: ExtractionSpan[]
    affectedSystemsSpans: ExtractionSpan[]
  }
}

export interface QueryIntent {
  intentType: 'direct_lookup' | 'historical_reconstruction' | 'similarity' | 'history_trace' | 'investigation'
  extractedEntities: string[]
  dateReference: string | null
  systemReference: string[]
  classifierConfidence: number
}

export interface PossibleDuplicate {
  id: string
  similarity: number
  proposedSummary: string
}
