import { AiModule, AiService } from '@nestjs/ai';
import { FakeModel } from '@nestjs/ai/testing';
import { Test } from '@nestjs/testing';
import { InMemorySpendLedger } from '../../budget/adapters/in-memory-spend.ledger.js';
import { LlmBudget } from '../../budget/application/llm-budget.js';
import { FixedClock } from '../../memories/testing/fixtures.js';
import { AiFactMerger, MERGE_INSTRUCTIONS } from './ai-fact.merger.js';
import { JoinFactMerger } from './join-fact.merger.js';

/** Integration test of the adapter through the real `@nestjs/ai` module, on its fake model. */
describe('AiFactMerger', () => {
  async function mergerAnswering(model: FakeModel, budget?: LlmBudget): Promise<AiFactMerger> {
    const moduleRef = await Test.createTestingModule({
      imports: [
        AiModule.forRoot({
          // USD per million tokens: the fake model's default 10 + 10 tokens cost 0.0011.
          models: { default: { model, pricing: { input: 10, output: 100 } } },
          defaults: { retry: false },
          onUsage: (event) => budget?.record(event.cost),
        }),
      ],
    }).compile();
    return new AiFactMerger(moduleRef.get(AiService), {
      ...(budget && { budget }),
      fallback: new JoinFactMerger(),
    });
  }

  const answer = { object: { statement: 'Has a beagle named Rex' } };

  it('sends both statements and returns the one statement the model wrote', async () => {
    const model = new FakeModel([answer]);
    const merger = await mergerAnswering(model);

    expect(await merger.merge('Has a dog named Rex', 'The dog Rex is a beagle')).toEqual({
      content: 'Has a beagle named Rex',
      merger: 'llm',
    });
    expect(model.lastCall?.instructions).toBe(MERGE_INSTRUCTIONS);
    expect(model.lastCall?.lastUserMessage).toBe(
      'Stored fact: Has a dog named Rex\nNew fact: The dog Rex is a beagle',
    );
  });

  it('rejects an empty statement', async () => {
    const merger = await mergerAnswering(new FakeModel([{ object: { statement: '  ' } }]));
    await expect(merger.merge('a', 'b')).rejects.toThrow();
  });

  it('joins the statements, under the join name, once the month is spent', async () => {
    const budget = new LlmBudget(
      new InMemorySpendLedger(),
      new FixedClock(new Date('2026-12-07T10:00:00Z')),
      0,
    );
    const model = new FakeModel([answer]);
    const merger = await mergerAnswering(model, budget);

    expect(await merger.merge('Has a dog named Rex', 'The dog Rex is a beagle')).toEqual({
      content: 'Has a dog named Rex; The dog Rex is a beagle',
      merger: 'join',
    });
    expect(model.calls).toHaveLength(0);
  });
});
