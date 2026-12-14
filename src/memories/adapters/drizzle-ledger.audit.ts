import { asc, gt, inArray } from 'drizzle-orm';
import { SqlDatabase } from '../../shared/database/sql-database.js';
import { ledgerEvents, memories } from '../../shared/database/schema.js';
import { LedgerAudit, type StoredMemory } from '../application/ports.js';
import type { MemoryEvent } from '../domain/memory-events.js';
import type { MemoryId } from '../domain/value-objects.js';
import { toEvent, toSnapshot } from './drizzle-memory.repository.js';

/**
 * Pages through `memories` by id and loads each page's streams from `ledger_events` in one query.
 * Every event row references a projection row (foreign key), so paging the projection covers the
 * whole ledger.
 */
export class DrizzleLedgerAudit extends LedgerAudit {
  constructor(private readonly database: SqlDatabase) {
    super();
  }

  async page(after: MemoryId | null, limit: number): Promise<StoredMemory[]> {
    const rows = await this.database.db
      .select()
      .from(memories)
      .where(after === null ? undefined : gt(memories.id, after))
      .orderBy(asc(memories.id))
      .limit(limit);
    if (rows.length === 0) return [];
    const eventRows = await this.database.db
      .select()
      .from(ledgerEvents)
      .where(
        inArray(
          ledgerEvents.memoryId,
          rows.map((r) => r.id),
        ),
      )
      .orderBy(asc(ledgerEvents.memoryId), asc(ledgerEvents.sequence));
    const streams = new Map<string, MemoryEvent[]>();
    for (const row of eventRows) {
      const stream = streams.get(row.memoryId) ?? [];
      stream.push(toEvent(row));
      streams.set(row.memoryId, stream);
    }
    return rows.map((row) => ({ projection: toSnapshot(row), events: streams.get(row.id) ?? [] }));
  }
}
