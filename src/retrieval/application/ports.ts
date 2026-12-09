import type { MemorySnapshot } from '../../memories/domain/memory.js';
import type { MemoryId, SubjectId, TenantId } from '../../memories/domain/value-objects.js';
import type { Candidate, ScoringSettings } from '../domain/scoring.js';

/** Turns texts into vectors. Strategy: a deterministic hashing embedder, or a real model. */
export abstract class Embedder {
  /** Identifies the vector space; vectors from different models are never compared. */
  abstract readonly model: string;
  /**
   * Length of every vector the model returns, when known. With it, the model's vectors get an
   * approximate nearest-neighbour index; without it, recall scans the subject's vectors exactly.
   */
  abstract readonly dimensions: number | undefined;
  /** One vector per text, in input order. */
  abstract embed(texts: readonly string[]): Promise<number[][]>;
}

export interface MemoryText {
  readonly id: MemoryId;
  readonly content: string;
}

export interface EmbeddedMemory extends MemoryText {
  readonly vector: readonly number[];
}

export interface NearestQuery {
  readonly tenantId: TenantId;
  readonly subjectId: SubjectId;
  readonly model: string;
  readonly vector: readonly number[];
  readonly limit: number;
}

/** Vector search over the active memories of one subject, scoped to one tenant. */
export abstract class RecallIndex {
  /** Active memories with no embedding from `model` for their current content. */
  abstract staleEmbeddings(
    tenantId: TenantId,
    subjectId: SubjectId,
    model: string,
  ): Promise<MemoryText[]>;
  /** Stores embeddings; one whose memory content changed in the meantime is dropped. */
  abstract storeEmbeddings(
    tenantId: TenantId,
    model: string,
    entries: readonly EmbeddedMemory[],
  ): Promise<void>;
  /** The `limit` active memories closest to the vector, closest first, with their cosine. */
  abstract nearest(query: NearestQuery): Promise<Candidate<MemorySnapshot>[]>;
}

/**
 * An approximate nearest-neighbour index over one embedder's vectors. Exact search stays correct
 * without it; the index only makes large subjects fast.
 */
export abstract class AnnIndex {
  /** Creates the index for `model` if it is missing or unusable. Safe to call on every start. */
  abstract ensure(model: string, dimensions: number): Promise<AnnIndexOutcome>;
}

export type AnnIndexOutcome = 'created' | 'exists' | 'unsupported';

export const RECALL_SETTINGS = Symbol('RECALL_SETTINGS');
export type { ScoringSettings };
