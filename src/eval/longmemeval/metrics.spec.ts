import { evaluateRetrieval, evaluateTurnsAsSessions, mean, sessionOf } from './metrics.js';

describe('LongMemEval retrieval metrics', () => {
  const corpus = ['a', 'b', 'c', 'd'];

  it('computes recall_any, recall_all and NDCG at k', () => {
    expect(evaluateRetrieval(['a', 'b', 'c', 'd'], ['a'], corpus, 1)).toEqual({
      recallAny: 1,
      recallAll: 1,
      ndcgAny: 1,
    });
    const m = evaluateRetrieval(['b', 'a', 'c', 'd'], ['a', 'c'], corpus, 2);
    expect(m.recallAny).toBe(1);
    expect(m.recallAll).toBe(0);
    // DCG = 0 + 1/log2(2) = 1; ideal = 1 + 1/log2(2) = 2.
    expect(m.ndcgAny).toBeCloseTo(0.5);
    expect(evaluateRetrieval(['b'], ['a'], corpus, 1).recallAny).toBe(0);
    expect(evaluateRetrieval(['b'], [], corpus, 1)).toEqual({
      recallAny: 0,
      recallAll: 0,
      ndcgAny: 0,
    });
  });

  it('scores a turn ranking at session level, widening k to k distinct sessions', () => {
    expect(sessionOf('answer_x1_3')).toBe('answer_x1');
    const turns = ['s1_1', 's1_2', 's1_3', 's2_1', 'ev_2', 's3_1'];
    const ranked = ['s1_1', 's1_2', 's1_3', 's2_1', 'ev_2', 's3_1'];
    // At k=2 the first two distinct sessions are s1 and s2: the evidence session is missed.
    expect(evaluateTurnsAsSessions(ranked, ['ev_2'], turns, 2).recallAll).toBe(0);
    // At k=3 the window grows to cover s1, s2 and ev.
    expect(evaluateTurnsAsSessions(ranked, ['ev_2'], turns, 3).recallAll).toBe(1);
  });

  it('averages', () => {
    expect(mean([1, 0, 1, 0])).toBe(0.5);
    expect(mean([])).toBe(0);
  });
});
