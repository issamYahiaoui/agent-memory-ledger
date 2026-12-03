import type { RecallResult } from '../../../src/retrieval/application/recall.js';
import type { RecallWeights } from '../../../src/retrieval/domain/scoring.js';
import { JsonBlock } from './blocks.js';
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
    <fieldset className="weights">
      <legend className="label">Weights</legend>
      {FACTORS.map((f) => (
        <label key={f} className="weight">
          <span className="item-line">
            <span className="grow">{f}</span>
            <span className="num">{weights[f].toFixed(2)}</span>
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
          />
        </label>
      ))}
    </fieldset>
  );
}

export function RecallResults({ query, result }: { query: string; result: RecallResult }) {
  return (
    <div aria-live="polite" className="stack" data-testid="recall-results">
      <p className="meta">
        {result.results.length} result{result.results.length === 1 ? '' : 's'} for “{query}” ·
        embedder <code>{result.embedder}</code>
      </p>
      <ol className="items">
        {result.results.map((r, i) => (
          <li key={r.item.id} className="item">
            <div className="item-line">
              <span className="meta num">#{i + 1}</span>
              <span className="grow">{r.item.content}</span>
              <code className="num">{r.score.toFixed(3)}</code>
            </div>
            <ScoreBar breakdown={r.breakdown} score={r.score} />
          </li>
        ))}
      </ol>
      <details className="fold">
        <summary className="meta">The response as JSON</summary>
        <JsonBlock title="recall" value={result} />
      </details>
    </div>
  );
}
