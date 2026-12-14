import { FixedClock, newMemory, SequentialIds } from '../testing/fixtures.js';
import { Memory } from './memory.js';
import { projectionDrift } from './projection-drift.js';
import { MemoryId, Provenance, TenantId } from './value-objects.js';

describe('projectionDrift', () => {
  const ids = new SequentialIds();
  const clock = new FixedClock();
  const memory = Memory.add(newMemory(ids), {
    occurredAt: clock.now(),
    nextEventId: () => ids.next(),
  });
  memory.forget(Provenance('api', 'asked to forget'), {
    occurredAt: clock.now(),
    nextEventId: () => ids.next(),
  });
  const replayed = memory.snapshot;

  it('finds nothing when the projection is a copy with equal but distinct values', () => {
    const copy = {
      ...replayed,
      createdAt: new Date(replayed.createdAt.getTime()),
      contradicts: [...replayed.contradicts],
    };
    expect(projectionDrift(replayed, copy)).toEqual([]);
  });

  it('names every field that differs, in a fixed order', () => {
    const tampered = {
      ...replayed,
      status: 'active' as const,
      content: 'Prefers green tea',
      updatedAt: new Date(replayed.updatedAt.getTime() + 1),
      tenantId: TenantId('tenant-b'),
    };
    expect(projectionDrift(replayed, tampered)).toEqual([
      'tenantId',
      'content',
      'status',
      'updatedAt',
    ]);
  });

  it('compares contradiction lists element by element', () => {
    const other = MemoryId('00000000-0000-4000-8000-0000000000ff');
    expect(projectionDrift(replayed, { ...replayed, contradicts: [other] })).toEqual([
      'contradicts',
    ]);
  });
});
