import { afterEach, describe, expect, it } from 'vitest';
import { createPlaygroundLedger, type PlaygroundLedger } from './playground-ledger.js';

const say = (...lines: string[]) => lines.map((content) => ({ role: 'user' as const, content }));

describe('the playground ledger on PGlite', () => {
  let ledger: PlaygroundLedger | undefined;

  afterEach(async () => {
    await ledger?.close();
    ledger = undefined;
  });

  it('records a decision per fact, rejecting a duplicate with the memory it matched', async () => {
    ledger = await createPlaygroundLedger();
    const result = await ledger.remember(
      'ada',
      say(
        'I like green tea in the morning.',
        'I like green tea in the morning.',
        'I am allergic to peanuts.',
      ),
    );
    expect(result.decisions.map((d) => d.kind)).toEqual(['add', 'reject', 'add']);
    const [first, duplicate] = result.decisions;
    expect(duplicate?.targetMemoryId).toBe(first?.affectedMemoryIds[0]);
    expect(await ledger.decisions('ada')).toHaveLength(3);
    expect((await ledger.memories('ada')).map((m) => m.content).sort()).toEqual([
      'I am allergic to peanuts',
      'I like green tea in the morning',
    ]);
  });

  it('recalls through pgvector with a score breakdown that adds up', async () => {
    ledger = await createPlaygroundLedger();
    await ledger.remember('ada', say('I like green tea in the morning.', 'I live in Lyon.'));
    const { embedder, results } = await ledger.recall('ada', 'what tea does ada drink?');
    expect(embedder).toBe('hashing-256');
    expect(results[0]?.item.content).toBe('I like green tea in the morning');
    for (const r of results) {
      const { similarity, recency, importance } = r.breakdown;
      expect(similarity.contribution + recency.contribution + importance.contribution).toBeCloseTo(
        r.score,
        6,
      );
    }
  });

  it('re-ranks with the weights a visitor sets', async () => {
    ledger = await createPlaygroundLedger();
    await ledger.remember('ada', say('I like green tea.', 'I am always allergic to peanuts.'));
    const byImportance = await ledger.recall('ada', 'green tea', {
      similarity: 0,
      recency: 0,
      importance: 1,
    });
    expect(byImportance.results[0]?.item.content).toBe('I am always allergic to peanuts');
  });

  it('marks a changed value as a contradiction with the embedding comparator', async () => {
    ledger = await createPlaygroundLedger({ comparator: 'embedding' });
    await ledger.remember('ada', say('I live in Paris.'));
    const { decisions } = await ledger.remember('ada', say('I live in Lyon.'));
    expect(decisions.map((d) => d.kind)).toEqual(['contradiction']);
  });

  it('forgets with a confirmed token and keeps the event, not the content', async () => {
    ledger = await createPlaygroundLedger();
    const { decisions } = await ledger.remember('ada', say('I am allergic to peanuts.'));
    const id = decisions[0]?.affectedMemoryIds[0] ?? '';
    const result = await ledger.forget(id, 'asked to forget');
    expect(result.status).toBe('forgotten');
    const [memory] = await ledger.memories('ada');
    expect(memory?.status).toBe('forgotten');
    expect(memory?.content).not.toContain('peanuts');
    expect((await ledger.history(id)).map((e) => e.type)).toEqual([
      'MemoryAdded',
      'MemoryForgotten',
    ]);
    expect((await ledger.recall('ada', 'peanuts')).results).toHaveLength(0);
  });
});
