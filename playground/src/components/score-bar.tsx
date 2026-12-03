import type { ScoreBreakdown } from '../../../src/retrieval/domain/scoring.js';

/** Factors differ by fill pattern, never by colour, and each is labelled by name. */
const FACTORS = ['similarity', 'recency', 'importance'] as const;

const pct = (x: number) => `${(Math.max(0, x) * 100).toFixed(1)}%`;

/** One stacked bar: each segment is a factor's contribution to the score (out of 1). */
export function ScoreBar({ breakdown, score }: { breakdown: ScoreBreakdown; score: number }) {
  return (
    <div className="stack score">
      <div
        className="score-bar"
        role="img"
        aria-label={`score ${score.toFixed(3)}: ${FACTORS.map((f) => `${f} ${breakdown[f].contribution.toFixed(3)}`).join(', ')}`}
      >
        {FACTORS.map((f) => (
          <div
            key={f}
            className={`factor ${f}`}
            style={{ width: pct(breakdown[f].contribution) }}
          />
        ))}
      </div>
      <dl className="score-legend meta">
        {FACTORS.map((f) => {
          const x = breakdown[f];
          return (
            <div key={f}>
              <span className={`factor swatch ${f}`} aria-hidden />
              <dt>{f}</dt>
              <dd>
                {x.value.toFixed(2)} × {x.weight.toFixed(2)} = {x.contribution.toFixed(3)}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
