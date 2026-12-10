import { AddMemory } from '../../memories/application/memory-use-cases.js';
import { CONTENT_MAX_LENGTH } from '../../memories/domain/value-objects.js';
import { Recall } from '../../retrieval/application/recall.js';
import { corpusOf, isEvidence, parseLongMemEvalDate, type Question } from './dataset.js';
import {
  evaluateRetrieval,
  evaluateTurnsAsSessions,
  mean,
  type RetrievalMetrics,
} from './metrics.js';

export const RECALL_DEPTH = 50;
const KS = [5, 10] as const;

export interface QuestionResult {
  readonly questionId: string;
  readonly questionType: string;
  readonly question: string;
  readonly memories: number;
  readonly evidenceSessions: string[];
  readonly topSessions: string[];
  readonly session: Record<`@${(typeof KS)[number]}`, RetrievalMetrics>;
  readonly turn: Record<`@${(typeof KS)[number]}`, RetrievalMetrics>;
  readonly recallMs: number;
}

export interface EvalSummary {
  readonly questions: number;
  readonly memories: number;
  readonly embedder: string;
  /** Session level, as the official `print_retrieval_metrics.py` reports. */
  readonly session: Record<string, number>;
  readonly turn: Record<string, number>;
  readonly byType: Record<string, { questions: number; recallAll5: number; recallAny5: number }>;
  readonly recallMs: { p50: number; p95: number };
}

export function percentile(values: readonly number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[rank] ?? 0;
}

/** Truncated to what a memory can hold; LongMemEval has a few very long user turns. */
const asContent = (text: string) => text.trim().slice(0, CONTENT_MAX_LENGTH);

/**
 * Stores every user turn of a question's haystack as a memory of its own subject, dated with its
 * session's date, recalls with the question as of the question's date, and scores the ranking
 * with the official metrics. Turns or questions without a readable date fall back to now.
 */
export async function evaluateQuestion(
  question: Question,
  tenantId: string,
  addMemory: AddMemory,
  recall: Recall,
): Promise<QuestionResult & { embedder: string }> {
  const subjectId = `q:${question.question_id}`.replace(/[^A-Za-z0-9._:@-]/g, '-').slice(0, 128);
  const turns = corpusOf(question).filter((t) => asContent(t.content).length > 0);
  const turnByMemory = new Map<string, string>();
  for (const turn of turns) {
    const memory = await addMemory.execute({
      tenantId,
      subjectId,
      content: asContent(turn.content),
      importance: 0.5,
      reason: `LongMemEval ${turn.id}`,
      statedAt: turn.occurredAt,
    });
    turnByMemory.set(memory.id, turn.id);
  }

  const started = performance.now();
  const result = await recall.execute({
    tenantId,
    subjectId,
    query: asContent(question.question),
    limit: RECALL_DEPTH,
    asOf: parseLongMemEvalDate(question.question_date),
  });
  const recallMs = performance.now() - started;

  const ranked = result.results.flatMap((r) => turnByMemory.get(r.item.id) ?? []);
  const corpus = turns.map((t) => t.id);
  const correct = corpus.filter(isEvidence);
  const metricsAt = (f: typeof evaluateRetrieval) =>
    Object.fromEntries(
      KS.map((k) => [`@${k}`, f(ranked, correct, corpus, k)]),
    ) as QuestionResult['session'];
  const topSessions = [...new Set(ranked.map((id) => id.slice(0, id.lastIndexOf('_'))))].slice(
    0,
    10,
  );

  return {
    questionId: question.question_id,
    questionType: question.question_type,
    question: question.question,
    memories: turns.length,
    evidenceSessions: question.answer_session_ids,
    topSessions,
    session: metricsAt(evaluateTurnsAsSessions),
    turn: metricsAt(evaluateRetrieval),
    recallMs,
    embedder: result.embedder,
  };
}

export function summarise(
  results: readonly (QuestionResult & { embedder: string })[],
): EvalSummary {
  const metric = (level: 'session' | 'turn') =>
    Object.fromEntries(
      KS.flatMap((k) =>
        (['recallAny', 'recallAll', 'ndcgAny'] as const).map((m) => [
          `${m}@${k}`,
          mean(results.map((r) => r[level][`@${k}`][m])),
        ]),
      ),
    );
  const types = [...new Set(results.map((r) => r.questionType))].sort();
  return {
    questions: results.length,
    memories: results.reduce((n, r) => n + r.memories, 0),
    embedder: results[0]?.embedder ?? 'none',
    session: metric('session'),
    turn: metric('turn'),
    byType: Object.fromEntries(
      types.map((t) => {
        const of = results.filter((r) => r.questionType === t);
        return [
          t,
          {
            questions: of.length,
            recallAll5: mean(of.map((r) => r.session['@5'].recallAll)),
            recallAny5: mean(of.map((r) => r.session['@5'].recallAny)),
          },
        ];
      }),
    ),
    recallMs: {
      p50: percentile(
        results.map((r) => r.recallMs),
        50,
      ),
      p95: percentile(
        results.map((r) => r.recallMs),
        95,
      ),
    },
  };
}
