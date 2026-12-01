import type { MemoryId } from '../../memories/domain/value-objects.js';

/**
 * How a candidate fact relates to one stored memory:
 * - `duplicate`: says the same thing.
 * - `refinement`: the same fact, stated more completely or more recently; it replaces the memory.
 * - `complement`: the same topic with information the memory lacks; the two are merged.
 * - `contradiction`: the two cannot both be true.
 * - `unrelated`: no bearing on each other.
 */
export const RELATIONS = [
  'duplicate',
  'refinement',
  'complement',
  'contradiction',
  'unrelated',
] as const;
export type Relation = (typeof RELATIONS)[number];

/** One stored memory as the policy saw it when deciding. Part of the decision's recorded inputs. */
export interface Comparison {
  readonly memoryId: MemoryId;
  readonly content: string;
  /** 0 (nothing in common) to 1 (identical), as measured by the comparator. */
  readonly similarity: number;
  readonly relation: Relation;
}
