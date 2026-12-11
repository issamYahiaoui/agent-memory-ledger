import { z } from 'zod';
import type { PolicyDecision } from '../domain/decision.js';

export const listDecisionsQuery = z.object({ subjectId: z.string().min(1) });
export type ListDecisionsQuery = z.infer<typeof listDecisionsQuery>;

export interface DecisionResponse {
  decisionId: string;
  subjectId: string;
  occurredAt: string;
  kind: string;
  reason: string;
  /** The merger's statement and name for a complement (`join` or `llm`); otherwise `null`. */
  merge: { content: string; merger: string } | null;
  targetMemoryId: string | null;
  affectedMemoryIds: string[];
  inputs: {
    /** `statedAt` is `null` when the fact came without a time and counts as said when written. */
    candidate: { content: string; importance: number; statedAt: string | null };
    source: { extractionId: string; turnIndex: number | null };
    comparisons: { memoryId: string; content: string; similarity: number; relation: string }[];
  };
}

export function toDecisionResponse(d: PolicyDecision): DecisionResponse {
  return {
    decisionId: d.decisionId,
    subjectId: d.subjectId,
    occurredAt: d.occurredAt.toISOString(),
    kind: d.kind,
    reason: d.reason,
    merge: d.merge === null ? null : { ...d.merge },
    targetMemoryId: d.targetMemoryId,
    affectedMemoryIds: [...d.affectedMemoryIds],
    inputs: {
      candidate: {
        content: d.inputs.candidate.content,
        importance: d.inputs.candidate.importance,
        statedAt: d.inputs.candidate.statedAt?.toISOString() ?? null,
      },
      source: { ...d.inputs.source },
      comparisons: d.inputs.comparisons.map((c) => ({ ...c })),
    },
  };
}
