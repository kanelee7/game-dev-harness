import Anthropic from '@anthropic-ai/sdk'
import { createHash } from 'crypto'
import type { ParsedTicketContent, ExtractionResult, ExtractionSpan, TriggerType, RationaleConfidence } from '@/lib/types'

let clientInstance: Anthropic | null = null

function getClient(): Anthropic {
  if (!clientInstance) {
    clientInstance = new Anthropic()
  }
  return clientInstance
}

export const EXTRACTION_MODEL_VERSION = 'extractor-v1.0'

const RC_VALUES = new Set<string>(['HIGH', 'MEDIUM', 'LOW', 'UNKNOWN'])
const TT_VALUES = new Set<string>(['INCIDENT_DRIVEN', 'TELEMETRY_DRIVEN', 'DESIGN_AUTHORED', 'COMMUNITY_DRIVEN', 'EXTERNAL_DRIVEN', 'PLANNED', 'UNKNOWN'])
const EAC_VALUES = new Set<string>(['high', 'medium', 'low'])

function buildExtractionPrompt(content: ParsedTicketContent): string {
  return `Extract a structured provenance record from this game development ticket.

Title: ${content.title}
Status: ${content.status}
Labels: ${content.labels.join(', ') || 'none'}

Comments (use comment IDs as primary span references):
${content.comments.map(c => `[${c.commentId} by ${c.author} at ${c.timestamp}]:\n${c.text}`).join('\n\n')}

Extract this JSON exactly. If rationale is genuinely unrecoverable, set "rationale" to null and "rationale_confidence" to "unknown".

{
  "rationale": "string or null",
  "rationale_confidence": "high|medium|low|unknown",
  "trigger_type": "incident_driven|telemetry_driven|design_authored|community_driven|external_driven|planned|unknown",
  "affected_systems": ["system_name"],
  "alternatives_considered": [{"description": "option description", "rejected_because": "reason"}],
  "event_at": "ISO 8601 timestamp or null",
  "event_at_confidence": "high|medium|low",
  "event_at_source": "e.g. comment timestamp on [comment-id], ticket resolvedAt field, human estimate, unknown — inferred from overall context",
  "rationale_spans": [{"comment_id": "comment-N", "quote": "exact text from comment", "start": 0, "end": 50}],
  "trigger_type_spans": [{"comment_id": "comment-N", "quote": "exact text", "start": null, "end": null}],
  "alternatives_spans": [{"comment_id": "comment-N", "quote": "exact text", "start": null, "end": null}],
  "affected_systems_spans": [{"comment_id": "comment-N", "quote": "exact text", "start": null, "end": null}]
}

Notes:
- comment_id and quote are required in each span object; start and end offsets are optional
- affected_systems_spans traces which comments mention each affected system
- event_at should be your best estimate of when the decision was made (not when the ticket was created)
- event_at_source must describe the evidence used to estimate event_at`
}

export function getExtractionPromptHash(content: ParsedTicketContent): string {
  return createHash('sha256').update(buildExtractionPrompt(content)).digest('hex').slice(0, 16)
}

export async function extractDecision(content: ParsedTicketContent): Promise<ExtractionResult> {
  const model = process.env.EXTRACTION_MODEL ?? 'claude-sonnet-4-6'
  const userPrompt = buildExtractionPrompt(content)
  const client = getClient()

  const response = await client.messages.create({
    model,
    max_tokens: 2048,
    system: 'You are a decision provenance extractor for a game studio. Respond with valid JSON only.',
    messages: [{ role: 'user', content: userPrompt }],
  })

  const rawText = response.content
    .filter(block => block.type === 'text')
    .map(block => (block as { type: 'text'; text: string }).text)
    .join('')

  const jsonMatch = rawText.match(/\{[\s\S]*\}/)
  if (!jsonMatch) {
    throw new Error('extractor: response contains no JSON object')
  }

  let p: Record<string, unknown>
  try {
    p = JSON.parse(jsonMatch[0]) as Record<string, unknown>
  } catch {
    throw new Error('extractor: response JSON is not parseable')
  }

  // Validate rationale (nullable)
  if ('rationale' in p === false) {
    throw new Error('extractor: rationale field missing')
  }
  if (p['rationale'] !== null && typeof p['rationale'] !== 'string') {
    throw new Error('extractor: rationale must be string or null')
  }

  // Validate and normalize rationale_confidence
  const rationaleConfidenceRaw = typeof p['rationale_confidence'] === 'string'
    ? p['rationale_confidence'].toUpperCase()
    : ''
  if (!RC_VALUES.has(rationaleConfidenceRaw)) {
    throw new Error(`extractor: rationale_confidence missing or invalid: ${p['rationale_confidence']}`)
  }

  // Validate and normalize trigger_type
  const triggerTypeRaw = typeof p['trigger_type'] === 'string'
    ? p['trigger_type'].toUpperCase()
    : ''
  if (!TT_VALUES.has(triggerTypeRaw)) {
    throw new Error(`extractor: trigger_type missing or invalid: ${p['trigger_type']}`)
  }

  // Validate affected_systems
  if (!Array.isArray(p['affected_systems'])) {
    throw new Error('extractor: affected_systems missing or not an array')
  }

  // Validate alternatives_considered
  if (!Array.isArray(p['alternatives_considered'])) {
    throw new Error('extractor: alternatives_considered missing or not an array')
  }

  // Validate event_at_confidence
  const eacRaw = typeof p['event_at_confidence'] === 'string'
    ? p['event_at_confidence'].toLowerCase()
    : ''
  if (!EAC_VALUES.has(eacRaw)) {
    throw new Error(`extractor: event_at_confidence missing or invalid: ${p['event_at_confidence']}`)
  }

  // Validate event_at_source (required, not lenient)
  if (typeof p['event_at_source'] !== 'string' || (p['event_at_source'] as string).trim() === '') {
    throw new Error('extractor: event_at_source missing or empty')
  }

  // Spans — validated as arrays; individual entries are trusted if arrays
  const toSpans = (val: unknown): ExtractionSpan[] => {
    if (!Array.isArray(val)) return []
    return (val as Record<string, unknown>[]).map(s => ({
      artifactId: '',  // populated by deep-extract.ts from the artifact's ID
      commentId: typeof s['comment_id'] === 'string' ? s['comment_id'] : null,
      quote: typeof s['quote'] === 'string' ? s['quote'] : null,
      start: typeof s['start'] === 'number' ? s['start'] : null,
      end: typeof s['end'] === 'number' ? s['end'] : null,
    }))
  }

  return {
    rationale: p['rationale'] as string | null,
    rationaleConfidence: rationaleConfidenceRaw as RationaleConfidence,
    triggerType: triggerTypeRaw as TriggerType,
    affectedSystems: (p['affected_systems'] as unknown[]).filter(s => typeof s === 'string') as string[],
    alternativesConsidered: (p['alternatives_considered'] as Record<string, unknown>[]).map(a => ({
      description: typeof a['description'] === 'string' ? a['description'] : '',
      rejectedBecause: typeof a['rejected_because'] === 'string' ? a['rejected_because'] : '',
    })),
    eventAt: typeof p['event_at'] === 'string' ? p['event_at'] : null,
    eventAtConfidence: eacRaw as 'high' | 'medium' | 'low',
    eventAtSource: (p['event_at_source'] as string).trim(),
    extractionMetadata: {
      rationaleSpans: toSpans(p['rationale_spans']),
      triggerTypeSpans: toSpans(p['trigger_type_spans']),
      alternativesSpans: toSpans(p['alternatives_spans']),
      affectedSystemsSpans: toSpans(p['affected_systems_spans']),
    },
  }
}
