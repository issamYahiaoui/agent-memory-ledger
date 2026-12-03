import type { RecalledMemory } from '@agent-memory-ledger/client';

const factors = [
  { key: 'similarity', label: 'similarity', color: 'factor-similarity' },
  { key: 'recency', label: 'recency', color: 'factor-recency' },
  { key: 'importance', label: 'importance', color: 'factor-importance' },
] as const;

const pct = (x: number) => `${(Math.max(0, x) * 100).toFixed(1)}%`;

/** One stacked bar: each segment is a factor's contribution to the score (out of 1). */
export function ScoreBar({ breakdown, score }: Pick<RecalledMemory, 'breakdown' | 'score'>) {
  return (
    <div className="space-y-2">
      <div
        className="flex h-3 w-full overflow-hidden rounded-full border border-input bg-muted"
        role="img"
        aria-label={`score ${score.toFixed(3)}`}
      >
        {factors.map((f) => (
          <div
            key={f.key}
            className={f.color}
            style={{ width: pct(breakdown[f.key].contribution) }}
            title={`${f.label}: ${breakdown[f.key].contribution.toFixed(3)}`}
          />
        ))}
      </div>
      <dl className="grid gap-2 sm:grid-cols-3 text-xs text-muted-foreground">
        {factors.map((f) => {
          const x = breakdown[f.key];
          return (
            <div key={f.key} className="flex items-center gap-1.5">
              <span
                className={`h-2.5 w-3.5 shrink-0 rounded-sm border border-input ${f.color}`}
                aria-hidden
              />
              <dt>{f.label}</dt>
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
