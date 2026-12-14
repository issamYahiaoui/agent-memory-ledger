import { InvalidEventStreamError } from '../domain/errors.js';
import { Memory, type MemorySnapshot } from '../domain/memory.js';
import type { MemoryEvent } from '../domain/memory-events.js';
import { projectionDrift, type ProjectedField } from '../domain/projection-drift.js';
import type { MemoryId, TenantId } from '../domain/value-objects.js';
import { LedgerAudit } from './ports.js';

/** Why one memory's projection cannot be trusted. */
export type MemoryDrift =
  | { readonly memoryId: MemoryId; readonly tenantId: TenantId; readonly kind: 'no_events' }
  | {
      readonly memoryId: MemoryId;
      readonly tenantId: TenantId;
      readonly kind: 'invalid_stream';
      readonly detail: string;
    }
  | {
      readonly memoryId: MemoryId;
      readonly tenantId: TenantId;
      readonly kind: 'fields';
      readonly fields: readonly ProjectedField[];
    };

export interface LedgerVerification {
  /** Projection rows compared with their streams. */
  readonly checked: number;
  /** Ledger events replayed. */
  readonly events: number;
  readonly drifts: readonly MemoryDrift[];
}

/** Rows read per round trip; bounds memory use on a large ledger. */
export const VERIFY_PAGE_SIZE = 500;

/**
 * Rebuilds every memory from its ledger stream and compares the result with the stored
 * projection, across all tenants. Read-only: it reports drift and repairs nothing.
 */
export class VerifyLedger {
  constructor(private readonly audit: LedgerAudit) {}

  async execute(pageSize = VERIFY_PAGE_SIZE): Promise<LedgerVerification> {
    const drifts: MemoryDrift[] = [];
    let checked = 0;
    let events = 0;
    let after: MemoryId | null = null;
    for (;;) {
      const page = await this.audit.page(after, pageSize);
      for (const stored of page) {
        checked += 1;
        events += stored.events.length;
        const drift = verifyOne(stored.projection, stored.events);
        if (drift !== null) drifts.push(drift);
      }
      const last = page.at(-1);
      if (last === undefined || page.length < pageSize) break;
      after = last.projection.id;
    }
    return { checked, events, drifts };
  }
}

function verifyOne(projection: MemorySnapshot, events: readonly MemoryEvent[]): MemoryDrift | null {
  const { id: memoryId, tenantId } = projection;
  if (events.length === 0) return { memoryId, tenantId, kind: 'no_events' };
  let replayed: MemorySnapshot;
  try {
    replayed = Memory.rehydrate(events).snapshot;
  } catch (error) {
    if (!(error instanceof InvalidEventStreamError)) throw error;
    return { memoryId, tenantId, kind: 'invalid_stream', detail: error.message };
  }
  const fields = projectionDrift(replayed, projection);
  return fields.length === 0 ? null : { memoryId, tenantId, kind: 'fields', fields };
}
