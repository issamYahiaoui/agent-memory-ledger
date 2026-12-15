import { DrizzleSpentTokenStore } from '../src/memories/adapters/countersign/spent-token.store.js';
import type { Database } from '../src/shared/database/database.js';
import { connectDatabase, resetDatabase } from './support/database.js';

let database: Database;

beforeAll(() => {
  database = connectDatabase();
});

afterAll(async () => {
  await database.onModuleDestroy();
});

beforeEach(async () => {
  await resetDatabase(database);
});

describe('DrizzleSpentTokenStore (integration)', () => {
  const expiresAt = new Date('2026-12-15T06:30:00Z');

  it('spends a token id once, with its expiry', async () => {
    const store = new DrizzleSpentTokenStore(database);
    expect(await store.markSpent('AAAAAAAAAAAAAAAAAAAAAA', expiresAt)).toBe(true);
    expect(await store.markSpent('AAAAAAAAAAAAAAAAAAAAAA', expiresAt)).toBe(false);
    expect(await store.markSpent('BBBBBBBBBBBBBBBBBBBBBB', expiresAt)).toBe(true);
    const rows = await database.pool.query<{ expires_at: Date }>(
      'SELECT expires_at FROM countersign_spent_tokens ORDER BY jti',
    );
    expect(rows.rows.map((r) => r.expires_at.toISOString())).toEqual([
      expiresAt.toISOString(),
      expiresAt.toISOString(),
    ]);
  });

  it('lets exactly one of many concurrent confirms win', async () => {
    const store = new DrizzleSpentTokenStore(database);
    const results = await Promise.all(
      Array.from({ length: 20 }, () => store.markSpent('CCCCCCCCCCCCCCCCCCCCCC', expiresAt)),
    );
    expect(results.filter(Boolean)).toHaveLength(1);
  });
});
