import { prng, recallCorpus, writeWorkload } from './workload.js';

describe('bench workload', () => {
  it('is deterministic for a seed', () => {
    expect(writeWorkload(50)).toEqual(writeWorkload(50));
    expect(writeWorkload(50, 1)).not.toEqual(writeWorkload(50, 2));
    const r = prng(7);
    expect([r(), r()]).toEqual([
      prng(7)(),
      (() => {
        const x = prng(7);
        x();
        return x();
      })(),
    ]);
  });

  it('contains repeats, refinements and negations', () => {
    const turns = writeWorkload(300);
    expect(new Set(turns).size).toBeLessThan(turns.length);
    expect(turns.some((t) => t.includes('every weekend'))).toBe(true);
    expect(turns.some((t) => t.startsWith('I do not'))).toBe(true);
  });

  it('gives the recall benchmark distinct facts with the same mix', () => {
    const facts = recallCorpus(5000, 3);
    expect(new Set(facts).size).toBe(facts.length);
    expect(facts).toEqual(recallCorpus(5000, 3));
    expect(facts.filter((f) => f.startsWith('I lived')).length).toBe(
      writeWorkload(5000, 3).filter((t) => t.startsWith('I lived')).length,
    );
  });
});
