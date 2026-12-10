/**
 * Recall scoring. A memory's score is the weighted sum of three factors in [0, 1]:
 * similarity to the query, recency (exponential decay with a half-life, from when the fact was
 * said) and importance.
 * Each factor is reported with its weight and contribution, so a caller can see why a memory
 * ranked where it did.
 */
export interface RecallWeights {
  readonly similarity: number;
  readonly recency: number;
  readonly importance: number;
}

export interface ScoringSettings {
  readonly weights: RecallWeights;
  readonly halfLifeDays: number;
}

export interface FactorScore {
  /** The factor itself, in [0, 1]. */
  readonly value: number;
  readonly weight: number;
  /** value × weight; the contributions add up to the score. */
  readonly contribution: number;
}

export interface ScoreBreakdown {
  readonly similarity: FactorScore & { readonly cosine: number };
  readonly recency: FactorScore & { readonly ageDays: number };
  readonly importance: FactorScore;
}

export interface ScoredCandidate<T> {
  readonly item: T;
  readonly score: number;
  readonly breakdown: ScoreBreakdown;
}

export interface Candidate<T> {
  readonly item: T;
  /** Cosine similarity between the query and the memory embeddings, in [-1, 1]. */
  readonly cosine: number;
  readonly importance: number;
  /** When the fact was said; recency decays from here. */
  readonly statedAt: Date;
}

const DAY_MS = 86_400_000;

export class InvalidRecallSettingsError extends Error {
  readonly code = 'invalid_recall_settings';

  constructor(message: string) {
    super(message);
    this.name = 'InvalidRecallSettingsError';
  }
}

export function assertValidSettings(settings: ScoringSettings): void {
  const { similarity, recency, importance } = settings.weights;
  const weights = [similarity, recency, importance];
  if (weights.some((w) => !Number.isFinite(w) || w < 0)) {
    throw new InvalidRecallSettingsError('Recall weights must be non-negative numbers');
  }
  if (weights.every((w) => w === 0)) {
    throw new InvalidRecallSettingsError('At least one recall weight must be positive');
  }
  if (!(settings.halfLifeDays > 0)) {
    throw new InvalidRecallSettingsError('The recency half-life must be positive');
  }
}

/** Exponential decay: 1 now, 0.5 after one half-life. Future timestamps count as now. */
export function recencyFactor(statedAt: Date, now: Date, halfLifeDays: number): number {
  const ageDays = Math.max(0, now.getTime() - statedAt.getTime()) / DAY_MS;
  return Math.pow(0.5, ageDays / halfLifeDays);
}

/** Cosine in [-1, 1] mapped to a factor in [0, 1]; opposite or unrelated vectors score 0. */
export function similarityFactor(cosine: number): number {
  return Math.min(1, Math.max(0, cosine));
}

export function scoreCandidate<T>(
  candidate: Candidate<T>,
  now: Date,
  settings: ScoringSettings,
): ScoredCandidate<T> {
  const { weights, halfLifeDays } = settings;
  const ageDays = Math.max(0, now.getTime() - candidate.statedAt.getTime()) / DAY_MS;
  const factor = (value: number, weight: number): FactorScore => ({
    value,
    weight,
    contribution: value * weight,
  });
  const breakdown: ScoreBreakdown = {
    similarity: {
      ...factor(similarityFactor(candidate.cosine), weights.similarity),
      cosine: candidate.cosine,
    },
    recency: {
      ...factor(recencyFactor(candidate.statedAt, now, halfLifeDays), weights.recency),
      ageDays,
    },
    importance: factor(candidate.importance, weights.importance),
  };
  const score =
    breakdown.similarity.contribution +
    breakdown.recency.contribution +
    breakdown.importance.contribution;
  return { item: candidate.item, score, breakdown };
}

/** Scores every candidate and returns the best `limit`, highest score first; ties keep input order. */
export function rank<T>(
  candidates: readonly Candidate<T>[],
  now: Date,
  settings: ScoringSettings,
  limit: number,
): ScoredCandidate<T>[] {
  assertValidSettings(settings);
  return candidates
    .map((c, index) => ({ scored: scoreCandidate(c, now, settings), index }))
    .sort((a, b) => b.scored.score - a.scored.score || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.scored);
}

/** Cosine similarity of two vectors of the same length; 0 when either is all zeros. */
export function cosine(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) {
    throw new RangeError(`Vectors differ in length: ${a.length} and ${b.length}`);
  }
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}
