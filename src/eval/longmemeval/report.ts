import type { EvalSummary, QuestionResult } from './run-eval.js';

const pct = (x: number | undefined) => `${((x ?? 0) * 100).toFixed(1)}%`;
const yes = (x: number) => (x === 1 ? '✓' : '✗');

/** A Markdown report: the summary, then one row per question. */
export function renderReport(
  meta: { dataset: string; sha256: string; perType: number; commit: string; date: string },
  summary: EvalSummary,
  results: readonly QuestionResult[],
): string {
  const lines = [
    '# LongMemEval recall report',
    '',
    `Dataset \`${meta.dataset}\` (sha256 \`${meta.sha256.slice(0, 16)}…\`), first ${meta.perType} non-abstention questions per type: ${summary.questions} questions, ${summary.memories} memories (one per user turn).`,
    `Embedder \`${summary.embedder}\`, commit \`${meta.commit}\`, ${meta.date}.`,
    '',
    '| Level | Recall_all@5 | Recall_any@5 | NDCG@5 | Recall_all@10 | Recall_any@10 | NDCG@10 |',
    '|---|---|---|---|---|---|---|',
    ...(['session', 'turn'] as const).map(
      (level) =>
        `| ${level} | ${[
          'recallAll@5',
          'recallAny@5',
          'ndcgAny@5',
          'recallAll@10',
          'recallAny@10',
          'ndcgAny@10',
        ]
          .map((m) => pct(summary[level][m]))
          .join(' | ')} |`,
    ),
    '',
    `Recall latency over ${summary.questions} questions (embedding the query included): p50 ${summary.recallMs.p50.toFixed(1)} ms, p95 ${summary.recallMs.p95.toFixed(1)} ms.`,
    '',
    '## By question type (session level, k = 5)',
    '',
    '| Type | Questions | Recall_all@5 | Recall_any@5 |',
    '|---|---|---|---|',
    ...Object.entries(summary.byType).map(
      ([type, t]) => `| ${type} | ${t.questions} | ${pct(t.recallAll5)} | ${pct(t.recallAny5)} |`,
    ),
    '',
    '## Per question',
    '',
    '| Question | Type | Memories | all@5 | any@5 | all@10 | Evidence sessions | Top sessions |',
    '|---|---|---|---|---|---|---|---|',
    ...results.map(
      (r) =>
        `| \`${r.questionId}\` ${r.question.replace(/\|/g, '\\|').slice(0, 80)} | ${r.questionType} | ${r.memories} | ${yes(r.session['@5'].recallAll)} | ${yes(r.session['@5'].recallAny)} | ${yes(r.session['@10'].recallAll)} | ${r.evidenceSessions.join(', ')} | ${r.topSessions.slice(0, 5).join(', ')} |`,
    ),
    '',
  ];
  return lines.join('\n');
}
