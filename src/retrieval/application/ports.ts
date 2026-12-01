import type { MemorySnapshot } from '../../memories/domain/memory.js';
import type { MemoryId, SubjectId, TenantId } from '../../memories/domain/value-objects.js';
import type { Candidate, ScoringSettings } from '../domain/scoring.js';

/** Turns texts into vectors. Strategy: a deterministic hashing embedder, or a real model. */
export abstract class Embedder {
  /** Identifies the vector space; vectors from different models are never compared. */
  abstract readonly model: string;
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

export const RECALL_SETTINGS = Symbol('RECALL_SETTINGS');
export type { ScoringSettings };
