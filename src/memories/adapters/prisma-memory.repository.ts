import { Injectable } from '@nestjs/common';
import {
  Prisma,
  type LedgerEvent,
  type Memory as MemoryRow,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../shared/prisma.service.js';
import { ConcurrentWriteError, MemoryRepository, type MemoryQuery } from '../application/ports.js';
import { Memory, type MemorySnapshot } from '../domain/memory.js';
import { MEMORY_EVENT_TYPES, type MemoryEvent } from '../domain/memory-events.js';
import { Importance, MemoryId, SubjectId, TenantId } from '../domain/value-objects.js';
import { InvalidEventStreamError } from '../domain/errors.js';

const UNIQUE_VIOLATION = 'P2002';

/** Postgres adapter: the `ledger_events` table is the source of truth, `memories` its projection. */
@Injectable()
export class PrismaMemoryRepository extends MemoryRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findById(tenantId: TenantId, id: MemoryId): Promise<Memory | null> {
    const events = await this.history(tenantId, id);
    return events.length === 0 ? null : Memory.rehydrate(events);
  }

  async list(query: MemoryQuery): Promise<MemorySnapshot[]> {
    const rows = await this.prisma.memory.findMany({
      where: {
        tenantId: query.tenantId,
        subjectId: query.subjectId,
        status: { in: [...query.statuses] },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    return rows.map(toSnapshot);
  }

  async history(tenantId: TenantId, id: MemoryId): Promise<MemoryEvent[]> {
    const rows = await this.prisma.ledgerEvent.findMany({
      where: { tenantId, memoryId: id },
      orderBy: { sequence: 'asc' },
    });
    return rows.map(toEvent);
  }

  async save(...memories: Memory[]): Promise<void> {
    const dirty = memories.filter((m) => m.uncommittedEvents.length > 0);
    try {
      await this.prisma.$transaction(async (tx) => {
        for (const memory of dirty) {
          await writeProjection(tx, memory);
          await tx.ledgerEvent.createMany({ data: memory.uncommittedEvents.map(toRow) });
        }
      });
    } catch (error) {
      throw mapWriteError(error, dirty);
    }
    for (const memory of dirty) {
      memory.markCommitted();
    }
  }
}

type Tx = Prisma.TransactionClient;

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
  };
  if (expectedVersion === 0) {
    await tx.memory.create({
      data: {
        id: s.id,
        tenantId: s.tenantId,
        subjectId: s.subjectId,
        createdAt: s.createdAt,
        ...fields,
      },
    });
    return;
  }
  const { count } = await tx.memory.updateMany({
    where: { id: s.id, tenantId: s.tenantId, version: expectedVersion },
    data: fields,
  });
  if (count === 0) {
    throw new ConcurrentWriteError(s.id);
  }
}

function mapWriteError(error: unknown, memories: Memory[]): unknown {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION) {
    return new ConcurrentWriteError(memories.map((m) => m.snapshot.id).join(', '));
  }
  return error;
}

function toRow(event: MemoryEvent): Prisma.LedgerEventCreateManyInput {
  return {
    eventId: event.eventId,
    tenantId: event.tenantId,
    memoryId: event.memoryId,
    sequence: event.sequence,
    type: event.type,
    data: event.data as unknown as Prisma.InputJsonObject,
    occurredAt: event.occurredAt,
  };
}

function toEvent(row: LedgerEvent): MemoryEvent {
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

function toSnapshot(row: MemoryRow): MemorySnapshot {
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
  };
}
