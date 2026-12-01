import type { MemorySnapshot } from '../../memories/domain/memory.js';
import { Memory } from '../../memories/domain/memory.js';
import { Importance, MemoryContent } from '../../memories/domain/value-objects.js';
import { newMemory, SequentialIds, stamp } from '../../memories/testing/fixtures.js';
import type { Relation } from '../domain/comparison.js';
import { LexicalFactComparator } from './lexical-fact.comparator.js';

const ids = new SequentialIds();
const stored = (content: string): MemorySnapshot =>
  Memory.add(newMemory(ids, { content: MemoryContent(content) }), stamp(ids)).snapshot;

async function relate(incoming: string, existing: string) {
  const [comparison] = await new LexicalFactComparator().compare(
    { content: MemoryContent(incoming), importance: Importance(0.5) },
    [stored(existing)],
  );
  return comparison!;
}

describe('LexicalFactComparator', () => {
  it.each<[string, string, Relation]>([
    ['Prefers green tea', 'prefers green tea.', 'duplicate'],
    ['Prefers green tea in the morning', 'Prefers green tea', 'refinement'],
    ['The dog Rex is a beagle', 'Has a dog named Rex', 'complement'],
    ['Hates green tea', 'Likes green tea', 'contradiction'],
    ["Doesn't drink coffee", 'Drinks coffee', 'contradiction'],
    ['Works as a nurse in Oslo', 'Prefers green tea', 'unrelated'],
    ['Never travels by plane to visit family', 'Travels by train', 'unrelated'],
  ])('%j against %j is %s', async (incoming, existing, relation) => {
    expect((await relate(incoming, existing)).relation).toBe(relation);
  });

  it('reports Jaccard similarity over content words, rounded to 3 places', async () => {
    const comparison = await relate('Prefers green tea in the morning', 'Prefers green tea');
    expect(comparison.similarity).toBe(0.667);
  });

  it('returns one comparison per memory, in the order given', async () => {
    const memories = [stored('Likes jazz'), stored('Lives in Oslo')];
    const result = await new LexicalFactComparator().compare(
      { content: MemoryContent('Likes jazz'), importance: Importance(0.5) },
      memories,
    );
    expect(result.map((c) => c.memoryId)).toEqual(memories.map((m) => m.id));
  });
});
