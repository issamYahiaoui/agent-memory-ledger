import { InMemoryMemoryRepository } from '../../memories/adapters/in-memory-memory.repository.js';
import { Memory } from '../../memories/domain/memory.js';
import {
  Importance,
  MemoryContent,
  Provenance,
  SubjectId,
  TenantId,
} from '../../memories/domain/value-objects.js';
import { FixedClock, newMemory, SequentialIds, stamp } from '../../memories/testing/fixtures.js';
import { HashingEmbedder } from '../adapters/hashing.embedder.js';
import { InMemoryRecallIndex } from '../adapters/in-memory-recall.index.js';
import { Embedder } from './ports.js';
import { EmbeddingDimensionMismatchError, Recall } from './recall.js';

class CountingEmbedder extends Embedder {
  readonly inner = new HashingEmbedder();
  readonly model = this.inner.model;
  readonly dimensions = this.inner.dimensions;
  texts: string[] = [];

  embed(texts: readonly string[]): Promise<number[][]> {
    this.texts.push(...texts);
    return this.inner.embed(texts);
  }
}

describe('Recall', () => {
  const settings = {
    weights: { similarity: 0.6, recency: 0.2, importance: 0.2 },
    halfLifeDays: 30,
  };

  const setup = () => {
    const ids = new SequentialIds();
    const repo = new InMemoryMemoryRepository();
    const embedder = new CountingEmbedder();
    const recall = new Recall(new InMemoryRecallIndex(repo), embedder, new FixedClock(), settings);
    const remember = async (content: string, importance = 0.5, tenant = 'tenant-a') => {
      const memory = Memory.add(
        newMemory(ids, {
          content: MemoryContent(content),
          importance: Importance(importance),
          tenantId: TenantId(tenant),
        }),
        stamp(ids),
      );
      await repo.save(memory);
      return memory;
    };
    return { ids, repo, embedder, recall, remember };
  };

  const ask = (recall: Recall, query: string, extra: object = {}) =>
    recall.execute({ tenantId: 'tenant-a', subjectId: 'user-1', query, limit: 3, ...extra });

  it('ranks the most similar memory first and explains its score', async () => {
    const { recall, remember } = setup();
    await remember('Works night shifts at the hospital');
    await remember('Prefers green tea in the morning');
    await remember('Has a dog called Biscuit');

    const { embedder, results } = await ask(recall, 'What tea does the user drink?');
    expect(embedder).toBe('hashing-256');
    expect(results[0]?.item.content).toBe('Prefers green tea in the morning');
    const top = results[0];
    expect(top?.breakdown.similarity.value).toBeGreaterThan(0);
    expect(top?.score).toBeCloseTo(
      (top?.breakdown.similarity.contribution ?? 0) +
        (top?.breakdown.recency.contribution ?? 0) +
        (top?.breakdown.importance.contribution ?? 0),
    );
  });

  it('embeds each memory once and re-embeds it after its content changes', async () => {
    const { ids, repo, embedder, recall, remember } = setup();
    const memory = await remember('Prefers green tea');
    await ask(recall, 'tea');
    await ask(recall, 'coffee');
    expect(embedder.texts).toEqual(['Prefers green tea', 'tea', 'coffee']);

    memory.update(
      MemoryContent('Prefers black coffee'),
      Importance(0.5),
      Provenance('api', 'changed their mind'),
      stamp(ids),
    );
    await repo.save(memory);
    const { results } = await ask(recall, 'coffee');
    expect(embedder.texts).toContain('Prefers black coffee');
    expect(results[0]?.item.content).toBe('Prefers black coffee');
  });

  it('only recalls active memories of the calling tenant and subject', async () => {
    const { ids, repo, recall, remember } = setup();
    await remember('Prefers green tea', 0.5, 'tenant-b');
    const forgotten = await remember('Drinks tea with honey');
    forgotten.forget(Provenance('api', 'user asked'), stamp(ids));
    await repo.save(forgotten);

    const { results } = await ask(recall, 'tea');
    expect(results).toEqual([]);
    const other = await recall.execute({
      tenantId: 'tenant-b',
      subjectId: SubjectId('user-2'),
      query: 'tea',
      limit: 3,
    });
    expect(other.results).toEqual([]);
  });

  it('applies per-call weights', async () => {
    const { recall, remember } = setup();
    await remember('Prefers green tea', 0.1);
    await remember('Allergic to peanuts', 1);
    const byImportance = await ask(recall, 'tea', {
      weights: { similarity: 0, recency: 0, importance: 1 },
    });
    expect(byImportance.results[0]?.item.content).toBe('Allergic to peanuts');
    expect(byImportance.results[0]?.breakdown.similarity.weight).toBe(0);
  });

  it('measures recency from when each fact was stated, as of the given time', async () => {
    const { ids, repo, recall } = setup();
    const askedAt = new Date('2023-05-31T00:00:00.000Z');
    const dated = async (content: string, statedAt: Date) => {
      await repo.save(
        Memory.add(newMemory(ids, { content: MemoryContent(content), statedAt }), stamp(ids)),
      );
    };
    await dated('Lives in Paris', new Date('2023-05-01T00:00:00.000Z'));
    await dated('Lives in Lyon', new Date('2023-05-31T00:00:00.000Z'));

    const { results } = await ask(recall, 'Where does the user live?', { asOf: askedAt });
    // Both were written today; only the time they were said tells them apart.
    expect(results.map((r) => r.item.content)).toEqual(['Lives in Lyon', 'Lives in Paris']);
    expect(results[0]?.breakdown.recency).toMatchObject({ ageDays: 0, value: 1 });
    expect(results[1]?.breakdown.recency.ageDays).toBeCloseTo(30);
    expect(results[1]?.breakdown.recency.value).toBeCloseTo(0.5);
  });

  it('honours the limit', async () => {
    const { recall, remember } = setup();
    for (const n of [1, 2, 3, 4, 5]) await remember(`Tea fact number ${n}`);
    expect((await ask(recall, 'tea')).results).toHaveLength(3);
  });

  it('refuses vectors of another length than the embedder states', async () => {
    const { repo, remember } = setup();
    await remember('Prefers green tea');
    // Claims 1,536 dimensions, as a misconfigured EMBEDDING_DIMENSIONS would, but returns 256.
    const misconfigured = new (class extends CountingEmbedder {
      override readonly dimensions = 1536;
    })();
    const recall = new Recall(
      new InMemoryRecallIndex(repo),
      misconfigured,
      new FixedClock(),
      settings,
    );
    await expect(ask(recall, 'tea')).rejects.toThrow(EmbeddingDimensionMismatchError);
    await expect(ask(recall, 'tea')).rejects.toThrow(
      /returned 256 dimensions, configured for 1536/,
    );
  });
});
