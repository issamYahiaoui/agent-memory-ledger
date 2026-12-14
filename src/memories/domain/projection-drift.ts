import type { MemorySnapshot } from './memory.js';

/** A projected field that can disagree with the state its events rebuild. */
export type ProjectedField = Exclude<keyof MemorySnapshot, 'id'>;

type Same<K extends ProjectedField> = (a: MemorySnapshot[K], b: MemorySnapshot[K]) => boolean;

const equal = <T>(a: T, b: T): boolean => a === b;
const sameInstant = (a: Date, b: Date): boolean => a.getTime() === b.getTime();
const sameList = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((value, i) => value === b[i]);

/** How each field is compared; `satisfies` makes a new snapshot field a compile error here. */
const COMPARATORS = {
  tenantId: equal,
  subjectId: equal,
  content: equal,
  importance: equal,
  status: equal,
  supersededBy: equal,
  contradicts: sameList,
  version: equal,
  createdAt: sameInstant,
  updatedAt: sameInstant,
  statedAt: sameInstant,
} satisfies { [K in ProjectedField]: Same<K> };

const FIELDS = Object.keys(COMPARATORS) as ProjectedField[];

/**
 * The fields where a stored projection differs from the state replayed from the ledger, in a
 * fixed order. Empty when the projection is exactly what the events produce.
 */
export function projectionDrift(
  replayed: MemorySnapshot,
  projected: MemorySnapshot,
): ProjectedField[] {
  return FIELDS.filter((field) => {
    const same = COMPARATORS[field] as Same<typeof field>;
    return !same(replayed[field], projected[field]);
  });
}
