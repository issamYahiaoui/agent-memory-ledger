import type { RecalledMemory } from '@agent-memory-ledger/client';

const factors = [
  { key: 'similarity', label: 'similarity', color: 'bg-similarity' },
  { key: 'recency', label: 'recency', color: 'bg-recency' },
  { key: 'importance', label: 'importance', color: 'bg-importance' },
] as const;

const pct = (x: number) => `${(Math.max(0, x) * 100).toFixed(1)}%`;

/** One stacked bar: each segment is a factor's contribution to the score (out of 1). */
export function ScoreBar({ breakdown, score }: Pick<RecalledMemory, 'breakdown' | 'score'>) {
  return (
    <div className="space-y-2">
      <div
        className="flex h-3 w-full overflow-hidden rounded-full bg-muted"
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
      <dl className="grid grid-cols-3 gap-2 text-xs text-muted-foreground">
        {factors.map((f) => {
          const x = breakdown[f.key];
          return (
            <div key={f.key} className="flex items-center gap-1.5">
              <span className={`size-2 rounded-full ${f.color}`} aria-hidden />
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
