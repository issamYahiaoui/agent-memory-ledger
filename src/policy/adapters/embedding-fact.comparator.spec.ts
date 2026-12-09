import type { MemorySnapshot } from '../../memories/domain/memory.js';
import { Memory } from '../../memories/domain/memory.js';
import { Importance, MemoryContent } from '../../memories/domain/value-objects.js';
import { newMemory, SequentialIds, stamp } from '../../memories/testing/fixtures.js';
import { HashingEmbedder } from '../../retrieval/adapters/hashing.embedder.js';
import { Embedder } from '../../retrieval/application/ports.js';
import type { Relation } from '../domain/comparison.js';
import { EmbeddingFactComparator } from './embedding-fact.comparator.js';
import { LexicalFactComparator } from './lexical-fact.comparator.js';

const ids = new SequentialIds();
const stored = (content: string): MemorySnapshot =>
  Memory.add(newMemory(ids, { content: MemoryContent(content) }), stamp(ids)).snapshot;
const candidate = (content: string) => ({
  content: MemoryContent(content),
  importance: Importance(0.5),
});

/** Stands in for a real model: fixed vectors, so a paraphrase can share no words at all. */
class TableEmbedder extends Embedder {
  readonly model = 'table-3';
  readonly dimensions = 3;
  calls: string[][] = [];
  constructor(private readonly table: Record<string, number[]>) {
    super();
  }
  embed(texts: readonly string[]): Promise<number[][]> {
    this.calls.push([...texts]);
    return Promise.resolve(texts.map((t) => this.table[t] ?? [0, 0, 1]));
  }
}

async function relate(
  comparator: { compare: EmbeddingFactComparator['compare'] },
  a: string,
  b: string,
) {
  const [comparison] = await comparator.compare(candidate(a), [stored(b)]);
  return comparison!;
}

describe('EmbeddingFactComparator on the hashing embedder', () => {
  const comparator = new EmbeddingFactComparator(new HashingEmbedder());

  it.each<[string, string, Relation]>([
    ['Lives in Lyon', 'Lives in Paris', 'contradiction'],
    ['Works at Globex', 'Works at Acme', 'contradiction'],
    ['The user prefers green tea.', 'Prefers green tea', 'duplicate'],
    ['Prefers green tea in the morning', 'Prefers green tea', 'refinement'],
    ['The dog Rex is a beagle', 'Has a dog named Rex', 'complement'],
    ['Hates green tea', 'Likes green tea', 'contradiction'],
    ["Doesn't drink coffee", 'Drinks coffee', 'contradiction'],
    ['Works as a nurse in Oslo', 'Prefers green tea', 'unrelated'],
    ['I like coffee number 12', 'I like tea number 5', 'unrelated'],
  ])('%j against %j is %s', async (incoming, existing, relation) => {
    expect((await relate(comparator, incoming, existing)).relation).toBe(relation);
  });

  it('catches the value change the lexical comparator would merge', async () => {
    const lexical = await relate(new LexicalFactComparator(), 'Lives in Lyon', 'Lives in Paris');
    expect(lexical.relation).toBe('complement');
  });

  it('reports the cosine similarity, clipped at 0 and rounded to 3 places', async () => {
    const related = await relate(comparator, 'Lives in Lyon', 'Lives in Paris');
    expect(related.similarity).toBe(0.53);
    const opposite = await relate(comparator, 'Works as a nurse in Oslo', 'Prefers green tea');
    expect(opposite.similarity).toBe(0);
  });
});

describe('EmbeddingFactComparator on a model that sees paraphrases', () => {
  const table = {
    'Owns a cat': [1, 0, 0],
    'Has a pet cat': [0.95, 0.31, 0],
    'Owns a dog': [0.7, 0.71, 0],
  };

  it('rejects a paraphrase with few shared words as a duplicate', async () => {
    const comparator = new EmbeddingFactComparator(new TableEmbedder(table));
    const comparison = await relate(comparator, 'Has a pet cat', 'Owns a cat');
    expect(comparison.relation).toBe('duplicate');
    expect(comparison.similarity).toBe(0.951);
    const lexical = await relate(new LexicalFactComparator(), 'Has a pet cat', 'Owns a cat');
    expect(lexical.relation).not.toBe('duplicate');
  });

  it('marks a changed value as a contradiction even when the vectors are close', async () => {
    const comparator = new EmbeddingFactComparator(new TableEmbedder(table));
    expect((await relate(comparator, 'Owns a dog', 'Owns a cat')).relation).toBe('contradiction');
  });

  it('honours configured thresholds', async () => {
    const strict = new EmbeddingFactComparator(new TableEmbedder(table), {
      related: 0.5,
      duplicate: 0.99,
      contradiction: 0.6,
    });
    expect((await relate(strict, 'Has a pet cat', 'Owns a cat')).relation).toBe('complement');
  });

  it('embeds each text once and returns one comparison per memory, in order', async () => {
    const embedder = new TableEmbedder(table);
    const comparator = new EmbeddingFactComparator(embedder);
    const memories = [stored('Owns a cat'), stored('Owns a dog')];
    const first = await comparator.compare(candidate('Has a pet cat'), memories);
    await comparator.compare(candidate('Has a pet cat'), memories);
    expect(first.map((c) => c.memoryId)).toEqual(memories.map((m) => m.id));
    expect(embedder.calls).toEqual([['Has a pet cat', 'Owns a cat', 'Owns a dog']]);
  });
});
