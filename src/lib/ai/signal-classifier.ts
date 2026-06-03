import Anthropic from '@anthropic-ai/sdk'
import { createHash } from 'crypto'
import type { ParsedTicketContent, SignalDetectionResult } from '@/lib/types'
import { getLatestPromoted, getPromptVersion } from './prompt-registry'

export const MODEL_VERSION = 'signal-detector-v1.0'

export function getPromptHash(content: ParsedTicketContent, versionId?: string): string {
  const version = versionId ? getPromptVersion(versionId) : getLatestPromoted()
  const promptText = version.userPromptTemplate(content)
  return createHash('sha256').update(promptText).digest('hex').slice(0, 16)
}

export function getTemplateHash(versionId?: string): string {
  const version = versionId ? getPromptVersion(versionId) : getLatestPromoted()
  const template = version.systemPrompt + 'Score for these signal types: rationale, alternative_framing, approval, outcome, incident_pressure, change_coupling, domain_terminology.'
  return createHash('sha256').update(template).digest('hex').slice(0, 16)
}

export async function classifySignals(
  content: ParsedTicketContent,
  versionId?: string,
): Promise<{ result: SignalDetectionResult; modelUsed: string }> {
  const model = process.env.SIGNAL_DETECTION_MODEL ?? 'claude-sonnet-4-6'
  const client = new Anthropic()

  const version = versionId ? getPromptVersion(versionId) : getLatestPromoted()
  const userPrompt = version.userPromptTemplate(content)

  const message = await client.messages.create({
    model,
    max_tokens: 1024,
    system: version.systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
  })

  const rawText = message.content
    .filter(block => block.type === 'text')
    .map(block => (block as { type: 'text'; text: string }).text)
    .join('')

  // Extract JSON from the response
  const jsonMatch = rawText.match(/\{[\s\S]*\}/)
  if (!jsonMatch) {
    throw new Error('signal-classifier: response contains no JSON object')
  }

  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>
  } catch {
    throw new Error('signal-classifier: response JSON is not parseable')
  }

  // Validate signal_score
  if (
    typeof parsed['signal_score'] !== 'number' ||
    (parsed['signal_score'] as number) < 0.0 ||
    (parsed['signal_score'] as number) > 1.0
  ) {
    throw new Error('signal-classifier: signal_score missing or out of range')
  }

  // Validate detected_signals
  if (!Array.isArray(parsed['detected_signals'])) {
    throw new Error('signal-classifier: detected_signals missing')
  }

  // Validate signal_explanation
  if (
    typeof parsed['signal_explanation'] !== 'string' ||
    parsed['signal_explanation'].trim() === ''
  ) {
    throw new Error('signal-classifier: signal_explanation missing')
  }

  // Validate proposed_summary
  if (
    typeof parsed['proposed_summary'] !== 'string' ||
    parsed['proposed_summary'].trim() === ''
  ) {
    throw new Error('signal-classifier: proposed_summary missing')
  }

  // trigger_hint — lenient: default to 'unknown' if missing
  const triggerHint =
    typeof parsed['trigger_hint'] === 'string' ? parsed['trigger_hint'] : 'unknown'

  const result: SignalDetectionResult = {
    signalScore: parsed['signal_score'] as number,
    detectedSignals: parsed['detected_signals'] as string[],
    signalExplanation: parsed['signal_explanation'] as string,
    proposedSummary: parsed['proposed_summary'] as string,
    triggerHint,
  }

  return { result, modelUsed: model }
}
