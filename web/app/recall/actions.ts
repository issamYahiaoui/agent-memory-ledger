'use server';

import type { RecallResult } from '@agent-memory-ledger/client';
import { z } from 'zod';
import { ledger } from '@/lib/ledger';

export type RecallState =
  | { status: 'idle' }
  | { status: 'error'; message: string }
  | { status: 'done'; query: string; result: RecallResult };

const weight = z.coerce.number().min(0).max(1);
const form = z.object({
  subjectId: z.string().trim().min(1, 'Pick a subject'),
  query: z.string().trim().min(1, 'Type a query'),
  limit: z.coerce.number().int().min(1).max(50),
  similarity: weight,
  recency: weight,
  importance: weight,
});

/** Runs one recall with the weights from the form. */
export async function recall(_: RecallState, data: FormData): Promise<RecallState> {
  const parsed = form.safeParse(Object.fromEntries(data));
  if (!parsed.success) {
    return { status: 'error', message: parsed.error.issues.map((i) => i.message).join('; ') };
  }
  const { subjectId, query, limit, similarity, recency, importance } = parsed.data;
  try {
    const result = await ledger().recall({
      subjectId,
      query,
      limit,
      weights: { similarity, recency, importance },
    });
    return { status: 'done', query, result };
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : String(error) };
  }
}
