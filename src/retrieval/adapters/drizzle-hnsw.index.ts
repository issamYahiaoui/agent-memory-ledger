import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { Database } from '../../shared/database/database.js';
import { AnnIndex, type AnnIndexOutcome } from '../application/ports.js';

/** pgvector indexes `vector` columns of up to 2,000 dimensions with HNSW. */
export const HNSW_MAX_DIMENSIONS = 2000;

/**
 * Graph build settings. `m` is pgvector's default; `ef_construction` is raised from 64 so that
 * clusters of near-identical facts (one detail apart) stay connected, at the cost of slower
 * builds and inserts. Changing either gives the index a new name, so it is built again.
 */
export const HNSW_BUILD = { m: 16, efConstruction: 400 } as const;

/** One index per embedder, dimension and build settings; hashed, as a model name can be long. */
export function hnswIndexName(model: string, dimensions: number): string {
  const key = [model, dimensions, HNSW_BUILD.m, HNSW_BUILD.efConstruction].join('\n');
  const digest = createHash('sha256').update(key).digest('hex');
  return `memories_embedding_hnsw_${digest.slice(0, 16)}`;
}

const quoteLiteral = (value: string) => `'${value.replaceAll("'", "''")}'`;

/**
 * An HNSW index on `memories.embedding` for one embedder: a partial index over that model's rows,
 * on the column cast to the model's fixed dimension. The column itself stays dimensionless, so
 * switching embedders needs no migration. Built concurrently, so writes continue meanwhile; a
 * build that failed half-way leaves an invalid index, which is dropped and built again.
 */
@Injectable()
export class DrizzleHnswIndex extends AnnIndex {
  constructor(private readonly database: Database) {
    super();
  }

  async ensure(model: string, dimensions: number): Promise<AnnIndexOutcome> {
    if (!Number.isInteger(dimensions) || dimensions < 1 || dimensions > HNSW_MAX_DIMENSIONS) {
      return 'unsupported';
    }
    const name = hnswIndexName(model, dimensions);
    const existing = await this.database.db.execute<{ valid: boolean }>(
      sql`SELECT indisvalid AS valid FROM pg_index WHERE indexrelid = to_regclass(${name})`,
    );
    const valid = existing.rows[0]?.valid;
    if (valid === true) return 'exists';
    if (valid === false) {
      await this.database.db.execute(sql.raw(`DROP INDEX CONCURRENTLY IF EXISTS "${name}"`));
    }
    // DDL takes no bind parameters: the dimension is a checked integer, the model a quoted literal.
    await this.database.db.execute(
      sql.raw(
        `CREATE INDEX CONCURRENTLY IF NOT EXISTS "${name}" ON memories ` +
          `USING hnsw ((embedding::vector(${dimensions.toString()})) vector_cosine_ops) ` +
          `WITH (m = ${HNSW_BUILD.m.toString()}, ef_construction = ${HNSW_BUILD.efConstruction.toString()}) ` +
          `WHERE embedding_model = ${quoteLiteral(model)}`,
      ),
    );
    return 'created';
  }
}
