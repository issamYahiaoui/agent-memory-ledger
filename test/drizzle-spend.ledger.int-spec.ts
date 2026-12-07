import { DrizzleSpendLedger } from '../src/budget/adapters/drizzle-spend.ledger.js';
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

describe('DrizzleSpendLedger (integration)', () => {
  it('reads 0 for a month with no spend', async () => {
    expect(await new DrizzleSpendLedger(database).spent('2026-12')).toBe(0);
  });

  it('sums concurrent additions without losing one, per month', async () => {
    const ledger = new DrizzleSpendLedger(database);
    await Promise.all(Array.from({ length: 20 }, () => ledger.add('2026-12', 0.05)));
    await ledger.add('2027-01', 0.3);
    expect(await ledger.spent('2026-12')).toBeCloseTo(1, 10);
    expect(await ledger.spent('2027-01')).toBeCloseTo(0.3, 10);
  });
});
