import {
  CrossTenantOperationError,
  InvalidEventStreamError,
  MemoryNotActiveError,
  SelfReferenceError,
} from './errors.js';
import type { MemoryEvent, MemoryEventDataByType, MemoryEventType } from './memory-events.js';
import {
  MemoryContent,
  type Importance,
  type MemoryId,
  type Provenance,
  type SubjectId,
  type TenantId,
} from './value-objects.js';

export type MemoryStatus = 'active' | 'superseded' | 'forgotten';

export interface MemorySnapshot {
  readonly id: MemoryId;
  readonly tenantId: TenantId;
  readonly subjectId: SubjectId;
  /** Empty once the memory is forgotten. */
  readonly content: string;
  readonly importance: Importance;
  readonly status: MemoryStatus;
  readonly supersededBy: MemoryId | null;
  readonly contradicts: readonly MemoryId[];
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** When an event happens and where its id comes from; supplied by the application layer. */
export interface EventStamp {
  readonly occurredAt: Date;
  readonly nextEventId: () => string;
}

export interface NewMemory {
  readonly id: MemoryId;
  readonly tenantId: TenantId;
  readonly subjectId: SubjectId;
  readonly content: MemoryContent;
  readonly importance: Importance;
  readonly provenance: Provenance;
}

/**
 * Aggregate root for one remembered fact. State changes only by applying events, so the same
 * `apply` rebuilds a memory from the ledger and advances a live one.
 */
export class Memory {
  private state: MemorySnapshot | null = null;
  private pending: MemoryEvent[] = [];

  private constructor(
    private readonly id: MemoryId,
    private readonly tenantId: TenantId,
  ) {}

  static add(input: NewMemory, stamp: EventStamp): Memory {
    const memory = new Memory(input.id, input.tenantId);
    memory.record('MemoryAdded', stamp, {
      subjectId: input.subjectId,
      content: input.content,
      importance: input.importance,
      provenance: input.provenance,
    });
    return memory;
  }

  /** Rebuilds a memory from its stream, in sequence order. */
  static rehydrate(events: readonly MemoryEvent[]): Memory {
    const first = events[0];
    if (first?.type !== 'MemoryAdded') {
      throw new InvalidEventStreamError('A memory stream must start with MemoryAdded');
    }
    const memory = new Memory(first.memoryId, first.tenantId);
    for (const event of events) {
      memory.apply(event);
    }
    return memory;
  }

  get snapshot(): MemorySnapshot {
    if (this.state === null) {
      throw new InvalidEventStreamError(`Memory ${this.id} has no events`);
    }
    return this.state;
  }

  get version(): number {
    return this.state?.version ?? 0;
  }

  /** Events raised since the memory was loaded, oldest first. */
  get uncommittedEvents(): readonly MemoryEvent[] {
    return this.pending;
  }

  markCommitted(): void {
    this.pending = [];
  }

  update(
    content: MemoryContent,
    importance: Importance,
    provenance: Provenance,
    stamp: EventStamp,
  ): void {
    const current = this.requireActive();
    this.record('MemoryUpdated', stamp, {
      previousContent: MemoryContent(current.content),
      content,
      importance,
      provenance,
    });
  }

  /** Folds `other` into this memory: this one takes the merged content, `other` is superseded. */
  absorb(
    other: Memory,
    content: MemoryContent,
    importance: Importance,
    provenance: Provenance,
    stamp: EventStamp,
  ): void {
    this.assertCombinable(other, 'absorb');
    const current = this.requireActive();
    other.requireActive();
    this.record('MemoryMerged', stamp, {
      absorbedMemoryId: other.id,
      previousContent: MemoryContent(current.content),
      content,
      importance,
      provenance,
    });
    other.record('MemorySuperseded', stamp, { supersededBy: this.id, provenance });
  }

  markContradiction(other: Memory, provenance: Provenance, stamp: EventStamp): void {
    this.assertCombinable(other, 'contradict');
    this.requireActive();
    if (this.snapshot.contradicts.includes(other.id)) {
      return;
    }
    this.record('MemoryContradictionMarked', stamp, { conflictingMemoryId: other.id, provenance });
  }

  forget(provenance: Provenance, stamp: EventStamp): void {
    if (this.snapshot.status === 'forgotten') {
      return;
    }
    this.record('MemoryForgotten', stamp, { provenance });
  }

  private requireActive(): MemorySnapshot {
    const current = this.snapshot;
    if (current.status !== 'active') {
      throw new MemoryNotActiveError(this.id, current.status);
    }
    return current;
  }

  private assertCombinable(other: Memory, operation: string): void {
    if (other.tenantId !== this.tenantId) {
      throw new CrossTenantOperationError();
    }
    if (other.id === this.id) {
      throw new SelfReferenceError(this.id, operation);
    }
  }

  private record<T extends MemoryEventType>(
    type: T,
    stamp: EventStamp,
    data: MemoryEventDataByType[T],
  ): void {
    const event = {
      eventId: stamp.nextEventId(),
      type,
      tenantId: this.tenantId,
      memoryId: this.id,
      sequence: this.version + 1,
      occurredAt: stamp.occurredAt,
      data,
    } as MemoryEvent;
    this.apply(event);
    this.pending.push(event);
  }

  private apply(event: MemoryEvent): void {
    this.assertBelongs(event);
    const at = { version: event.sequence, updatedAt: event.occurredAt };
    if (event.type === 'MemoryAdded') {
      this.state = {
        id: this.id,
        tenantId: this.tenantId,
        subjectId: event.data.subjectId,
        content: event.data.content,
        importance: event.data.importance,
        status: 'active',
        supersededBy: null,
        contradicts: [],
        createdAt: event.occurredAt,
        ...at,
      };
      return;
    }
    const current = this.snapshot;
    switch (event.type) {
      case 'MemoryUpdated':
      case 'MemoryMerged':
        this.state = {
          ...current,
          content: event.data.content,
          importance: event.data.importance,
          ...at,
        };
        return;
      case 'MemorySuperseded':
        this.state = {
          ...current,
          status: 'superseded',
          supersededBy: event.data.supersededBy,
          ...at,
        };
        return;
      case 'MemoryContradictionMarked':
        this.state = {
          ...current,
          contradicts: [...current.contradicts, event.data.conflictingMemoryId],
          ...at,
        };
        return;
      case 'MemoryForgotten':
        this.state = { ...current, status: 'forgotten', content: '', ...at };
        return;
    }
  }

  private assertBelongs(event: MemoryEvent): void {
    if (event.memoryId !== this.id || event.tenantId !== this.tenantId) {
      throw new InvalidEventStreamError(`Event ${event.eventId} belongs to another memory`);
    }
    if (event.sequence !== this.version + 1) {
      throw new InvalidEventStreamError(
        `Event ${event.eventId} has sequence ${event.sequence}, expected ${this.version + 1}`,
      );
    }
    if (event.type === 'MemoryAdded' && this.state !== null) {
      throw new InvalidEventStreamError('MemoryAdded can only be the first event');
    }
  }
}
