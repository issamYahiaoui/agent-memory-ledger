/**
 * A deterministic write workload for the decision-share benchmark: a fixed list of user turns
 * built from templates, with repeats (duplicates), refinements, negations and complements in a
 * fixed proportion, so every run asks the write policy the same questions.
 */
const subjects = ['tea', 'coffee', 'hiking', 'jazz', 'chess', 'running', 'baking', 'cycling'];
const places = ['Lisbon', 'Paris', 'Lyon', 'Oslo', 'Porto', 'Kyoto'];

/** A small deterministic PRNG (mulberry32), so the workload never depends on Math.random. */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `count` user turns for one subject, the same for the same seed. */
export function writeWorkload(count: number, seed = 42): string[] {
  const random = prng(seed);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(random() * xs.length)] as T;
  const said: string[] = [];
  const turns: string[] = [];
  for (let i = 0; i < count; i++) {
    const r = random();
    const previous = said.length > 0 ? pick(said) : undefined;
    let turn: string;
    if (previous !== undefined && r < 0.2) {
      turn = previous; // repeated
    } else if (previous !== undefined && r < 0.3) {
      turn = `${previous} every weekend`; // refinement
    } else if (previous !== undefined && r < 0.38) {
      turn = previous.replace(/^I /, 'I do not ').replace(/^I do not do not /, 'I '); // negation
    } else if (r < 0.7) {
      turn = `I like ${pick(subjects)} number ${i}`;
    } else {
      turn = `I lived in ${pick(places)} in ${1990 + (i % 30)}`;
    }
    said.push(turn);
    turns.push(`${turn}.`);
  }
  return turns;
}

/**
 * `count` distinct facts for the recall benchmark: the write workload, with each repeat made
 * unique by a numbered detail. The write policy never stores the same fact twice, so a real
 * subject holds no exact duplicates; thousands of identical vectors would also be a pathological
 * case for an HNSW graph rather than a realistic one.
 */
export function recallCorpus(count: number, seed = 42): string[] {
  const seen = new Set<string>();
  return writeWorkload(count, seed).map((turn, i) => {
    const fact = seen.has(turn) ? `${turn.slice(0, -1)} (entry ${i.toString()}).` : turn;
    seen.add(fact);
    return fact;
  });
}
