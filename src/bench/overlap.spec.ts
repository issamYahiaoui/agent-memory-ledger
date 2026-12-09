import { overlapAt, overlapQueries } from './overlap.js';

const n = (id: string, distance: number) => ({ id, distance });

describe('overlapAt', () => {
  it('is 1 when the approximate search returns the exact neighbours', () => {
    const exact = [n('a', 0.1), n('b', 0.2)];
    expect(overlapAt(2, exact, exact)).toEqual({ ids: 1, withinExactDistance: 1 });
  });

  it('counts a tie at the k-th distance as an exact answer, but not as the same id', () => {
    const exact = [n('a', 0.1), n('b', 0.2)];
    const approximate = [n('a', 0.1), n('c', 0.2)];
    expect(overlapAt(2, approximate, exact)).toEqual({ ids: 0.5, withinExactDistance: 1 });
  });

  it('counts a farther result as a miss', () => {
    const exact = [n('a', 0.1), n('b', 0.2)];
    const approximate = [n('a', 0.1), n('d', 0.3)];
    expect(overlapAt(2, approximate, exact)).toEqual({ ids: 0.5, withinExactDistance: 0.5 });
  });

  it('only looks at the first k, and treats no exact result as nothing to miss', () => {
    expect(overlapAt(1, [n('a', 0.1), n('z', 0.9)], [n('a', 0.1), n('b', 0.2)]).ids).toBe(1);
    expect(overlapAt(10, [], [])).toEqual({ ids: 1, withinExactDistance: 1 });
  });
});

describe('overlapQueries', () => {
  it('adds one question per topic and place to the timed queries', () => {
    const queries = overlapQueries(['q']);
    expect(queries).toHaveLength(15);
    expect(queries[0]).toBe('q');
    expect(new Set(queries).size).toBe(queries.length);
  });
});
