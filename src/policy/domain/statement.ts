/**
 * The surface structure of a stated fact, shared by every comparator: its content terms, whether
 * it affirms or denies, and whether two statements differ only in one value. Pure, no model.
 */

const STOPWORDS = new Set(
  'a an the and or but of to in on at for with from by about as is are was were be been being am it its this that these those there their they them he she his her him i me my we our you your user do does did has have had'.split(
    ' ',
  ),
);
const NEGATIONS = new Set(['not', 'no', 'never', 'nobody', 'nothing', 'neither', 'nor']);
const POSITIVE = new Set(
  'like likes liked love loves loved enjoy enjoys enjoyed prefer prefers preferred'.split(' '),
);
const NEGATIVE = new Set(
  'hate hates hated dislike dislikes disliked avoid avoids avoided'.split(' '),
);

/** The longest run of words a value change may replace on each side ("New York" for "Lyon"). */
const MAX_VALUE_WORDS = 2;

export interface Statement {
  /** Every word, lower-cased, in order; "doesn't" becomes "does not". */
  readonly words: readonly string[];
  /** Content words, stemmed, without stopwords, negations or like/dislike verbs. */
  readonly terms: ReadonlySet<string>;
  /** +1 affirms, -1 denies. */
  readonly polarity: 1 | -1;
}

export function parseStatement(text: string): Statement {
  const words = text
    .toLowerCase()
    .replace(/n['’]t\b/gu, ' not')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 0);
  let polarity: 1 | -1 = 1;
  const terms = new Set<string>();
  for (const word of words) {
    if (isPolar(word)) {
      polarity = polarity === 1 ? -1 : 1;
    } else if (!POSITIVE.has(word) && !STOPWORDS.has(word)) {
      terms.add(stem(word));
    }
  }
  return { words, terms, polarity };
}

/**
 * True when the two statements are the same sentence except for one short run of words in the
 * same place, and the words they share carry content: "lives in Paris" against "lives in Lyon".
 * That is a changed value, which cannot be told from a paraphrase by similarity alone.
 */
export function isValueChange(a: Statement, b: Statement): boolean {
  const prefix = commonPrefix(a.words, b.words);
  const suffix = commonPrefix(
    [...a.words.slice(prefix)].reverse(),
    [...b.words.slice(prefix)].reverse(),
  );
  const changedA = a.words.slice(prefix, a.words.length - suffix);
  const changedB = b.words.slice(prefix, b.words.length - suffix);
  if (changedA.length === 0 || changedB.length === 0) return false;
  if (changedA.length > MAX_VALUE_WORDS || changedB.length > MAX_VALUE_WORDS) return false;
  if ([...changedA, ...changedB].some(isPolar)) return false;
  const kept = [...a.words.slice(0, prefix), ...a.words.slice(a.words.length - suffix)];
  return kept.some(isContent) && changedA.some(isContent) && changedB.some(isContent);
}

export function isSubset(small: ReadonlySet<string>, large: ReadonlySet<string>): boolean {
  for (const term of small) if (!large.has(term)) return false;
  return true;
}

export function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  let shared = 0;
  for (const term of a) if (b.has(term)) shared += 1;
  return shared / (a.size + b.size - shared);
}

function isPolar(word: string): boolean {
  return NEGATIONS.has(word) || NEGATIVE.has(word);
}

function isContent(word: string): boolean {
  return !STOPWORDS.has(word) && !POSITIVE.has(word) && !isPolar(word);
}

/** Crude stem: drops a plural or third-person "s" so "drinks" matches "drink". */
function stem(word: string): string {
  return word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
}

function commonPrefix(a: readonly string[], b: readonly string[]): number {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n += 1;
  return n;
}
