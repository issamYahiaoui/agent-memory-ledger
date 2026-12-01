import { Clock, IdGenerator } from '../application/ports.js';
import type { EventStamp, NewMemory } from '../domain/memory.js';
import {
  Importance,
  MemoryContent,
  MemoryId,
  Provenance,
  SubjectId,
  TenantId,
} from '../domain/value-objects.js';

/** Deterministic clock: starts at a fixed instant and moves one second per reading. */
export class FixedClock extends Clock {
  private ticks = 0;

  constructor(private readonly start = new Date('2026-01-01T00:00:00.000Z')) {
    super();
  }

  now(): Date {
    return new Date(this.start.getTime() + 1000 * this.ticks++);
  }
}

/** Deterministic UUIDs: 00000000-0000-4000-8000-000000000001, ...002, and so on. */
export class SequentialIds extends IdGenerator {
  private counter = 0;

  next(): string {
    this.counter += 1;
    return `00000000-0000-4000-8000-${this.counter.toString().padStart(12, '0')}`;
  }
}

export function stamp(
  ids: IdGenerator = new SequentialIds(),
  clock: Clock = new FixedClock(),
): EventStamp {
  return { occurredAt: clock.now(), nextEventId: () => ids.next() };
}

export function newMemory(ids: IdGenerator, overrides: Partial<NewMemory> = {}): NewMemory {
  return {
    id: MemoryId(ids.next()),
    tenantId: TenantId('tenant-a'),
    subjectId: SubjectId('user-1'),
    content: MemoryContent('Prefers green tea'),
    importance: Importance(0.5),
    provenance: Provenance('api', 'stated by the user'),
    ...overrides,
  };
}
