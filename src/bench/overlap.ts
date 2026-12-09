/** One search result: a memory id and its cosine distance to the query. */
export interface Neighbour {
  readonly id: string;
  readonly distance: number;
}

export interface Overlap {
  /** Share of the exact top-k ids that the approximate top-k also returns. */
  readonly ids: number;
  /**
   * Share of the approximate top-k at least as close as the exact k-th result. Equal distances
   * are common (many memories share the query's words), and which of them an exact scan returns
   * is arbitrary, so this is the share of results an exact search could have returned.
   */
  readonly withinExactDistance: number;
}

const EPSILON = 1e-9;

/** Compares an approximate top-k with the exact top-k for the same query. */
export function overlapAt(
  k: number,
  approximate: readonly Neighbour[],
  exact: readonly Neighbour[],
): Overlap {
  const top = approximate.slice(0, k);
  const truth = exact.slice(0, k);
  const expected = truth.length;
  if (expected === 0) return { ids: 1, withinExactDistance: 1 };
  const ids = new Set(truth.map((n) => n.id));
  const kth = truth[expected - 1]?.distance ?? Infinity;
  return {
    ids: top.filter((n) => ids.has(n.id)).length / expected,
    withinExactDistance: top.filter((n) => n.distance <= kth + EPSILON).length / expected,
  };
}

/** Questions for the overlap check: the timed queries plus one per workload topic and place. */
export function overlapQueries(base: readonly string[]): string[] {
  const topics = ['tea', 'coffee', 'hiking', 'jazz', 'chess', 'running', 'baking', 'cycling'];
  const places = ['Lisbon', 'Paris', 'Lyon', 'Oslo', 'Porto', 'Kyoto'];
  return [
    ...base,
    ...topics.map((t) => `Does the user like ${t}?`),
    ...places.map((p) => `Did the user live in ${p}?`),
  ];
}
