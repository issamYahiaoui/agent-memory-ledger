import { AiModule, AiService } from '@nestjs/ai';
import { FakeModel } from '@nestjs/ai/testing';
import { Test } from '@nestjs/testing';
import { InMemorySpendLedger } from '../../budget/adapters/in-memory-spend.ledger.js';
import { LlmBudget } from '../../budget/application/llm-budget.js';
import { FixedClock } from '../../memories/testing/fixtures.js';
import { AiFactExtractor, EXTRACTION_INSTRUCTIONS } from './ai-fact.extractor.js';
import { HeuristicFactExtractor } from './heuristic-fact.extractor.js';

/** Integration test of the adapter through the real `@nestjs/ai` module, on its fake model. */
describe('AiFactExtractor', () => {
  async function extractorAnswering(
    model: FakeModel,
    budget?: LlmBudget,
  ): Promise<AiFactExtractor> {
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
    return new AiFactExtractor(moduleRef.get(AiService), {
      ...(budget && { budget }),
      fallback: new HeuristicFactExtractor(),
    });
  }

  it('sends the turns with their index and returns the validated facts', async () => {
    const model = new FakeModel([
      {
        object: {
          facts: [
            { content: 'Lives in Oslo', importance: 0.6, turnIndex: 0 },
            { content: 'Is allergic to peanuts', importance: 1, turnIndex: 7 },
          ],
        },
      },
    ]);
    const extractor = await extractorAnswering(model);

    const facts = await extractor.extract([
      { role: 'user', content: 'I live in Oslo' },
      { role: 'assistant', content: 'Noted.' },
    ]);

    expect(facts).toEqual([
      { content: 'Lives in Oslo', importance: 0.6, turnIndex: 0 },
      // An index outside the conversation is dropped rather than trusted.
      { content: 'Is allergic to peanuts', importance: 1, turnIndex: null },
    ]);
    expect(model.lastCall?.instructions).toBe(EXTRACTION_INSTRUCTIONS);
    expect(model.lastCall?.lastUserMessage).toBe('[0] user: I live in Oslo\n[1] assistant: Noted.');
  });

  it('rejects an answer that does not match the schema', async () => {
    const extractor = await extractorAnswering(
      new FakeModel([{ object: { facts: [{ content: 'x', importance: 7, turnIndex: 0 }] } }]),
    );
    await expect(extractor.extract([{ role: 'user', content: 'hi' }])).rejects.toThrow();
  });

  it('does not call the model for an empty conversation', async () => {
    const model = new FakeModel([]);
    expect(await (await extractorAnswering(model)).extract([])).toEqual([]);
    expect(model.calls).toHaveLength(0);
  });

  describe('with a monthly budget', () => {
    const answer = {
      object: { facts: [{ content: 'Lives in Oslo', importance: 0.6, turnIndex: 0 }] },
    };
    const turns = [{ role: 'user' as const, content: 'I live in Oslo and I like green tea.' }];

    function budgetOf(limitUsd: number, ledger = new InMemorySpendLedger()) {
      return new LlmBudget(ledger, new FixedClock(new Date('2026-12-07T10:00:00Z')), limitUsd);
    }

    it('calls the model while the month has budget left, and records what it cost', async () => {
      const ledger = new InMemorySpendLedger();
      const model = new FakeModel([answer]);
      const extractor = await extractorAnswering(model, budgetOf(1, ledger));

      expect(await extractor.extract(turns)).toEqual(answer.object.facts);
      expect(model.calls).toHaveLength(1);
      expect(await ledger.spent('2026-12')).toBeCloseTo(0.0011, 10);
    });

    it('stops calling the model once the month is spent and extracts heuristically', async () => {
      const model = new FakeModel([answer, answer]);
      // The first call costs 0.0011: it fits, and spends the budget.
      const extractor = await extractorAnswering(model, budgetOf(0.001));

      await extractor.extract(turns);
      const facts = await extractor.extract(turns);

      // @nestjs/ai refused the second call before it reached the model.
      expect(model.calls).toHaveLength(1);
      expect(facts.length).toBeGreaterThan(0);
      expect(facts).toEqual(await new HeuristicFactExtractor().extract(turns));
    });

    it('never calls the model with a zero budget', async () => {
      const model = new FakeModel([answer]);
      const extractor = await extractorAnswering(model, budgetOf(0));
      await extractor.extract(turns);
      expect(model.calls).toHaveLength(0);
    });

    it('starts again in a new month', async () => {
      const ledger = new InMemorySpendLedger();
      await ledger.add('2026-11', 5);
      const model = new FakeModel([answer]);
      await (await extractorAnswering(model, budgetOf(1, ledger))).extract(turns);
      expect(model.calls).toHaveLength(1);
    });
  });
});
