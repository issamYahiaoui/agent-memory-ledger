import { z } from 'zod';
import type { ConversationTurn } from '../../src/extraction/domain/conversation.js';
import type { RecallWeights } from '../../src/retrieval/domain/scoring.js';

/** Limits that keep one tab responsive; the API has its own, stricter, request limits. */
export const LIMITS = { subject: 64, turns: 20, turn: 500, query: 300 } as const;

const subject = z
  .string()
  .trim()
  .min(1, 'Enter a subject, for example "ada".')
  .max(LIMITS.subject, `A subject is at most ${LIMITS.subject} characters.`);

const conversation = z
  .string()
  .transform((text) =>
    text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0),
  )
  .pipe(
    z
      .array(z.string().max(LIMITS.turn, `Keep each line under ${LIMITS.turn} characters.`))
      .min(1, 'Write at least one thing the user says, one turn per line.')
      .max(LIMITS.turns, `At most ${LIMITS.turns} lines at a time.`),
  )
  .transform((lines): ConversationTurn[] => lines.map((content) => ({ role: 'user', content })));

const query = z
  .string()
  .trim()
  .min(1, 'Ask something to recall, for example "what does ada drink?".')
  .max(LIMITS.query, `A query is at most ${LIMITS.query} characters.`);

const weight = z.number().min(0).max(1);
const weights = z
  .object({ similarity: weight, recency: weight, importance: weight })
  .refine((w) => w.similarity + w.recency + w.importance > 0, {
    error: 'Give at least one factor a weight above zero.',
  });

export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

function parse<T>(schema: z.ZodType<T>, input: unknown): Parsed<T> {
  const result = schema.safeParse(input);
  return result.success
    ? { ok: true, value: result.data }
    : { ok: false, message: result.error.issues[0]?.message ?? 'Invalid input.' };
}

export const parseSubject = (input: string) => parse(subject, input);
export const parseConversation = (input: string) => parse(conversation, input);
export const parseQuery = (input: string) => parse(query, input);
export const parseWeights = (input: RecallWeights) => parse(weights, input);
