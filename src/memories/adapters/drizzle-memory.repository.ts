import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, max, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { SqlDatabase, type Tx } from '../../shared/database/sql-database.js';
import { ledgerEvents, memories } from '../../shared/database/schema.js';
import {
  ConcurrentWriteError,
  MemoryRepository,
  type MemoryQuery,
  type SubjectSummary,
} from '../application/ports.js';
import { InvalidEventStreamError } from '../domain/errors.js';
import { Memory, type MemorySnapshot } from '../domain/memory.js';
import { MEMORY_EVENT_TYPES, type MemoryEvent } from '../domain/memory-events.js';
import { Importance, MemoryId, SubjectId, TenantId } from '../domain/value-objects.js';

const UNIQUE_VIOLATION = '23505';

type MemoryRow = typeof memories.$inferSelect;
type LedgerEventRow = typeof ledgerEvents.$inferSelect;

/** Postgres adapter: the `ledger_events` table is the source of truth, `memories` its projection. */
@Injectable()
export class DrizzleMemoryRepository extends MemoryRepository {
  constructor(private readonly database: SqlDatabase) {
    super();
  }

  async findById(tenantId: TenantId, id: MemoryId): Promise<Memory | null> {
    const events = await this.history(tenantId, id);
    return events.length === 0 ? null : Memory.rehydrate(events);
  }

  async list(query: MemoryQuery): Promise<MemorySnapshot[]> {
    const rows = await this.database.db
      .select()
      .from(memories)
      .where(
        and(
          eq(memories.tenantId, query.tenantId),
          eq(memories.subjectId, query.subjectId),
          inArray(memories.status, [...query.statuses]),
        ),
      )
      .orderBy(desc(memories.createdAt), asc(memories.id));
    return rows.map(toSnapshot);
  }

  async history(tenantId: TenantId, id: MemoryId): Promise<MemoryEvent[]> {
    const rows = await this.database.db
      .select()
      .from(ledgerEvents)
      .where(and(eq(ledgerEvents.tenantId, tenantId), eq(ledgerEvents.memoryId, id)))
      .orderBy(asc(ledgerEvents.sequence));
    return rows.map(toEvent);
  }

  async subjects(tenantId: TenantId): Promise<SubjectSummary[]> {
    const lastUpdatedAt = max(memories.updatedAt);
    const rows = await this.database.db
      .select({
        subjectId: memories.subjectId,
        activeMemories: sql<number>`count(*) FILTER (WHERE ${memories.status} = 'active')`.mapWith(
          Number,
        ),
        totalMemories: count(),
        lastUpdatedAt,
      })
      .from(memories)
      .where(eq(memories.tenantId, tenantId))
      .groupBy(memories.subjectId)
      .orderBy(desc(lastUpdatedAt), asc(memories.subjectId));
    return rows.map((r) => ({
      subjectId: SubjectId(r.subjectId),
      activeMemories: r.activeMemories,
      totalMemories: r.totalMemories,
      lastUpdatedAt: r.lastUpdatedAt ?? new Date(0),
    }));
  }

  async save(...aggregates: Memory[]): Promise<void> {
    await commitInTransaction(this.database, aggregates, () => Promise.resolve());
  }
}

/**
 * Appends the memories' pending events and refreshes their projection in one transaction, with
 * `alsoWrite` run inside it, then marks the memories committed. Shared with other contexts that
 * must write memories atomically with records of their own (the policy decision ledger).
 */
export async function commitInTransaction(
  database: SqlDatabase,
  aggregates: readonly Memory[],
  alsoWrite: (tx: Tx) => Promise<void>,
): Promise<void> {
  const dirty = aggregates.filter((m) => m.uncommittedEvents.length > 0);
  try {
    await database.db.transaction(async (tx) => {
      for (const memory of dirty) {
        await writeProjection(tx, memory);
        await tx.insert(ledgerEvents).values(memory.uncommittedEvents.map(toRow));
      }
      await alsoWrite(tx);
    });
  } catch (error) {
    throw mapWriteError(error, dirty);
  }
  for (const memory of dirty) {
    memory.markCommitted();
  }
}

async function writeProjection(tx: Tx, memory: Memory): Promise<void> {
  const s = memory.snapshot;
  const expectedVersion = memory.version - memory.uncommittedEvents.length;
  const fields = {
    content: s.content,
    importance: s.importance,
    status: s.status,
    supersededBy: s.supersededBy,
    contradicts: [...s.contradicts],
    version: s.version,
    updatedAt: s.updatedAt,
    statedAt: s.statedAt,
  };
  if (expectedVersion === 0) {
    await tx.insert(memories).values({
      id: s.id,
      tenantId: s.tenantId,
      subjectId: s.subjectId,
      createdAt: s.createdAt,
      ...fields,
    });
    return;
  }
  // An embedding describes the content it was computed from; a content change discards it.
  const keepIfSameContent = (column: AnyPgColumn) =>
    sql`CASE WHEN ${memories.content} = ${s.content} THEN ${column} ELSE NULL END`;
  const updated = await tx
    .update(memories)
    .set({
      ...fields,
      embedding: keepIfSameContent(memories.embedding),
      embeddingModel: keepIfSameContent(memories.embeddingModel),
    })
    .where(
      and(
        eq(memories.id, s.id),
        eq(memories.tenantId, s.tenantId),
        eq(memories.version, expectedVersion),
      ),
    )
    .returning({ id: memories.id });
  if (updated.length === 0) {
    throw new ConcurrentWriteError(s.id);
  }
}

function mapWriteError(error: unknown, aggregates: readonly Memory[]): unknown {
  if (isUniqueViolation(error)) {
    return new ConcurrentWriteError(aggregates.map((m) => m.snapshot.id).join(', '));
  }
  return error;
}

/** node-postgres errors carry the SQLSTATE in `code`; Drizzle wraps them in `cause`. */
function isUniqueViolation(error: unknown): boolean {
  for (let e: unknown = error; e instanceof Error; e = e.cause) {
    if ((e as { code?: unknown }).code === UNIQUE_VIOLATION) {
      return true;
    }
  }
  return false;
}

function toRow(event: MemoryEvent): typeof ledgerEvents.$inferInsert {
  return {
    eventId: event.eventId,
    tenantId: event.tenantId,
    memoryId: event.memoryId,
    sequence: event.sequence,
    type: event.type,
    data: event.data,
    occurredAt: event.occurredAt,
  };
}

export function toEvent(row: LedgerEventRow): MemoryEvent {
  if (!(MEMORY_EVENT_TYPES as readonly string[]).includes(row.type)) {
    throw new InvalidEventStreamError(`Unknown event type ${row.type} at position ${row.position}`);
  }
  // The row was written by `toRow` from a typed event; its type tag selects the data shape.
  return {
    eventId: row.eventId,
    type: row.type,
    tenantId: TenantId(row.tenantId),
    memoryId: MemoryId(row.memoryId),
    sequence: row.sequence,
    occurredAt: row.occurredAt,
    data: row.data,
  } as unknown as MemoryEvent;
}

export function toSnapshot(row: MemoryRow): MemorySnapshot {
  return {
    id: MemoryId(row.id),
    tenantId: TenantId(row.tenantId),
    subjectId: SubjectId(row.subjectId),
    content: row.content,
    importance: Importance(row.importance),
    status: row.status,
    supersededBy: row.supersededBy === null ? null : MemoryId(row.supersededBy),
    contradicts: row.contradicts.map(MemoryId),
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    statedAt: row.statedAt,
  };
}
