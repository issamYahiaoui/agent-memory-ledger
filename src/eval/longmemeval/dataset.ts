import { readFile } from 'node:fs/promises';
import { z } from 'zod';

/** One LongMemEval question, as released (fields we use; others are ignored). */
export const questionSchema = z.object({
  question_id: z.string(),
  question_type: z.string(),
  question: z.string(),
  answer: z.unknown(),
  question_date: z.string().optional(),
  haystack_session_ids: z.array(z.string()),
  haystack_dates: z.array(z.string()).optional(),
  haystack_sessions: z.array(
    z.array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string(),
        has_answer: z.boolean().optional(),
      }),
    ),
  ),
  answer_session_ids: z.array(z.string()),
});
export type Question = z.infer<typeof questionSchema>;

export interface CorpusTurn {
  /** `<session id>_<turn number>`, with `answer` replaced by `noans` on non-evidence turns of evidence sessions. */
  readonly id: string;
  readonly content: string;
}

/** Reads and validates a LongMemEval JSON file. */
export async function loadQuestions(path: string): Promise<Question[]> {
  return z.array(questionSchema).parse(JSON.parse(await readFile(path, 'utf8')));
}

/**
 * Abstention questions (`_abs`) have no evidence and are skipped, as in the official retrieval
 * evaluation. Then the first `perType` questions of each type by id, so the subset is stable.
 */
export function selectSubset(questions: readonly Question[], perType: number): Question[] {
  const byType = new Map<string, Question[]>();
  for (const q of questions.filter((q) => !q.question_id.endsWith('_abs'))) {
    byType.set(q.question_type, [...(byType.get(q.question_type) ?? []), q]);
  }
  return [...byType.keys()]
    .sort()
    .flatMap((type) =>
      (byType.get(type) ?? [])
        .sort((a, b) => a.question_id.localeCompare(b.question_id))
        .slice(0, perType),
    );
}

/**
 * The user turns of every haystack session, with the official turn ids. A turn is evidence when
 * its id still contains `answer` (see `process_item_flat_index` in the official code).
 */
export function corpusOf(question: Question): CorpusTurn[] {
  return question.haystack_sessions.flatMap((session, s) => {
    const sessionId = question.haystack_session_ids[s] ?? `session${s}`;
    return session.flatMap((turn, t) => {
      if (turn.role !== 'user') return [];
      const id = `${sessionId}_${t + 1}`;
      const evidence = !sessionId.includes('answer') || turn.has_answer === true;
      return [{ id: evidence ? id : id.replace('answer', 'noans'), content: turn.content }];
    });
  });
}

export const isEvidence = (turnId: string): boolean => turnId.includes('answer');
