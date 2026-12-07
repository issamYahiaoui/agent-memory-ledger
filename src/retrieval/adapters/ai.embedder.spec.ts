import type { AiService } from '@nestjs/ai';
import { InMemorySpendLedger } from '../../budget/adapters/in-memory-spend.ledger.js';
import { LlmBudget } from '../../budget/application/llm-budget.js';
import { LlmBudgetSpentError } from '../../budget/domain/monthly-budget.js';
import { FixedClock } from '../../memories/testing/fixtures.js';
import { AiEmbedder } from './ai.embedder.js';

describe('AiEmbedder', () => {
  it('embeds through AiService.embedMany and keeps input order', async () => {
    const embedMany = vi.fn((options: { values: string[] }) =>
      Promise.resolve({ embeddings: options.values.map((v) => [v.length, 1]) }),
    );
    const embedder = new AiEmbedder(
      { embedMany } as unknown as AiService,
      'text-embedding-3-small',
    );
    expect(await embedder.embed(['ab', 'abc'])).toEqual([
      [2, 1],
      [3, 1],
    ]);
    expect(embedMany).toHaveBeenCalledWith({ values: ['ab', 'abc'], label: 'recall' });
    expect(embedder.model).toBe('text-embedding-3-small');
  });

  it('makes no call for an empty batch', async () => {
    const embedMany = vi.fn();
    const embedder = new AiEmbedder({ embedMany } as unknown as AiService, 'm');
    expect(await embedder.embed([])).toEqual([]);
    expect(embedMany).not.toHaveBeenCalled();
  });

  it('refuses to call the model once the monthly budget is spent', async () => {
    const ledger = new InMemorySpendLedger();
    const budget = new LlmBudget(ledger, new FixedClock(new Date('2026-12-07T00:00:00Z')), 2);
    const embedMany = vi.fn(() => Promise.resolve({ embeddings: [[1]] }));
    const embedder = new AiEmbedder({ embedMany } as unknown as AiService, 'm', budget);

    await embedder.embed(['a']);
    await ledger.add('2026-12', 2);
    await expect(embedder.embed(['b'])).rejects.toBeInstanceOf(LlmBudgetSpentError);
    expect(embedMany).toHaveBeenCalledTimes(1);
  });
});
