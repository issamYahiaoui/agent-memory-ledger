import { corpusOf, isEvidence, loadQuestions, selectSubset } from './dataset.js';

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
});
