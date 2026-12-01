import { z } from 'zod';
import { toMemoryResponse, type MemoryResponse } from '../../memories/api/memory.dto.js';
import type { RecallResult } from '../application/recall.js';
import type { ScoreBreakdown } from '../domain/scoring.js';

export const RECALL_MAX_LIMIT = 50;

export const recallBody = z.object({
  subjectId: z.string().min(1),
  query: z.string().trim().min(1).max(4000),
  limit: z.number().int().min(1).max(RECALL_MAX_LIMIT).default(5),
  weights: z
    .object({
      similarity: z.number().min(0).max(1),
      recency: z.number().min(0).max(1),
      importance: z.number().min(0).max(1),
    })
    .optional(),
});
export type RecallBody = z.infer<typeof recallBody>;

export interface RecalledMemoryResponse {
  memory: MemoryResponse;
  score: number;
  breakdown: ScoreBreakdown;
}

export interface RecallResponse {
  embedder: string;
  results: RecalledMemoryResponse[];
}

export function toRecallResponse(result: RecallResult): RecallResponse {
  return {
    embedder: result.embedder,
    results: result.results.map((r) => ({
      memory: toMemoryResponse(r.item),
      score: r.score,
      breakdown: r.breakdown,
    })),
  };
}
