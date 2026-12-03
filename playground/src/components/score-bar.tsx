import type { ScoreBreakdown } from '../../../src/retrieval/domain/scoring.js';

const FACTORS = [
  { key: 'similarity', color: 'bg-similarity' },
  { key: 'recency', color: 'bg-recency' },
  { key: 'importance', color: 'bg-importance' },
] as const;

const pct = (x: number) => `${(Math.max(0, x) * 100).toFixed(1)}%`;

/** One stacked bar: each segment is a factor's contribution to the score (out of 1). */
export function ScoreBar({ breakdown, score }: { breakdown: ScoreBreakdown; score: number }) {
  return (
    <div className="space-y-2">
      <div
        className="flex h-3 w-full overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={`score ${score.toFixed(3)}: ${FACTORS.map((f) => `${f.key} ${breakdown[f.key].contribution.toFixed(3)}`).join(', ')}`}
      >
        {FACTORS.map((f) => (
          <div
            key={f.key}
            className={f.color}
            style={{ width: pct(breakdown[f.key].contribution) }}
          />
        ))}
      </div>
      <dl className="grid gap-1 text-xs text-muted-foreground">
        {FACTORS.map((f) => {
          const x = breakdown[f.key];
          return (
            <div key={f.key} className="flex items-center gap-1.5">
              <span className={`size-2 shrink-0 rounded-full ${f.color}`} aria-hidden />
              <dt>{f.key}</dt>
              <dd className="tabular-nums">
                {x.value.toFixed(2)} × {x.weight.toFixed(2)} = {x.contribution.toFixed(3)}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
