import { FixedClock, newMemory, SequentialIds } from '../testing/fixtures.js';
import {
  CrossTenantOperationError,
  InvalidEventStreamError,
  InvalidMemoryValueError,
  MemoryNotActiveError,
  SelfReferenceError,
} from './errors.js';
import { Memory, STATED_AT_MAX_SKEW_MS, type EventStamp } from './memory.js';
import type { MemoryEvent } from './memory-events.js';
import { Importance, MemoryContent, Provenance, TenantId } from './value-objects.js';

describe('Memory aggregate', () => {
  let ids: SequentialIds;
  let clock: FixedClock;
  const why = Provenance('policy', 'test decision');
  const at = (): EventStamp => ({ occurredAt: clock.now(), nextEventId: () => ids.next() });

  beforeEach(() => {
    ids = new SequentialIds();
    clock = new FixedClock();
  });

  const added = (overrides = {}): Memory => Memory.add(newMemory(ids, overrides), at());

  it('records MemoryAdded with the provenance and starts active at version 1', () => {
    const memory = added();

    expect(memory.snapshot).toMatchObject({
      content: 'Prefers green tea',
      status: 'active',
      version: 1,
      contradicts: [],
      supersededBy: null,
    });
    expect(memory.uncommittedEvents).toHaveLength(1);
    expect(memory.uncommittedEvents[0]).toMatchObject({
      type: 'MemoryAdded',
      sequence: 1,
      data: { provenance: { actor: 'api', reason: 'stated by the user' } },
    });
  });

  it('update keeps the previous content in the event', () => {
    const memory = added();
    memory.update(MemoryContent('Prefers oolong tea'), Importance(0.7), why, at());

    expect(memory.snapshot).toMatchObject({
      content: 'Prefers oolong tea',
      importance: 0.7,
      version: 2,
    });
    expect(memory.uncommittedEvents[1]).toMatchObject({
      type: 'MemoryUpdated',
      data: { previousContent: 'Prefers green tea', content: 'Prefers oolong tea' },
    });
  });

  it('absorb merges into the survivor and supersedes the other memory', () => {
    const survivor = added();
    const other = added({ content: MemoryContent('Drinks tea every morning') });

    survivor.absorb(
      other,
      MemoryContent('Drinks green tea every morning'),
      Importance(0.8),
      why,
      at(),
    );

    expect(survivor.snapshot).toMatchObject({
      content: 'Drinks green tea every morning',
      version: 2,
    });
    expect(survivor.uncommittedEvents[1]).toMatchObject({
      type: 'MemoryMerged',
      data: { absorbedMemoryId: other.snapshot.id },
    });
    expect(other.snapshot).toMatchObject({
      status: 'superseded',
      supersededBy: survivor.snapshot.id,
    });
    expect(other.uncommittedEvents[1]?.type).toBe('MemorySuperseded');
  });

  it('marks a contradiction once per conflicting memory', () => {
    const memory = added();
    const conflicting = added({ content: MemoryContent('Hates tea') });

    memory.markContradiction(conflicting, why, at());
    memory.markContradiction(conflicting, why, at());

    expect(memory.snapshot.contradicts).toEqual([conflicting.snapshot.id]);
    expect(memory.version).toBe(2);
  });

  it('forget clears the content, keeps the record and is idempotent', () => {
    const memory = added();
    memory.forget(why, at());
    memory.forget(why, at());

    expect(memory.snapshot).toMatchObject({ status: 'forgotten', content: '', version: 2 });
  });

  it('refuses to change a memory that is no longer active', () => {
    const memory = added();
    memory.forget(why, at());

    expect(() => {
      memory.update(MemoryContent('x'), Importance(0.1), why, at());
    }).toThrow(MemoryNotActiveError);
    expect(() => {
      added().absorb(memory, MemoryContent('x'), Importance(0.1), why, at());
    }).toThrow(MemoryNotActiveError);
  });

  it('refuses to combine memories across tenants or with themselves', () => {
    const memory = added();
    const foreign = added({ tenantId: TenantId('tenant-b') });

    expect(() => {
      memory.absorb(foreign, MemoryContent('x'), Importance(0.1), why, at());
    }).toThrow(CrossTenantOperationError);
    expect(() => {
      memory.markContradiction(memory, why, at());
    }).toThrow(SelfReferenceError);
  });

  it('rehydrating the event stream reproduces the live state', () => {
    const memory = added();
    const other = added({ content: MemoryContent('Hates coffee') });
    memory.update(MemoryContent('Prefers oolong'), Importance(0.6), why, at());
    memory.markContradiction(other, why, at());
    memory.absorb(other, MemoryContent('Prefers oolong, hates coffee'), Importance(0.9), why, at());

    const replayed = Memory.rehydrate(memory.uncommittedEvents);

    expect(replayed.snapshot).toEqual(memory.snapshot);
    expect(replayed.uncommittedEvents).toHaveLength(0);
    expect(Memory.rehydrate(other.uncommittedEvents).snapshot).toEqual(other.snapshot);
  });

  it('rejects streams that are empty, out of order or foreign', () => {
    const memory = added();
    memory.forget(why, at());
    const [first, second] = memory.uncommittedEvents as [MemoryEvent, MemoryEvent];
    const foreign = added().uncommittedEvents[0]!;

    expect(() => Memory.rehydrate([])).toThrow(InvalidEventStreamError);
    expect(() => Memory.rehydrate([second])).toThrow(InvalidEventStreamError);
    expect(() => Memory.rehydrate([first, first])).toThrow(InvalidEventStreamError);
    expect(() => Memory.rehydrate([first, { ...second, sequence: 3 }])).toThrow(
      InvalidEventStreamError,
    );
    expect(() => Memory.rehydrate([first, { ...foreign, sequence: 2 }])).toThrow(
      InvalidEventStreamError,
    );
  });

  it('markCommitted clears pending events without touching state', () => {
    const memory = added();
    memory.markCommitted();

    expect(memory.uncommittedEvents).toHaveLength(0);
    expect(memory.version).toBe(1);
  });

  describe('when a fact was stated', () => {
    const said = new Date('2023-05-20T02:21:00.000Z');

    it('counts as stated when written when no time is given, and records no time', () => {
      const memory = added();

      expect(memory.snapshot.statedAt).toEqual(memory.snapshot.createdAt);
      expect(memory.uncommittedEvents[0]?.data).not.toHaveProperty('statedAt');
    });

    it('records the given time in the event and the snapshot, and replays it', () => {
      const memory = added({ statedAt: said });

      expect(memory.snapshot.statedAt).toEqual(said);
      expect(memory.snapshot.createdAt).not.toEqual(said);
      expect(memory.uncommittedEvents[0]?.data).toMatchObject({
        statedAt: '2023-05-20T02:21:00.000Z',
      });
      // The ledger stores event data as JSON; the replayed memory keeps the same time.
      const fromJson = JSON.parse(JSON.stringify(memory.uncommittedEvents)) as MemoryEvent[];
      const replayed = Memory.rehydrate(
        fromJson.map((e) => ({ ...e, occurredAt: new Date(e.occurredAt) })),
      );
      expect(replayed.snapshot).toEqual(memory.snapshot);
    });

    it('takes the time of the latest statement on update and merge', () => {
      const later = new Date('2023-06-01T00:00:00.000Z');
      const memory = added({ statedAt: said });
      memory.update(MemoryContent('Prefers oolong tea'), Importance(0.5), why, at(), later);
      expect(memory.snapshot.statedAt).toEqual(later);

      const other = added({ content: MemoryContent('Drinks tea every morning') });
      memory.absorb(
        other,
        MemoryContent('Prefers oolong tea, every morning'),
        Importance(0.5),
        why,
        at(),
      );
      expect(memory.snapshot.statedAt).toEqual(memory.snapshot.updatedAt);
    });

    it('keeps the stated time when a contradiction is marked or the memory is forgotten', () => {
      const memory = added({ statedAt: said });
      const other = added();
      memory.markContradiction(other, why, at());
      memory.forget(why, at());

      expect(memory.snapshot.statedAt).toEqual(said);
      expect(memory.snapshot.updatedAt).not.toEqual(said);
    });

    it('refuses a time after the write, beyond clock skew, and an invalid date', () => {
      const writtenAt = new Date('2026-01-01T00:00:00.000Z');
      const stampAt = (): EventStamp => ({ occurredAt: writtenAt, nextEventId: () => ids.next() });
      const inFuture = new Date(writtenAt.getTime() + STATED_AT_MAX_SKEW_MS + 1);
      const withinSkew = new Date(writtenAt.getTime() + STATED_AT_MAX_SKEW_MS);

      expect(() => Memory.add(newMemory(ids, { statedAt: inFuture }), stampAt())).toThrow(
        InvalidMemoryValueError,
      );
      expect(() => Memory.add(newMemory(ids, { statedAt: new Date('nope') }), stampAt())).toThrow(
        InvalidMemoryValueError,
      );
      expect(
        Memory.add(newMemory(ids, { statedAt: withinSkew }), stampAt()).snapshot.statedAt,
      ).toEqual(withinSkew);
    });
  });
});
