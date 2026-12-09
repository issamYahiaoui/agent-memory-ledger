import { Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, lt, or, sql } from 'drizzle-orm';
import { toSnapshot } from '../../memories/adapters/drizzle-memory.repository.js';
import type { MemorySnapshot } from '../../memories/domain/memory.js';
import { MemoryId, type SubjectId, type TenantId } from '../../memories/domain/value-objects.js';
import { SqlDatabase, type Db } from '../../shared/database/sql-database.js';
import { memories } from '../../shared/database/schema.js';
import type { Candidate } from '../domain/scoring.js';
import {
  RecallIndex,
  type EmbeddedMemory,
  type MemoryText,
  type NearestQuery,
} from '../application/ports.js';

const vectorLiteral = (v: readonly number[]) => `[${v.join(',')}]`;

/** How a query may use an HNSW index; absent where none exists (the browser playground). */
export interface HnswSearch {
  /** Candidates kept per search (`hnsw.ef_search`); raised to the limit when below it. */
  readonly efSearch: number;
}

/**
 * The nearest-neighbour query. The column has no fixed dimension (it depends on the embedder), so
 * it is cast to the query's dimension: that is the expression an HNSW index for one embedder
 * covers (`DrizzleHnswIndex`). Ordered by distance alone, or Postgres cannot read the order from
 * the index; `DrizzleRecallIndex.nearest` breaks ties.
 */
export function nearestSearch(db: Db, query: NearestQuery) {
  const dimensions = sql.raw(String(query.vector.length));
  const distance = sql<
    string | null
  >`(${memories.embedding}::vector(${dimensions}) <=> ${vectorLiteral(query.vector)}::vector(${dimensions}))`;
  return db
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
    .orderBy(distance)
    .limit(query.limit);
}

/**
 * Scopes the HNSW search settings to the current transaction. Iterative scans keep reading the
 * index until enough rows pass the tenant and subject filter; relaxed order is fine because the
 * rows are sorted again afterwards.
 */
export async function applyHnswSettings(tx: Db, efSearch: number): Promise<void> {
  await tx.execute(
    sql`SELECT set_config('hnsw.ef_search', ${String(efSearch)}, true), set_config('hnsw.iterative_scan', 'relaxed_order', true)`,
  );
}

/**
 * pgvector search. `<=>` is cosine distance. Postgres picks the HNSW index for large subjects and
 * the btree on tenant, subject and status for small ones, which it then scans exactly.
 */
@Injectable()
export class DrizzleRecallIndex extends RecallIndex {
  constructor(
    private readonly database: SqlDatabase,
    private readonly hnsw?: HnswSearch,
  ) {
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
          // "Model is distinct from `model`", written as ranges the partial btree index can use.
          // The embedding and its model are always set and cleared together.
          or(
            isNull(memories.embeddingModel),
            lt(memories.embeddingModel, model),
            gt(memories.embeddingModel, model),
          ),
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
    const rows =
      this.hnsw === undefined
        ? await nearestSearch(this.database.db, query)
        : await this.database.db.transaction(async (tx) => {
            await applyHnswSettings(tx, Math.max(this.hnsw?.efSearch ?? 0, query.limit));
            return nearestSearch(tx, query);
          });
    return rows
      .map(({ memory, distance: d }) => {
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
      })
      .sort((a, b) => b.cosine - a.cosine || a.item.id.localeCompare(b.item.id));
  }
}
