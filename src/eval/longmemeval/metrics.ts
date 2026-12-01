/**
 * Retrieval metrics as LongMemEval computes them (src/retrieval/eval_utils.py in
 * github.com/xiaowu0162/LongMemEval): recall_any, recall_all and NDCG over the top k, and the
 * turn-to-session conversion that widens k until it covers k distinct sessions.
 */
export interface RetrievalMetrics {
  readonly recallAny: number;
  readonly recallAll: number;
  readonly ndcgAny: number;
}

function dcg(relevances: readonly number[], k: number): number {
  return relevances
    .slice(0, k)
    .reduce((sum, rel, i) => sum + (i === 0 ? rel : rel / Math.log2(i + 1)), 0);
}

/**
 * @param ranked corpus ids in ranked order (best first)
 * @param correct the ids that hold the evidence
 * @param corpus every id in the corpus (for the ideal ranking)
 */
export function evaluateRetrieval(
  ranked: readonly string[],
  correct: readonly string[],
  corpus: readonly string[],
  k: number,
): RetrievalMetrics {
  const top = new Set(ranked.slice(0, k));
  const relevant = new Set(correct);
  const ideal = corpus.map((id) => (relevant.has(id) ? 1 : 0)).sort((a, b) => b - a);
  const idealDcg = dcg(ideal, k);
  const actualDcg = dcg(
    ranked.map((id) => (relevant.has(id) ? 1 : 0)),
    k,
  );
  return {
    recallAny: correct.some((id) => top.has(id)) ? 1 : 0,
    recallAll: correct.length > 0 && correct.every((id) => top.has(id)) ? 1 : 0,
    ndcgAny: idealDcg === 0 ? 0 : actualDcg / idealDcg,
  };
}

/** `<session id>_<turn number>` → `<session id>` */
export function sessionOf(turnId: string): string {
  return turnId.slice(0, turnId.lastIndexOf('_'));
}

/** Turn-level ranking scored at session level, as `evaluate_retrieval_turn2session` does. */
export function evaluateTurnsAsSessions(
  ranked: readonly string[],
  correct: readonly string[],
  corpus: readonly string[],
  k: number,
): RetrievalMetrics {
  const rankedSessions = ranked.map(sessionOf);
  const correctSessions = [...new Set(correct.map(sessionOf))];
  const corpusSessions = corpus.map(sessionOf);
  let effectiveK = k;
  const distinct = (n: number) => new Set(rankedSessions.slice(0, n)).size;
  while (effectiveK <= rankedSessions.length && distinct(effectiveK) < k) {
    effectiveK += 1;
  }
  return evaluateRetrieval(rankedSessions, correctSessions, corpusSessions, effectiveK);
}

export function mean(values: readonly number[]): number {
  return values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length;
}
