import { DrizzleApiKeyStore } from '../src/auth/adapters/drizzle-api-key.store.js';
import { AuthenticateApiKey, RegisterApiKey } from '../src/auth/application/auth-use-cases.js';
import { DrizzleMemoryRepository } from '../src/memories/adapters/drizzle-memory.repository.js';
import { Memory } from '../src/memories/domain/memory.js';
import {
  Importance,
  MemoryContent,
  Provenance,
  SubjectId,
  TenantId,
} from '../src/memories/domain/value-objects.js';
import { FixedClock, newMemory, SequentialIds, stamp } from '../src/memories/testing/fixtures.js';
import { DrizzleRecallIndex } from '../src/retrieval/adapters/drizzle-recall.index.js';
import type { Database } from '../src/shared/database/database.js';
import { connectDatabase, resetDatabase } from './support/database.js';

let database: Database;
const tenantId = TenantId('tenant-a');
const subjectId = SubjectId('user-1');

beforeAll(() => {
  database = connectDatabase();
});

afterAll(async () => {
  await database.onModuleDestroy();
});

describe('DrizzleRecallIndex', () => {
  let ids: SequentialIds;
  let repo: DrizzleMemoryRepository;
  let index: DrizzleRecallIndex;

  beforeEach(async () => {
    await resetDatabase(database);
    ids = new SequentialIds();
    repo = new DrizzleMemoryRepository(database);
    index = new DrizzleRecallIndex(database);
  });

  const add = async (content: string, tenant = tenantId) => {
    const m = Memory.add(
      newMemory(ids, { content: MemoryContent(content), tenantId: tenant }),
      stamp(ids, new FixedClock()),
    );
    await repo.save(m);
    return m;
  };

  it('lists memories without an embedding for the model, then none once stored', async () => {
    const tea = await add('Prefers tea');
    await add('Prefers tea', TenantId('tenant-b'));
    const stale = await index.staleEmbeddings(tenantId, subjectId, 'm1');
    expect(stale).toEqual([{ id: tea.snapshot.id, content: 'Prefers tea' }]);

    await index.storeEmbeddings(tenantId, 'm1', [{ ...stale[0]!, vector: [1, 0, 0] }]);
    expect(await index.staleEmbeddings(tenantId, subjectId, 'm1')).toEqual([]);
    // Another embedder means another vector space.
    expect(await index.staleEmbeddings(tenantId, subjectId, 'm2')).toHaveLength(1);
  });

  it('returns the nearest memories by cosine, scoped to tenant and model', async () => {
    const a = await add('A');
    const b = await add('B');
    await index.storeEmbeddings(tenantId, 'm1', [
      { id: a.snapshot.id, content: 'A', vector: [1, 0] },
      { id: b.snapshot.id, content: 'B', vector: [0.6, 0.8] },
    ]);
    const nearest = await index.nearest({
      tenantId,
      subjectId,
      model: 'm1',
      vector: [0, 1],
      limit: 5,
    });
    expect(nearest.map((c) => c.item.content)).toEqual(['B', 'A']);
    expect(nearest[0]?.cosine).toBeCloseTo(0.8);
    expect(nearest[1]?.cosine).toBeCloseTo(0);
    expect(
      await index.nearest({
        tenantId: TenantId('tenant-b'),
        subjectId,
        model: 'm1',
        vector: [0, 1],
        limit: 5,
      }),
    ).toEqual([]);
    expect(
      await index.nearest({ tenantId, subjectId, model: 'm2', vector: [0, 1], limit: 5 }),
    ).toEqual([]);
  });

  it('drops the embedding when the content changes, and ignores a stale store', async () => {
    const m = await add('Prefers tea');
    await index.storeEmbeddings(tenantId, 'm1', [
      { id: m.snapshot.id, content: 'Prefers tea', vector: [1, 0] },
    ]);
    m.update(
      MemoryContent('Prefers coffee'),
      Importance(0.5),
      Provenance('api', 'changed'),
      stamp(ids),
    );
    await repo.save(m);
    expect(await index.staleEmbeddings(tenantId, subjectId, 'm1')).toEqual([
      { id: m.snapshot.id, content: 'Prefers coffee' },
    ]);
    // A vector computed for the old content is not stored against the new one.
    await index.storeEmbeddings(tenantId, 'm1', [
      { id: m.snapshot.id, content: 'Prefers tea', vector: [1, 0] },
    ]);
    expect(await index.staleEmbeddings(tenantId, subjectId, 'm1')).toHaveLength(1);
  });

  it('keeps the embedding when an event leaves the content unchanged', async () => {
    const a = await add('A');
    const b = await add('B');
    await index.storeEmbeddings(tenantId, 'm1', [
      { id: a.snapshot.id, content: 'A', vector: [1, 0] },
    ]);
    a.markContradiction(b, Provenance('api', 'conflict'), stamp(ids));
    await repo.save(a);
    expect((await index.staleEmbeddings(tenantId, subjectId, 'm1')).map((x) => x.content)).toEqual([
      'B',
    ]);
  });
});

describe('DrizzleApiKeyStore', () => {
  beforeEach(async () => {
    await resetDatabase(database);
  });

  it('stores a key once and resolves it to its tenant', async () => {
    const store = new DrizzleApiKeyStore(database);
    const register = new RegisterApiKey(store, new FixedClock(), new SequentialIds());
    const key = `lk_${'c'.repeat(43)}`;
    await register.execute('acme', key, 'bootstrap');
    await register.execute('acme', key, 'bootstrap');
    const { rows } = await database.pool.query<{ n: string; key_hash: string }>(
      'SELECT count(*) AS n, min(key_hash) AS key_hash FROM api_keys',
    );
    expect(rows[0]?.n).toBe('1');
    expect(rows[0]?.key_hash).not.toContain(key);
    expect(await new AuthenticateApiKey(store).execute(key)).toBe('acme');
  });

  it('ignores revoked keys', async () => {
    const store = new DrizzleApiKeyStore(database);
    const key = `lk_${'d'.repeat(43)}`;
    await new RegisterApiKey(store, new FixedClock(), new SequentialIds()).execute(
      'acme',
      key,
      'k',
    );
    await database.pool.query('UPDATE api_keys SET revoked_at = now()');
    await expect(new AuthenticateApiKey(store).execute(key)).rejects.toThrow(/valid API key/);
  });
});
