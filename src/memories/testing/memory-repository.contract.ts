import { ConcurrentWriteError, type MemoryRepository } from '../application/ports.js';
import { Memory, type EventStamp } from '../domain/memory.js';
import {
  Importance,
  MemoryContent,
  Provenance,
  SubjectId,
  TenantId,
} from '../domain/value-objects.js';
import { FixedClock, newMemory, SequentialIds } from './fixtures.js';

/**
 * Behaviour every `MemoryRepository` adapter must share. Run against the in-memory fake in unit
 * tests and against Postgres in the integration suite.
 */
export function memoryRepositoryContract(
  name: string,
  setup: () => Promise<MemoryRepository>,
): void {
  describe(`${name} (MemoryRepository contract)`, () => {
    let repo: MemoryRepository;
    let ids: SequentialIds;
    let clock: FixedClock;
    const why = Provenance('policy', 'contract test');
    const at = (): EventStamp => ({ occurredAt: clock.now(), nextEventId: () => ids.next() });
    const tenantA = TenantId('tenant-a');
    const tenantB = TenantId('tenant-b');

    beforeEach(async () => {
      repo = await setup();
      ids = new SequentialIds();
      clock = new FixedClock();
    });

    it('saves new memories and loads them back by id', async () => {
      const memory = Memory.add(newMemory(ids), at());
      await repo.save(memory);

      expect(memory.uncommittedEvents).toHaveLength(0);
      const loaded = await repo.findById(tenantA, memory.snapshot.id);
      expect(loaded?.snapshot).toEqual(memory.snapshot);
    });

    it('appends later events and keeps the full history in order', async () => {
      const memory = Memory.add(newMemory(ids), at());
      await repo.save(memory);
      memory.update(MemoryContent('Prefers oolong'), Importance(0.9), why, at());
      memory.forget(why, at());
      await repo.save(memory);

      const history = await repo.history(tenantA, memory.snapshot.id);
      expect(history.map((e) => [e.type, e.sequence])).toEqual([
        ['MemoryAdded', 1],
        ['MemoryUpdated', 2],
        ['MemoryForgotten', 3],
      ]);
      expect(Memory.rehydrate(history).snapshot).toEqual(memory.snapshot);
    });

    it('saves both sides of a merge together', async () => {
      const survivor = Memory.add(newMemory(ids), at());
      const absorbed = Memory.add(newMemory(ids, { content: MemoryContent('Likes tea') }), at());
      await repo.save(survivor, absorbed);
      survivor.absorb(absorbed, MemoryContent('Likes green tea'), Importance(0.6), why, at());
      await repo.save(survivor, absorbed);

      const reloaded = await repo.findById(tenantA, absorbed.snapshot.id);
      expect(reloaded?.snapshot.status).toBe('superseded');
      expect(reloaded?.snapshot.supersededBy).toBe(survivor.snapshot.id);
    });

    it('lists by subject and status, newest first', async () => {
      const older = Memory.add(newMemory(ids), at());
      const newer = Memory.add(newMemory(ids, { content: MemoryContent('Lives in Lyon') }), at());
      const forgotten = Memory.add(newMemory(ids, { content: MemoryContent('Old address') }), at());
      const otherSubject = Memory.add(newMemory(ids, { subjectId: SubjectId('user-2') }), at());
      forgotten.forget(why, at());
      await repo.save(older, newer, forgotten, otherSubject);

      const active = await repo.list({
        tenantId: tenantA,
        subjectId: SubjectId('user-1'),
        statuses: ['active'],
      });
      expect(active.map((m) => m.id)).toEqual([newer.snapshot.id, older.snapshot.id]);

      const all = await repo.list({
        tenantId: tenantA,
        subjectId: SubjectId('user-1'),
        statuses: ['active', 'superseded', 'forgotten'],
      });
      expect(all).toHaveLength(3);
      expect(all.find((m) => m.id === forgotten.snapshot.id)).toEqual(forgotten.snapshot);
    });

    it('never returns another tenant’s memories', async () => {
      const memory = Memory.add(newMemory(ids), at());
      await repo.save(memory);

      expect(await repo.findById(tenantB, memory.snapshot.id)).toBeNull();
      expect(await repo.history(tenantB, memory.snapshot.id)).toEqual([]);
      expect(
        await repo.list({
          tenantId: tenantB,
          subjectId: SubjectId('user-1'),
          statuses: ['active'],
        }),
      ).toEqual([]);
    });

    it('rejects a write based on a stale version and keeps the winner', async () => {
      const memory = Memory.add(newMemory(ids), at());
      await repo.save(memory);
      const first = (await repo.findById(tenantA, memory.snapshot.id))!;
      const second = (await repo.findById(tenantA, memory.snapshot.id))!;

      first.update(MemoryContent('First writer'), Importance(0.5), why, at());
      await repo.save(first);
      second.update(MemoryContent('Second writer'), Importance(0.5), why, at());

      await expect(repo.save(second)).rejects.toBeInstanceOf(ConcurrentWriteError);
      const stored = await repo.findById(tenantA, memory.snapshot.id);
      expect(stored?.snapshot.content).toBe('First writer');
      expect(await repo.history(tenantA, memory.snapshot.id)).toHaveLength(2);
    });

    it('summarises the subjects of one tenant, most recently updated first', async () => {
      const older = Memory.add(newMemory(ids, { subjectId: SubjectId('user-1') }), at());
      const forgotten = Memory.add(newMemory(ids, { subjectId: SubjectId('user-1') }), at());
      await repo.save(older, forgotten);
      forgotten.forget(why, at());
      await repo.save(forgotten);
      await repo.save(Memory.add(newMemory(ids, { subjectId: SubjectId('user-2') }), at()));
      await repo.save(Memory.add(newMemory(ids, { tenantId: tenantB }), at()));

      const subjects = await repo.subjects(tenantA);
      expect(subjects.map((s) => [s.subjectId, s.activeMemories, s.totalMemories])).toEqual([
        ['user-2', 1, 1],
        ['user-1', 1, 2],
      ]);
      expect(await repo.subjects(TenantId('tenant-none'))).toEqual([]);
    });

    it('rejects adding a memory whose id already exists', async () => {
      const input = newMemory(ids);
      await repo.save(Memory.add(input, at()));

      await expect(repo.save(Memory.add(input, at()))).rejects.toBeInstanceOf(ConcurrentWriteError);
    });
  });
}
