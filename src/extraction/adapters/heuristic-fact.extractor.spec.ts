import { HeuristicFactExtractor } from './heuristic-fact.extractor.js';

describe('HeuristicFactExtractor', () => {
  it('keeps first-person user statements, with their turn index and importance', async () => {
    const facts = await new HeuristicFactExtractor().extract([
      { role: 'assistant', content: 'I can help with that. My name is Ledger.' },
      { role: 'user', content: 'I live in Oslo. Is it cold there? I am allergic to peanuts!' },
      { role: 'user', content: 'The weather is nice.\nMy dog is called Rex' },
    ]);
    expect(facts).toEqual([
      { content: 'I live in Oslo', importance: 0.5, turnIndex: 1 },
      { content: 'I am allergic to peanuts', importance: 0.8, turnIndex: 1 },
      { content: 'My dog is called Rex', importance: 0.5, turnIndex: 2 },
    ]);
  });

  it('returns nothing for a conversation without user facts', async () => {
    expect(
      await new HeuristicFactExtractor().extract([{ role: 'user', content: 'Hello?' }]),
    ).toEqual([]);
  });
});
