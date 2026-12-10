import {
  cosine,
  InvalidRecallSettingsError,
  rank,
  recencyFactor,
  scoreCandidate,
  similarityFactor,
  type ScoringSettings,
} from './scoring.js';

const now = new Date('2026-06-01T00:00:00Z');
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);
const settings: ScoringSettings = {
  weights: { similarity: 0.6, recency: 0.2, importance: 0.2 },
  halfLifeDays: 30,
};

describe('recall scoring', () => {
  it('halves recency every half-life and treats future timestamps as now', () => {
    expect(recencyFactor(now, now, 30)).toBe(1);
    expect(recencyFactor(daysAgo(30), now, 30)).toBeCloseTo(0.5);
    expect(recencyFactor(daysAgo(60), now, 30)).toBeCloseTo(0.25);
    expect(recencyFactor(new Date(now.getTime() + 1e6), now, 30)).toBe(1);
  });

  it('measures age from when the fact was stated, against the given time', () => {
    const statedAt = new Date('2023-05-01T09:00:00Z');
    const askedAt = new Date('2023-05-31T09:00:00Z');
    const scored = scoreCandidate(
      { item: 'm', cosine: 0.5, importance: 0.5, statedAt },
      askedAt,
      settings,
    );

    expect(scored.breakdown.recency.ageDays).toBeCloseTo(30);
    expect(scored.breakdown.recency.value).toBeCloseTo(0.5);
  });

  it('clamps cosine to [0, 1]', () => {
    expect(similarityFactor(-0.4)).toBe(0);
    expect(similarityFactor(0.7)).toBe(0.7);
    expect(similarityFactor(1.0000001)).toBe(1);
  });

  it('reports a breakdown whose contributions add up to the score', () => {
    const scored = scoreCandidate(
      { item: 'm', cosine: 0.8, importance: 0.5, statedAt: daysAgo(30) },
      now,
      settings,
    );
    const { similarity, recency, importance } = scored.breakdown;
    expect(similarity).toMatchObject({ value: 0.8, weight: 0.6, cosine: 0.8 });
    expect(similarity.contribution).toBeCloseTo(0.48);
    expect(recency.ageDays).toBeCloseTo(30);
    expect(recency.contribution).toBeCloseTo(0.1);
    expect(importance.contribution).toBeCloseTo(0.1);
    expect(scored.score).toBeCloseTo(0.68);
  });

  it('ranks by score, keeps input order on ties and cuts at the limit', () => {
    const ranked = rank(
      [
        { item: 'old-similar', cosine: 0.9, importance: 0.1, statedAt: daysAgo(365) },
        { item: 'tie-a', cosine: 0.5, importance: 0.5, statedAt: now },
        { item: 'tie-b', cosine: 0.5, importance: 0.5, statedAt: now },
        { item: 'unrelated', cosine: -0.2, importance: 0.0, statedAt: daysAgo(400) },
      ],
      now,
      settings,
      3,
    );
    expect(ranked.map((r) => r.item)).toEqual(['tie-a', 'tie-b', 'old-similar']);
  });

  it('lets importance outrank similarity when weighted that way', () => {
    const ranked = rank(
      [
        { item: 'similar', cosine: 0.9, importance: 0.1, statedAt: now },
        { item: 'critical', cosine: 0.3, importance: 1, statedAt: now },
      ],
      now,
      { ...settings, weights: { similarity: 0.2, recency: 0, importance: 0.8 } },
      2,
    );
    expect(ranked[0]?.item).toBe('critical');
  });

  it('rejects unusable settings', () => {
    const bad = (s: ScoringSettings) => () => rank([], now, s, 1);
    expect(bad({ ...settings, weights: { similarity: 0, recency: 0, importance: 0 } })).toThrow(
      InvalidRecallSettingsError,
    );
    expect(bad({ ...settings, weights: { ...settings.weights, recency: -1 } })).toThrow(
      InvalidRecallSettingsError,
    );
    expect(bad({ ...settings, halfLifeDays: 0 })).toThrow(InvalidRecallSettingsError);
  });

  it('computes cosine similarity', () => {
    expect(cosine([1, 0], [1, 0])).toBe(1);
    expect(cosine([1, 0], [0, 1])).toBe(0);
    expect(cosine([1, 0], [-1, 0])).toBe(-1);
    expect(cosine([0, 0], [1, 1])).toBe(0);
    expect(() => cosine([1], [1, 2])).toThrow(RangeError);
  });
});
