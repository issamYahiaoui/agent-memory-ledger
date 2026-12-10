import { z } from 'zod';
import { toDecisionResponse, type DecisionResponse } from '../../policy/api/decision.dto.js';
import type { IngestConversationResult } from '../application/ingest-conversation.js';
import { statedAtSchema } from '../../memories/api/memory.dto.js';

export const ingestConversationBody = z.object({
  subjectId: z.string().min(1),
  turns: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().min(1),
        /** When the turn was said; recall measures recency from it. Defaults to now. */
        occurredAt: statedAtSchema.optional(),
      }),
    )
    .min(1)
    .max(200),
});
export type IngestConversationBody = z.infer<typeof ingestConversationBody>;

export interface IngestConversationResponse {
  extractionId: string;
  decisions: DecisionResponse[];
}

export function toIngestResponse(r: IngestConversationResult): IngestConversationResponse {
  return { extractionId: r.extractionId, decisions: r.decisions.map(toDecisionResponse) };
}
