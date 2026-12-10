import { Inject, Injectable } from '@nestjs/common';
import { Clock } from '../../memories/application/ports.js';
import type { MemorySnapshot } from '../../memories/domain/memory.js';
import { SubjectId, TenantId } from '../../memories/domain/value-objects.js';
import {
  rank,
  type RecallWeights,
  type ScoredCandidate,
  type ScoringSettings,
} from '../domain/scoring.js';
import { Embedder, RECALL_SETTINGS, RecallIndex } from './ports.js';

export interface RecallCommand {
  readonly tenantId: string;
  readonly subjectId: string;
  readonly query: string;
  readonly limit: number;
  /** Overrides the configured weights for this call (the inspector's playground uses it). */
  readonly weights?: RecallWeights;
  /**
   * Measures recency at this time instead of now: a replayed or evaluated conversation is
   * recalled as of the date its question was asked.
   */
  readonly asOf?: Date | undefined;
}

export interface RecallResult {
  readonly embedder: string;
  readonly results: ScoredCandidate<MemorySnapshot>[];
}

/** Candidates fetched by similarity before re-ranking with recency and importance. */
export const CANDIDATE_POOL_MIN = 50;
const CANDIDATE_POOL_FACTOR = 5;
const EMBED_BATCH = 100;

/** The embedder returned vectors of another length than it states: a configuration error. */
export class EmbeddingDimensionMismatchError extends Error {
  readonly code = 'embedding_dimension_mismatch';

  constructor(model: string, expected: number, actual: number) {
    super(
      `Embedder ${model} returned ${actual.toString()} dimensions, configured for ${expected.toString()} (EMBEDDING_DIMENSIONS)`,
    );
  }
}

/**
 * Recalls the memories that best answer a query, each with its score breakdown. Memories whose
 * embedding is missing or stale are embedded first, so writes never wait on an embedder.
 */
@Injectable()
export class Recall {
  constructor(
    private readonly index: RecallIndex,
    private readonly embedder: Embedder,
    private readonly clock: Clock,
    @Inject(RECALL_SETTINGS) private readonly settings: ScoringSettings,
  ) {}

  async execute(command: RecallCommand): Promise<RecallResult> {
    const tenantId = TenantId(command.tenantId);
    const subjectId = SubjectId(command.subjectId);
    const model = this.embedder.model;
    await this.refreshEmbeddings(tenantId, subjectId);

    const [vector] = await this.embedder.embed([command.query]);
    if (vector === undefined) {
      throw new Error(`Embedder ${model} returned no vector for the query`);
    }
    this.assertDimensions(vector);
    const candidates = await this.index.nearest({
      tenantId,
      subjectId,
      model,
      vector,
      limit: Math.max(CANDIDATE_POOL_MIN, command.limit * CANDIDATE_POOL_FACTOR),
    });
    const settings = { ...this.settings, weights: command.weights ?? this.settings.weights };
    return {
      embedder: model,
      results: rank(candidates, command.asOf ?? this.clock.now(), settings, command.limit),
    };
  }

  private async refreshEmbeddings(tenantId: TenantId, subjectId: SubjectId): Promise<void> {
    const model = this.embedder.model;
    const stale = await this.index.staleEmbeddings(tenantId, subjectId, model);
    for (let start = 0; start < stale.length; start += EMBED_BATCH) {
      const batch = stale.slice(start, start + EMBED_BATCH);
      const vectors = await this.embedder.embed(batch.map((m) => m.content));
      vectors.forEach((v) => {
        this.assertDimensions(v);
      });
      await this.index.storeEmbeddings(
        tenantId,
        model,
        batch.map((m, i) => ({ ...m, vector: vectors[i] ?? [] })),
      );
    }
  }

  private assertDimensions(vector: readonly number[]): void {
    const expected = this.embedder.dimensions;
    if (expected !== undefined && vector.length !== expected) {
      throw new EmbeddingDimensionMismatchError(this.embedder.model, expected, vector.length);
    }
  }
}
