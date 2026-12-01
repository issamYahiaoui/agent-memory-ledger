import { AiModule } from '@nestjs/ai';
import { FakeModel } from '@nestjs/ai/testing';
import { Test } from '@nestjs/testing';
import { AiFactExtractor, EXTRACTION_INSTRUCTIONS } from './ai-fact.extractor.js';

/** Integration test of the adapter through the real `@nestjs/ai` module, on its fake model. */
describe('AiFactExtractor', () => {
  async function extractorAnswering(model: FakeModel): Promise<AiFactExtractor> {
    const moduleRef = await Test.createTestingModule({
      imports: [AiModule.forRoot({ models: { default: model }, defaults: { retry: false } })],
      providers: [AiFactExtractor],
    }).compile();
    return moduleRef.get(AiFactExtractor);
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
});
