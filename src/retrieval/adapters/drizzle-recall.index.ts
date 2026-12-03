import { Injectable } from '@nestjs/common';
import { and, eq, isNull, or, sql } from 'drizzle-orm';
import { toSnapshot } from '../../memories/adapters/drizzle-memory.repository.js';
import type { MemorySnapshot } from '../../memories/domain/memory.js';
import { MemoryId, type SubjectId, type TenantId } from '../../memories/domain/value-objects.js';
import { SqlDatabase } from '../../shared/database/sql-database.js';
import { memories } from '../../shared/database/schema.js';
import type { Candidate } from '../domain/scoring.js';
import {
  RecallIndex,
  type EmbeddedMemory,
  type MemoryText,
  type NearestQuery,
} from '../application/ports.js';

const vectorLiteral = (v: readonly number[]) => `[${v.join(',')}]`;

/**
 * pgvector search. `<=>` is cosine distance; the filter on tenant, subject and status uses the
 * btree index, then the subject's vectors are scanned exactly. The column has no fixed dimension
 * (it depends on the embedder), so there is no ANN index.
 */
@Injectable()
export class DrizzleRecallIndex extends RecallIndex {
  constructor(private readonly database: SqlDatabase) {
    super();
  }

  async staleEmbeddings(
    tenantId: TenantId,
    subjectId: SubjectId,
    model: string,
  ): Promise<MemoryText[]> {
    const rows = await this.database.db
      .select({ id: memories.id, content: memories.content })
      .from(memories)
      .where(
        and(
          eq(memories.tenantId, tenantId),
          eq(memories.subjectId, subjectId),
          eq(memories.status, 'active'),
          or(isNull(memories.embedding), sql`${memories.embeddingModel} IS DISTINCT FROM ${model}`),
        ),
      );
    return rows.map((r) => ({ id: MemoryId(r.id), content: r.content }));
  }

  async storeEmbeddings(
    tenantId: TenantId,
    model: string,
    entries: readonly EmbeddedMemory[],
  ): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      for (const entry of entries) {
        await tx
          .update(memories)
          .set({ embedding: [...entry.vector], embeddingModel: model })
          .where(
            and(
              eq(memories.id, entry.id),
              eq(memories.tenantId, tenantId),
              eq(memories.content, entry.content),
            ),
          );
      }
    });
  }

  async nearest(query: NearestQuery): Promise<Candidate<MemorySnapshot>[]> {
    const distance = sql<
      string | null
    >`(${memories.embedding} <=> ${vectorLiteral(query.vector)}::vector)`;
    const rows = await this.database.db
      .select({ memory: memories, distance })
      .from(memories)
      .where(
        and(
          eq(memories.tenantId, query.tenantId),
          eq(memories.subjectId, query.subjectId),
          eq(memories.status, 'active'),
          eq(memories.embeddingModel, query.model),
        ),
      )
      .orderBy(distance, memories.id)
      .limit(query.limit);
    return rows.map(({ memory, distance: d }) => {
      const snapshot = toSnapshot(memory);
      // node-postgres returns float8 as text. A zero vector has no direction: pgvector returns
      // NaN, which ranks as unrelated.
      const value = Number(d);
      const cos = Number.isFinite(value) ? 1 - value : 0;
      return {
        item: snapshot,
        cosine: cos,
        importance: snapshot.importance,
        updatedAt: snapshot.updatedAt,
      };
    });
  }
}
