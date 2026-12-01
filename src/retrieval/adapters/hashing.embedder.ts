import { Embedder } from '../application/ports.js';

const STOPWORDS = new Set(
  'a an the and or but of to in on at for with by from is are was were be been am i me my we our you your he she it its they them their this that these those do does did has have had not no as so if then than there here what which who whom when where why how'.split(
    ' ',
  ),
);

/**
 * Deterministic fake embedder for CI and offline use: feature hashing of content words and their
 * character trigrams into a fixed-size, L2-normalised vector. Texts that share words or word
 * stems land close together; paraphrases with no shared words do not.
 */
export class HashingEmbedder extends Embedder {
  readonly model: string;

  constructor(private readonly dimensions = 256) {
    super();
    this.model = `hashing-${dimensions}`;
  }

  embed(texts: readonly string[]): Promise<number[][]> {
    return Promise.resolve(texts.map((t) => this.vector(t)));
  }

  private vector(text: string): number[] {
    const v = new Array<number>(this.dimensions).fill(0);
    for (const word of contentWords(text)) {
      this.add(v, `w:${word}`, 1);
      const padded = `^${word}$`;
      for (let i = 0; i + 3 <= padded.length; i++) {
        this.add(v, `t:${padded.slice(i, i + 3)}`, 0.5);
      }
    }
    const norm = Math.sqrt(v.reduce((sum, x) => sum + x * x, 0));
    return norm === 0 ? v : v.map((x) => x / norm);
  }

  private add(v: number[], feature: string, weight: number): void {
    const h = fnv1a(feature);
    const index = h % this.dimensions;
    v[index] = (v[index] ?? 0) + ((h >>> 31) & 1 ? -weight : weight);
  }
}

export function contentWords(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((w) => !STOPWORDS.has(w))
    .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));
}

/** 32-bit FNV-1a, unsigned. */
function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
