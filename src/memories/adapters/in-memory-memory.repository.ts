import { Memory, type MemorySnapshot } from '../domain/memory.js';
import type { MemoryEvent } from '../domain/memory-events.js';
import type { MemoryId, SubjectId, TenantId } from '../domain/value-objects.js';
import {
  ConcurrentWriteError,
  MemoryRepository,
  type MemoryQuery,
  type SubjectSummary,
} from '../application/ports.js';

/** Deterministic fake of the repository port for unit tests. Same contract as the Drizzle one. */
export class InMemoryMemoryRepository extends MemoryRepository {
  private readonly streams = new Map<MemoryId, MemoryEvent[]>();

  findById(tenantId: TenantId, id: MemoryId): Promise<Memory | null> {
    const events = this.stream(tenantId, id);
    return Promise.resolve(events.length === 0 ? null : Memory.rehydrate(events));
  }

  list(query: MemoryQuery): Promise<MemorySnapshot[]> {
    const snapshots = [...this.streams.values()]
      .map((events) => Memory.rehydrate(events).snapshot)
      .filter(
        (s) =>
          s.tenantId === query.tenantId &&
          s.subjectId === query.subjectId &&
          query.statuses.includes(s.status),
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return Promise.resolve(snapshots);
  }

  history(tenantId: TenantId, id: MemoryId): Promise<MemoryEvent[]> {
    return Promise.resolve([...this.stream(tenantId, id)]);
  }

  subjects(tenantId: TenantId): Promise<SubjectSummary[]> {
    const bySubject = new Map<SubjectId, SubjectSummary>();
    for (const events of this.streams.values()) {
      const s = Memory.rehydrate(events).snapshot;
      if (s.tenantId !== tenantId) continue;
      const prev = bySubject.get(s.subjectId);
      bySubject.set(s.subjectId, {
        subjectId: s.subjectId,
        activeMemories: (prev?.activeMemories ?? 0) + (s.status === 'active' ? 1 : 0),
        totalMemories: (prev?.totalMemories ?? 0) + 1,
        lastUpdatedAt:
          prev !== undefined && prev.lastUpdatedAt > s.updatedAt ? prev.lastUpdatedAt : s.updatedAt,
      });
    }
    return Promise.resolve(
      [...bySubject.values()].sort(
        (a, b) =>
          b.lastUpdatedAt.getTime() - a.lastUpdatedAt.getTime() ||
          a.subjectId.localeCompare(b.subjectId),
      ),
    );
  }

  save(...memories: Memory[]): Promise<void> {
    for (const memory of memories) {
      const stored = this.streams.get(memory.snapshot.id)?.length ?? 0;
      if (stored !== memory.version - memory.uncommittedEvents.length) {
        return Promise.reject(new ConcurrentWriteError(memory.snapshot.id));
      }
    }
    for (const memory of memories) {
      const stream = this.streams.get(memory.snapshot.id) ?? [];
      this.streams.set(memory.snapshot.id, [...stream, ...memory.uncommittedEvents]);
      memory.markCommitted();
    }
    return Promise.resolve();
  }

  private stream(tenantId: TenantId, id: MemoryId): MemoryEvent[] {
    const events = this.streams.get(id) ?? [];
    return events[0]?.tenantId === tenantId ? events : [];
  }
}
