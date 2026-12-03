import type { RecallResult } from '../../../src/retrieval/application/recall.js';
import type { RecallWeights } from '../../../src/retrieval/domain/scoring.js';
import { ScoreBar } from './score-bar.js';

const FACTORS = ['similarity', 'recency', 'importance'] as const;

export function WeightSliders({
  weights,
  onChange,
}: {
  weights: RecallWeights;
  onChange: (weights: RecallWeights) => void;
}) {
  return (
    <fieldset className="grid gap-3 sm:grid-cols-3">
      <legend className="mb-2 text-sm font-medium">Weights</legend>
      {FACTORS.map((f) => (
        <label key={f} className="space-y-1 text-xs">
          <span className="flex justify-between">
            <span>{f}</span>
            <span className="tabular-nums">{weights[f].toFixed(2)}</span>
          </span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={weights[f]}
            onChange={(e) => {
              onChange({ ...weights, [f]: Number(e.target.value) });
            }}
            className="w-full accent-[var(--ledger)]"
          />
        </label>
      ))}
    </fieldset>
  );
}

export function RecallResults({ query, result }: { query: string; result: RecallResult }) {
  return (
    <div aria-live="polite" className="space-y-3" data-testid="recall-results">
      <p className="text-xs text-muted-foreground">
        {result.results.length} result{result.results.length === 1 ? '' : 's'} for “{query}” ·
        embedder <code>{result.embedder}</code>
      </p>
      <ol className="space-y-3">
        {result.results.map((r, i) => (
          <li key={r.item.id} className="space-y-2 rounded-lg border border-border p-3">
            <div className="flex items-baseline gap-3 text-sm">
              <span className="text-xs text-muted-foreground tabular-nums">#{i + 1}</span>
              <span className="min-w-0 flex-1 break-words">{r.item.content}</span>
              <span className="font-mono tabular-nums">{r.score.toFixed(3)}</span>
            </div>
            <ScoreBar breakdown={r.breakdown} score={r.score} />
          </li>
        ))}
      </ol>
    </div>
  );
}
