import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { SubjectId, TenantId } from '../src/memories/domain/value-objects.js';
import { DrizzleHnswIndex, hnswIndexName } from '../src/retrieval/adapters/drizzle-hnsw.index.js';
import { DrizzleRecallIndex } from '../src/retrieval/adapters/drizzle-recall.index.js';
import { HashingEmbedder } from '../src/retrieval/adapters/hashing.embedder.js';
import type { Database } from '../src/shared/database/database.js';
import { memories } from '../src/shared/database/schema.js';
import { connectDatabase, resetDatabase } from './support/database.js';

let database: Database;
const model = "it's-model-4";

const indexState = async (name: string) => {
  const { rows } = await database.db.execute<{ valid: boolean; definition: string }>(
    sql`SELECT i.indisvalid AS valid, pg_get_indexdef(i.indexrelid) AS definition
        FROM pg_index i WHERE i.indexrelid = to_regclass(${name})`,
  );
  return rows[0];
};

beforeAll(() => {
  database = connectDatabase();
});

afterAll(async () => {
  await database.db.execute(sql.raw(`DROP INDEX IF EXISTS "${hnswIndexName(model, 4)}"`));
  await database.onModuleDestroy();
});

describe('DrizzleHnswIndex', () => {
  const index = () => new DrizzleHnswIndex(database);

  beforeEach(async () => {
    await database.db.execute(sql.raw(`DROP INDEX IF EXISTS "${hnswIndexName(model, 4)}"`));
  });

  it('creates a partial HNSW index on the cast column for one model, once', async () => {
    expect(await index().ensure(model, 4)).toBe('created');
    const state = await indexState(hnswIndexName(model, 4));
    expect(state?.valid).toBe(true);
    expect(state?.definition).toContain('USING hnsw');
    expect(state?.definition).toContain('(embedding)::vector(4)');
    expect(state?.definition).toContain('vector_cosine_ops');
    // The quote in the model name is escaped, not interpreted.
    expect(state?.definition).toContain(`embedding_model = 'it''s-model-4'::text`);
    expect(await index().ensure(model, 4)).toBe('exists');
  });

  it('rebuilds an index left invalid by a failed concurrent build', async () => {
    await index().ensure(model, 4);
    await database.db.execute(
      sql`UPDATE pg_index SET indisvalid = false WHERE indexrelid = to_regclass(${hnswIndexName(model, 4)})`,
    );
    expect(await index().ensure(model, 4)).toBe('created');
    expect((await indexState(hnswIndexName(model, 4)))?.valid).toBe(true);
  });

  it('refuses dimensions HNSW cannot index', async () => {
    expect(await index().ensure(model, 2001)).toBe('unsupported');
    expect(await indexState(hnswIndexName(model, 2001))).toBeUndefined();
  });
});

describe('DrizzleRecallIndex with an HNSW index', () => {
  const tenantId = TenantId('tenant-a');
  const subjectId = SubjectId('large');
  const embedder = new HashingEmbedder();
  const texts = Array.from({ length: 2000 }, (_, i) =>
    i % 2 === 0
      ? `I like tea number ${i.toString()}`
      : `I lived in Oslo in ${(1990 + i).toString()}`,
  );

  beforeAll(async () => {
    await resetDatabase(database);
    await new DrizzleHnswIndex(database).ensure(embedder.model, embedder.dimensions);
    const vectors = await embedder.embed(texts);
    const now = new Date();
    await database.db.insert(memories).values(
      texts.map((content, i) => ({
        id: randomUUID(),
        tenantId,
        subjectId,
        content,
        importance: 0.5,
        status: 'active' as const,
        contradicts: [],
        version: 1,
        createdAt: now,
        updatedAt: now,
        statedAt: now,
        embedding: vectors[i] ?? [],
        embeddingModel: embedder.model,
      })),
    );
    await database.db.execute(sql`ANALYZE memories`);
  });

  afterAll(async () => {
    await resetDatabase(database);
  });

  it('finds the same nearest memories as an exact scan, closest first', async () => {
    const [vector] = await embedder.embed(['Where did the user live?']);
    const query = { tenantId, subjectId, model: embedder.model, vector: vector ?? [], limit: 50 };
    const approximate = await new DrizzleRecallIndex(database, { efSearch: 100 }).nearest(query);
    const exact = await new DrizzleRecallIndex(database).nearest(query);
    expect(approximate).toHaveLength(50);
    const cosines = approximate.map((c) => c.cosine);
    expect(cosines).toEqual([...cosines].sort((a, b) => b - a));
    // Every result is at least as close as the exact 50th: ties may be broken differently.
    const cutoff = exact.at(-1)?.cosine ?? 1;
    expect(approximate.every((c) => c.cosine >= cutoff - 1e-9)).toBe(true);
  });
});
