import { ParsedTicketContent } from '@/lib/types';

export type PromptStatus = 'experimental' | 'candidate' | 'promoted' | 'deprecated';

export interface PromptVersion {
  id: string;
  status: PromptStatus;
  created: string;
  rationale: string;
  systemPrompt: string;
  userPromptTemplate: (content: ParsedTicketContent) => string;
}

const SYSTEM_PROMPT_V1 = 'You are a decision signal detector for game development provenance systems. Analyze ticket discussions and determine if a consequential decision was made. Respond with valid JSON only.';

const buildUserPromptV1 = (content: ParsedTicketContent): string => {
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
}`;
};

export const PROMPT_REGISTRY: PromptVersion[] = [
  {
    id: 'v1.0',
    status: 'promoted',
    created: '2024-05-07',
    rationale: 'Initial production version focusing on broad signal detection.',
    systemPrompt: SYSTEM_PROMPT_V1,
    userPromptTemplate: buildUserPromptV1
  },
  {
    id: 'v1.1-experimental',
    status: 'experimental',
    created: '2024-05-30',
    rationale: 'Testing more aggressive detection of incident_pressure signals by adding explicit P0/P1 weight instructions.',
    systemPrompt: SYSTEM_PROMPT_V1 + ' Pay special attention to incident priority (P0, P1) and emergency language.',
    userPromptTemplate: buildUserPromptV1
  }
];

export function getPromptVersion(id: string): PromptVersion {
  const version = PROMPT_REGISTRY.find(v => v.id === id);
  if (!version) throw new Error(`Prompt version ${id} not found in registry.`);
  return version;
}

export function getLatestPromoted(): PromptVersion {
  const promoted = PROMPT_REGISTRY.filter(v => v.status === 'promoted');
  if (promoted.length === 0) throw new Error('No promoted prompt version found.');
  return promoted[promoted.length - 1];
}
