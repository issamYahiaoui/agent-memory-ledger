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
  targetMemoryId: string | null;
  affectedMemoryIds: string[];
  inputs: {
    candidate: { content: string; importance: number };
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
    targetMemoryId: d.targetMemoryId,
    affectedMemoryIds: [...d.affectedMemoryIds],
    inputs: {
      candidate: { ...d.inputs.candidate },
      source: { ...d.inputs.source },
      comparisons: d.inputs.comparisons.map((c) => ({ ...c })),
    },
  };
}
