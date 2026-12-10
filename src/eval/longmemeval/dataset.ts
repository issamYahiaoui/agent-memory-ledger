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
  /** The session's date from `haystack_dates`, when the file has a readable one. */
  readonly occurredAt: Date | undefined;
}

const LONGMEMEVAL_DATE = /^(\d{4})\/(\d{2})\/(\d{2}) \(\w{3}\) (\d{2}):(\d{2})$/u;

/**
 * Reads a LongMemEval date such as `2023/05/20 (Sat) 02:21`. The dataset gives no zone, so it
 * is read as UTC: only the gaps between dates matter for recency. `undefined` when unreadable.
 */
export function parseLongMemEvalDate(text: string | undefined): Date | undefined {
  const m = text === undefined ? null : LONGMEMEVAL_DATE.exec(text.trim());
  if (m === null) return undefined;
  const [year, month, day, hour, minute] = m.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : undefined;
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
    const occurredAt = parseLongMemEvalDate(question.haystack_dates?.[s]);
    return session.flatMap((turn, t) => {
      if (turn.role !== 'user') return [];
      const id = `${sessionId}_${t + 1}`;
      const evidence = !sessionId.includes('answer') || turn.has_answer === true;
      return [
        { id: evidence ? id : id.replace('answer', 'noans'), content: turn.content, occurredAt },
      ];
    });
  });
}

export const isEvidence = (turnId: string): boolean => turnId.includes('answer');
