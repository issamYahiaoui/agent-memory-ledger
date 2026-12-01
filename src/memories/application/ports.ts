import type { Memory, MemorySnapshot, MemoryStatus } from '../domain/memory.js';
import type { MemoryEvent } from '../domain/memory-events.js';
import type { MemoryId, SubjectId, TenantId } from '../domain/value-objects.js';

export interface MemoryQuery {
  readonly tenantId: TenantId;
  readonly subjectId: SubjectId;
  readonly statuses: readonly MemoryStatus[];
}

/**
 * Persistence for memory aggregates. Saving appends the aggregates' uncommitted events to the
 * ledger and refreshes the read projection in one transaction.
 */
export abstract class MemoryRepository {
  abstract findById(tenantId: TenantId, id: MemoryId): Promise<Memory | null>;
  abstract list(query: MemoryQuery): Promise<MemorySnapshot[]>;
  abstract history(tenantId: TenantId, id: MemoryId): Promise<MemoryEvent[]>;
  /** Throws `ConcurrentWriteError` if another writer appended to one of these streams first. */
  abstract save(...memories: Memory[]): Promise<void>;
}

export abstract class Clock {
  abstract now(): Date;
}

export abstract class IdGenerator {
  abstract next(): string;
}

export class ConcurrentWriteError extends Error {
  readonly code = 'concurrent_write';

  constructor(memoryId: string) {
    super(`Memory ${memoryId} was changed by another writer; reload and retry`);
    this.name = 'ConcurrentWriteError';
  }
}

export class MemoryNotFoundError extends Error {
  readonly code = 'memory_not_found';

  constructor(memoryId: string) {
    super(`Memory ${memoryId} not found`);
    this.name = 'MemoryNotFoundError';
  }
}
