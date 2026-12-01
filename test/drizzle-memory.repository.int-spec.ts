import { count } from 'drizzle-orm';
import { DrizzleMemoryRepository } from '../src/memories/adapters/drizzle-memory.repository.js';
import { Memory } from '../src/memories/domain/memory.js';
import { FixedClock, newMemory, SequentialIds, stamp } from '../src/memories/testing/fixtures.js';
import { memoryRepositoryContract } from '../src/memories/testing/memory-repository.contract.js';
import type { Database } from '../src/shared/database/database.js';
import { ledgerEvents } from '../src/shared/database/schema.js';
import { connectDatabase, resetDatabase } from './support/database.js';

let database: Database;

beforeAll(() => {
  database = connectDatabase();
});

afterAll(async () => {
  await database.onModuleDestroy();
});

memoryRepositoryContract('DrizzleMemoryRepository', async () => {
  await resetDatabase(database);
  return new DrizzleMemoryRepository(database);
});

describe('ledger_events table', () => {
  beforeEach(async () => {
    await resetDatabase(database);
    const ids = new SequentialIds();
    await new DrizzleMemoryRepository(database).save(
      Memory.add(newMemory(ids), stamp(ids, new FixedClock())),
    );
  });

  it('refuses UPDATE: the ledger is append-only', async () => {
    await expect(database.pool.query(`UPDATE ledger_events SET type = 'Tampered'`)).rejects.toThrow(
      /append-only/,
    );
  });

  it('refuses DELETE: the ledger is append-only', async () => {
    await expect(database.pool.query('DELETE FROM ledger_events')).rejects.toThrow(/append-only/);
    const [row] = await database.db.select({ n: count() }).from(ledgerEvents);
    expect(row?.n).toBe(1);
  });

  it('has the pgvector extension installed for the retrieval context', async () => {
    const { rows } = await database.pool.query(
      `SELECT extname FROM pg_extension WHERE extname = 'vector'`,
    );
    expect(rows).toHaveLength(1);
  });
});
