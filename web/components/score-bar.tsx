import type { RecalledMemory } from '@agent-memory-ledger/client';

const factors = ['similarity', 'recency', 'importance'] as const;

const pct = (x: number) => `${(Math.max(0, x) * 100).toFixed(1)}%`;

/** One stacked bar: each segment is a factor's contribution to the score (out of 1). Factors
 *  differ by fill (solid, hatched, light) and by their label, never by colour. */
export function ScoreBar({ breakdown, score }: Pick<RecalledMemory, 'breakdown' | 'score'>) {
  return (
    <div className="score">
      <div className="score-bar" role="img" aria-label={`score ${score.toFixed(3)}`}>
        {factors.map((f) => (
          <div
            key={f}
            className={`factor ${f}`}
            style={{ width: pct(breakdown[f].contribution) }}
            title={`${f}: ${breakdown[f].contribution.toFixed(3)}`}
          />
        ))}
      </div>
      <dl className="score-legend meta">
        {factors.map((f) => {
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
