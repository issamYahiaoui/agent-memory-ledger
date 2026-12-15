import type { Memory, MemorySnapshot, MemoryStatus } from '../domain/memory.js';
import type { MemoryEvent } from '../domain/memory-events.js';
import type { MemoryId, SubjectId, TenantId } from '../domain/value-objects.js';

export interface MemoryQuery {
  readonly tenantId: TenantId;
  readonly subjectId: SubjectId;
  readonly statuses: readonly MemoryStatus[];
}

/** One subject a tenant holds memories about. */
export interface SubjectSummary {
  readonly subjectId: SubjectId;
  readonly activeMemories: number;
  readonly totalMemories: number;
  readonly lastUpdatedAt: Date;
}

/**
 * Persistence for memory aggregates. Saving appends the aggregates' uncommitted events to the
 * ledger and refreshes the read projection in one transaction.
 */
export abstract class MemoryRepository {
  abstract findById(tenantId: TenantId, id: MemoryId): Promise<Memory | null>;
  abstract list(query: MemoryQuery): Promise<MemorySnapshot[]>;
  abstract history(tenantId: TenantId, id: MemoryId): Promise<MemoryEvent[]>;
  /** Every subject of the tenant, most recently updated first. */
  abstract subjects(tenantId: TenantId): Promise<SubjectSummary[]>;
  /** Throws `ConcurrentWriteError` if another writer appended to one of these streams first. */
  abstract save(...memories: Memory[]): Promise<void>;
}

/** One stored memory as the verifier sees it: its projection row and its ledger stream. */
export interface StoredMemory {
  readonly projection: MemorySnapshot;
  /** The memory's events in sequence order; empty if the row has none. */
  readonly events: readonly MemoryEvent[];
}

/** Reads the projection and the ledger side by side, across every tenant, ordered by memory id. */
export abstract class LedgerAudit {
  /** Up to `limit` memories whose id sorts after `after` (from the start when null). */
  abstract page(after: MemoryId | null, limit: number): Promise<StoredMemory[]>;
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

/** What a forget confirmation is bound to: one memory, at one version, of one tenant. */
export interface ForgetIntent {
  readonly tenantId: TenantId;
  readonly memoryId: MemoryId;
  readonly version: number;
}

/**
 * Issues and redeems the token that confirms a destructive forget. A token only confirms the
 * exact memory version it was issued for, so a memory that changed after the preview cannot be
 * forgotten with it. Swappable: HMAC by default, Countersign (`agent-tool-confirm` tokens, single
 * use) as an optional adapter.
 */
export abstract class ForgetConfirmation {
  abstract issue(intent: ForgetIntent, issuedAt: Date, expiresAt: Date): string;
  /** True when the token confirms this intent now. An adapter may spend the token here. */
  abstract redeem(token: string, intent: ForgetIntent, now: Date): Promise<boolean>;
}

export class InvalidConfirmationError extends Error {
  readonly code = 'invalid_confirmation';

  constructor() {
    super(
      'The confirmation token is invalid, expired, or was issued for another memory or version; request a new preview',
    );
    this.name = 'InvalidConfirmationError';
  }
}
