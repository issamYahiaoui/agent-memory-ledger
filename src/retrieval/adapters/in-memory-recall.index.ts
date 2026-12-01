import type { MemoryRepository } from '../../memories/application/ports.js';
import type { MemorySnapshot } from '../../memories/domain/memory.js';
import type { MemoryId, SubjectId, TenantId } from '../../memories/domain/value-objects.js';
import { cosine, type Candidate } from '../domain/scoring.js';
import {
  RecallIndex,
  type EmbeddedMemory,
  type MemoryText,
  type NearestQuery,
} from '../application/ports.js';

interface Stored {
  readonly tenantId: TenantId;
  readonly content: string;
  readonly model: string;
  readonly vector: readonly number[];
}

/** Deterministic fake of the recall index over a memory repository, for unit tests. */
export class InMemoryRecallIndex extends RecallIndex {
  private readonly vectors = new Map<MemoryId, Stored>();

  constructor(private readonly memories: MemoryRepository) {
    super();
  }

  async staleEmbeddings(
    tenantId: TenantId,
    subjectId: SubjectId,
    model: string,
  ): Promise<MemoryText[]> {
    const active = await this.active(tenantId, subjectId);
    return active
      .filter((m) => this.fresh(m, model) === undefined)
      .map((m) => ({ id: m.id, content: m.content }));
  }

  storeEmbeddings(
    tenantId: TenantId,
    model: string,
    entries: readonly EmbeddedMemory[],
  ): Promise<void> {
    for (const e of entries) {
      this.vectors.set(e.id, { tenantId, content: e.content, model, vector: e.vector });
    }
    return Promise.resolve();
  }

  async nearest(query: NearestQuery): Promise<Candidate<MemorySnapshot>[]> {
    const active = await this.active(query.tenantId, query.subjectId);
    return active
      .flatMap((m) => {
        const stored = this.fresh(m, query.model);
        return stored === undefined
          ? []
          : [
              {
                item: m,
                cosine: cosine(stored.vector, query.vector),
                importance: m.importance,
                updatedAt: m.updatedAt,
              },
            ];
      })
      .sort((a, b) => b.cosine - a.cosine)
      .slice(0, query.limit);
  }

  private active(tenantId: TenantId, subjectId: SubjectId): Promise<MemorySnapshot[]> {
    return this.memories.list({ tenantId, subjectId, statuses: ['active'] });
  }

  private fresh(m: MemorySnapshot, model: string): Stored | undefined {
    const stored = this.vectors.get(m.id);
    return stored?.model === model && stored.content === m.content && stored.tenantId === m.tenantId
      ? stored
      : undefined;
  }
}
