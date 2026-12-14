import { sql } from 'drizzle-orm';
import { DrizzleLedgerAudit } from '../src/memories/adapters/drizzle-ledger.audit.js';
import { DrizzleMemoryRepository } from '../src/memories/adapters/drizzle-memory.repository.js';
import { VerifyLedger } from '../src/memories/application/verify-ledger.js';
import { VERIFY_EXIT, verifyReport } from '../src/memories/cli/verify-report.js';
import { Memory } from '../src/memories/domain/memory.js';
import {
  Importance,
  MemoryContent,
  Provenance,
  TenantId,
} from '../src/memories/domain/value-objects.js';
import { FixedClock, newMemory, SequentialIds } from '../src/memories/testing/fixtures.js';
import type { Database } from '../src/shared/database/database.js';
import { connectDatabase, resetDatabase } from './support/database.js';

let database: Database;

beforeAll(() => {
  database = connectDatabase();
});

afterAll(async () => {
  await database.onModuleDestroy();
});

describe('ledger:verify against Postgres', () => {
  const why = Provenance('policy', 'integration test');
  let ids: SequentialIds;
  let clock: FixedClock;
  let saved: Memory[];
  const at = () => ({ occurredAt: clock.now(), nextEventId: () => ids.next() });
  const verify = (pageSize?: number) =>
    new VerifyLedger(new DrizzleLedgerAudit(database)).execute(pageSize);

  /** Every kind of event, in two tenants, written through the repository as the service does. */
  beforeEach(async () => {
    await resetDatabase(database);
    ids = new SequentialIds();
    clock = new FixedClock();
    const repository = new DrizzleMemoryRepository(database);
    const tea = Memory.add(newMemory(ids), at());
    const morning = Memory.add(
      newMemory(ids, { content: MemoryContent('Drinks tea every morning') }),
      at(),
    );
    const coffee = Memory.add(newMemory(ids, { content: MemoryContent('Hates coffee') }), at());
    const other = Memory.add(newMemory(ids, { tenantId: TenantId('tenant-b') }), at());
    await repository.save(tea, morning, coffee, other);

    tea.update(MemoryContent('Prefers oolong tea'), Importance(0.7), why, at(), clock.now());
    tea.absorb(
      morning,
      MemoryContent('Drinks oolong tea every morning'),
      Importance(0.8),
      why,
      at(),
    );
    coffee.markContradiction(tea, why, at());
    other.forget(Provenance('api', 'asked to forget'), at());
    await repository.save(tea, morning, coffee, other);
    saved = [tea, morning, coffee, other];
  });

  it('exits 0 on a consistent database, paging through every tenant', async () => {
    const result = await verify(3);

    expect(result).toEqual({ checked: 4, events: 9, drifts: [] });
    expect(verifyReport(result).exitCode).toBe(VERIFY_EXIT.consistent);
  });

  it('exits non-zero and names the memory ids of a tampered projection', async () => {
    const [tea, , coffee] = saved.map((m) => m.snapshot.id);
    await database.db.execute(
      sql`UPDATE memories SET content = 'Prefers espresso' WHERE id = ${tea}`,
    );
    await database.db.execute(
      sql`UPDATE memories SET status = 'forgotten', version = 9 WHERE id = ${coffee}`,
    );

    const result = await verify();
    const report = verifyReport(result);

    expect(result.drifts).toEqual([
      { memoryId: tea, tenantId: 'tenant-a', kind: 'fields', fields: ['content'] },
      { memoryId: coffee, tenantId: 'tenant-a', kind: 'fields', fields: ['status', 'version'] },
    ]);
    expect(report.exitCode).toBe(VERIFY_EXIT.drift);
    expect(report.lines.filter((l) => l.startsWith('DRIFT'))).toEqual([
      `DRIFT ${tea} tenant=tenant-a: projection differs from replay in content`,
      `DRIFT ${coffee} tenant=tenant-a: projection differs from replay in status, version`,
    ]);
  });

  it('flags a projection row that no event wrote', async () => {
    const orphan = '00000000-0000-4000-8000-0000000000ff';
    await database.db.execute(sql`
      INSERT INTO memories (id, tenant_id, subject_id, content, importance, status, contradicts,
                            version, created_at, updated_at, stated_at)
      VALUES (${orphan}, 'tenant-b', 'user-1', 'Planted', 0.5, 'active', '{}', 1, now(), now(),
              now())`);

    const result = await verify();

    expect(result.drifts).toEqual([{ memoryId: orphan, tenantId: 'tenant-b', kind: 'no_events' }]);
  });
});
