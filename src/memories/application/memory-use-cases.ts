import { Injectable } from '@nestjs/common';
import {
  Memory,
  type EventStamp,
  type MemorySnapshot,
  type MemoryStatus,
} from '../domain/memory.js';
import type { MemoryEvent } from '../domain/memory-events.js';
import {
  Importance,
  MemoryContent,
  MemoryId,
  Provenance,
  SubjectId,
  TenantId,
} from '../domain/value-objects.js';
import {
  Clock,
  IdGenerator,
  MemoryNotFoundError,
  MemoryRepository,
  type SubjectSummary,
} from './ports.js';

export interface AddMemoryCommand {
  readonly tenantId: string;
  readonly subjectId: string;
  readonly content: string;
  readonly importance: number;
  readonly reason: string;
  /** When the fact was said, if the caller knows; defaults to the time it is written. */
  readonly statedAt?: Date | undefined;
}

export interface ListMemoriesQuery {
  readonly tenantId: string;
  readonly subjectId: string;
  readonly includeInactive: boolean;
}

/** Records a memory that a caller states directly, with the reason it gave. */
@Injectable()
export class AddMemory {
  constructor(
    private readonly memories: MemoryRepository,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async execute(command: AddMemoryCommand): Promise<MemorySnapshot> {
    const memory = Memory.add(
      {
        id: MemoryId(this.ids.next()),
        tenantId: TenantId(command.tenantId),
        subjectId: SubjectId(command.subjectId),
        content: MemoryContent(command.content),
        importance: Importance(command.importance),
        provenance: Provenance('api', command.reason),
        statedAt: command.statedAt,
      },
      stampFrom(this.clock, this.ids),
    );
    await this.memories.save(memory);
    return memory.snapshot;
  }
}

@Injectable()
export class GetMemory {
  constructor(private readonly memories: MemoryRepository) {}

  async execute(tenantId: string, memoryId: string): Promise<MemorySnapshot> {
    const memory = await this.memories.findById(TenantId(tenantId), MemoryId(memoryId));
    if (memory === null) {
      throw new MemoryNotFoundError(memoryId);
    }
    return memory.snapshot;
  }
}

@Injectable()
export class ListMemories {
  constructor(private readonly memories: MemoryRepository) {}

  execute(query: ListMemoriesQuery): Promise<MemorySnapshot[]> {
    const statuses: MemoryStatus[] = query.includeInactive
      ? ['active', 'superseded', 'forgotten']
      : ['active'];
    return this.memories.list({
      tenantId: TenantId(query.tenantId),
      subjectId: SubjectId(query.subjectId),
      statuses,
    });
  }
}

/** The ledger entries of one memory, oldest first. */
@Injectable()
export class GetMemoryHistory {
  constructor(private readonly memories: MemoryRepository) {}

  async execute(tenantId: string, memoryId: string): Promise<MemoryEvent[]> {
    const events = await this.memories.history(TenantId(tenantId), MemoryId(memoryId));
    if (events.length === 0) {
      throw new MemoryNotFoundError(memoryId);
    }
    return events;
  }
}

/** The subjects a tenant holds memories about, for the inspector. */
@Injectable()
export class ListSubjects {
  constructor(private readonly memories: MemoryRepository) {}

  execute(tenantId: string): Promise<SubjectSummary[]> {
    return this.memories.subjects(TenantId(tenantId));
  }
}

export function stampFrom(clock: Clock, ids: IdGenerator): EventStamp {
  return { occurredAt: clock.now(), nextEventId: () => ids.next() };
}
