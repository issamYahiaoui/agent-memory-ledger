import { count } from 'drizzle-orm';
import { DrizzleMemoryRepository } from '../src/memories/adapters/drizzle-memory.repository.js';
import { ConcurrentWriteError } from '../src/memories/application/ports.js';
import { Memory } from '../src/memories/domain/memory.js';
import {
  Importance,
  MemoryContent,
  Provenance,
  SubjectId,
  TenantId,
} from '../src/memories/domain/value-objects.js';
import { FixedClock, SequentialIds } from '../src/memories/testing/fixtures.js';
import { DrizzleDecisionLedger } from '../src/policy/adapters/drizzle-decision.ledger.js';
import { LexicalFactComparator } from '../src/policy/adapters/lexical-fact.comparator.js';
import { JoinFactMerger } from '../src/policy/adapters/join-fact.merger.js';
import { ApplyPolicy } from '../src/policy/application/apply-policy.js';
import type { PolicyDecision } from '../src/policy/domain/decision.js';
import { DEFAULT_POLICY_SETTINGS } from '../src/policy/domain/policy.js';
import type { Database } from '../src/shared/database/database.js';
import { policyDecisions } from '../src/shared/database/schema.js';
import { connectDatabase, resetDatabase } from './support/database.js';

let database: Database;

beforeAll(() => {
  database = connectDatabase();
});

afterAll(async () => {
  await database.onModuleDestroy();
});

describe('DrizzleDecisionLedger', () => {
  const tenantId = TenantId('tenant-a');
  const subjectId = SubjectId('user-1');
  let memories: DrizzleMemoryRepository;
  let ledger: DrizzleDecisionLedger;
  let policy: ApplyPolicy;

  beforeEach(async () => {
    await resetDatabase(database);
    memories = new DrizzleMemoryRepository(database);
    ledger = new DrizzleDecisionLedger(database);
    policy = new ApplyPolicy(
      memories,
      new LexicalFactComparator(),
      new JoinFactMerger(),
      ledger,
      new FixedClock(),
      new SequentialIds(),
      DEFAULT_POLICY_SETTINGS,
    );
  });

  const offer = (content: string, importance = 0.5): Promise<PolicyDecision> =>
    policy.execute({
      tenantId,
      subjectId,
      candidate: { content: MemoryContent(content), importance: Importance(importance) },
      source: { extractionId: 'extraction-1', turnIndex: 2 },
    });

  it('stores decisions with their inputs and reads them back unchanged, in order', async () => {
    const written = [
      await offer('Prefers green tea'),
      await offer('Prefers green tea'),
      await offer('Prefers green tea in the morning'),
      await offer('Has a dog named Rex'),
      await offer('The dog Rex is a beagle'),
      await offer('Hates green tea in the morning'),
      await offer('Trivia', 0.01),
    ];
    expect(written.map((d) => d.kind)).toEqual([
      'add',
      'reject',
      'update',
      'add',
      'merge',
      'contradiction',
      'reject',
    ]);
    expect(await ledger.list(tenantId, subjectId)).toEqual(written);
    expect(written.map((d) => d.merge)).toEqual([
      null,
      null,
      null,
      null,
      { content: 'Has a dog named Rex; The dog Rex is a beagle', merger: 'join' },
      null,
      null,
    ]);
    expect(await ledger.list(TenantId('tenant-b'), subjectId)).toEqual([]);
  });

  it('replaying ledger_events reproduces the memories projection', async () => {
    for (const fact of [
      'Prefers green tea',
      'Prefers green tea in the morning',
      'Has a dog named Rex',
      'The dog Rex is a beagle',
      'Likes jazz',
      'Hates jazz',
    ]) {
      await offer(fact);
    }
    const projection = await memories.list({
      tenantId,
      subjectId,
      statuses: ['active', 'superseded', 'forgotten'],
    });
    const replayed = await Promise.all(
      projection.map(
        async (m) => Memory.rehydrate(await memories.history(tenantId, m.id)).snapshot,
      ),
    );
    expect(replayed).toEqual(projection);
  });

  it('writes no decision when the memory part of the transaction fails', async () => {
    const decision = await offer('Prefers green tea');
    const id = decision.affectedMemoryIds[0]!;
    const stale = (await memories.findById(tenantId, id))!;
    const fresh = (await memories.findById(tenantId, id))!;
    const why = Provenance('api', 'changed by another writer');
    const at = { occurredAt: new Date(), nextEventId: () => crypto.randomUUID() };
    fresh.update(MemoryContent('Prefers oolong'), Importance(0.5), why, at);
    await memories.save(fresh);
    stale.update(MemoryContent('Prefers black tea'), Importance(0.5), why, at);

    await expect(
      ledger.commit({ ...decision, decisionId: crypto.randomUUID() }, [stale]),
    ).rejects.toThrow(ConcurrentWriteError);
    const [row] = await database.db.select({ n: count() }).from(policyDecisions);
    expect(row?.n).toBe(1);
  });

  it('refuses UPDATE and DELETE: the decision ledger is append-only', async () => {
    await offer('Prefers green tea');
    await expect(database.pool.query(`UPDATE policy_decisions SET kind = 'add'`)).rejects.toThrow(
      /append-only/,
    );
    await expect(database.pool.query('DELETE FROM policy_decisions')).rejects.toThrow(
      /append-only/,
    );
  });
});
