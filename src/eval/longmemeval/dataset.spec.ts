import {
  corpusOf,
  isEvidence,
  loadQuestions,
  parseLongMemEvalDate,
  selectSubset,
} from './dataset.js';

describe('LongMemEval dataset', () => {
  it('loads, skips abstention questions and picks a stable subset per type', async () => {
    const all = await loadQuestions('eval/fixtures/longmemeval-mini.json');
    expect(all).toHaveLength(3);
    expect(selectSubset(all, 10).map((q) => q.question_id)).toEqual(['mini_002', 'mini_001']);
    expect(selectSubset(all, 1)).toHaveLength(2);
  });

  it('indexes user turns with the official ids and marks only answer turns as evidence', async () => {
    const [q] = await loadQuestions('eval/fixtures/longmemeval-mini.json');
    const corpus = corpusOf(q!);
    expect(corpus.map((t) => t.id)).toEqual([
      'sharegpt_a1_1',
      'sharegpt_a1_3',
      'noans_mini_001_1',
      'answer_mini_001_3',
      'sharegpt_a2_1',
    ]);
    expect(corpus.filter((t) => isEvidence(t.id)).map((t) => t.content)).toEqual([
      'My dog is a beagle called Biscuit.',
    ]);
  });

  it('dates every turn with its session date from haystack_dates', async () => {
    const [q] = await loadQuestions('eval/fixtures/longmemeval-mini.json');
    const dates = corpusOf(q!).map((t) => t.occurredAt?.toISOString());
    expect(dates).toEqual([
      '2023-05-01T09:00:00.000Z',
      '2023-05-01T09:00:00.000Z',
      '2023-05-02T09:00:00.000Z',
      '2023-05-02T09:00:00.000Z',
      '2023-05-03T09:00:00.000Z',
    ]);
    expect(
      corpusOf({ ...q!, haystack_dates: undefined }).every((t) => t.occurredAt === undefined),
    ).toBe(true);
  });

  it('reads LongMemEval dates as UTC and refuses anything else', () => {
    expect(parseLongMemEvalDate('2023/05/20 (Sat) 02:21')?.toISOString()).toBe(
      '2023-05-20T02:21:00.000Z',
    );
    expect(parseLongMemEvalDate(undefined)).toBeUndefined();
    expect(parseLongMemEvalDate('2023-05-20 02:21')).toBeUndefined();
    expect(parseLongMemEvalDate('2023/02/30 (Thu) 10:00')).toBeUndefined();
  });
});
