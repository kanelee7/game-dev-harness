import Anthropic from '@anthropic-ai/sdk'
import { createHash } from 'crypto'
import type { ParsedTicketContent, SignalDetectionResult } from '@/lib/types'

export const MODEL_VERSION = 'signal-detector-v1.0'

const SYSTEM_PROMPT =
  'You are a decision signal detector for game development provenance systems. Analyze ticket discussions and determine if a consequential decision was made. Respond with valid JSON only.'

function buildUserPrompt(content: ParsedTicketContent): string {
  return `Analyze this game development ticket discussion for decision signals.

Title: ${content.title}
Status: ${content.status}
Labels: ${content.labels.join(', ') || 'none'}

Comments:
${content.comments.map(c => `[${c.commentId} by ${c.author}]: ${c.text}`).join('\n\n')}

Score for these signal types:
- rationale: reasoning language ("because", "in order to", "we chose X")
- alternative_framing: comparative choice ("instead of", "considered X but chose Y")
- approval: affirmative closure ("LGTM", "approved", "going with this")
- outcome: consequence framing ("this should fix", "expected impact")
- incident_pressure: emergency context ("hotfix", "P0", "production issue", "rollback")
- change_coupling: references to state changes (commit SHAs, parameter values)
- domain_terminology: game terms (balance, TTK, damage, economy, drop rate)

Respond with this exact JSON:
{
  "signal_score": 0.0,
  "detected_signals": [],
  "signal_explanation": "1-2 sentences",
  "proposed_summary": "1-2 sentences describing what the decision appears to be about",
  "trigger_hint": "incident_driven|telemetry_driven|design_authored|community_driven|unknown"
}`
}

export function getPromptHash(content: ParsedTicketContent): string {
  const promptText = buildUserPrompt(content)
  return createHash('sha256').update(promptText).digest('hex').slice(0, 16)
}

export async function classifySignals(
  content: ParsedTicketContent,
): Promise<{ result: SignalDetectionResult; modelUsed: string }> {
  const model = process.env.SIGNAL_DETECTION_MODEL ?? 'claude-sonnet-4-6'
  const client = new Anthropic()

  const userPrompt = buildUserPrompt(content)

  const message = await client.messages.create({
    model,
    max_tokens: 1024,
    system: SYSTEM_PROMPT,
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
