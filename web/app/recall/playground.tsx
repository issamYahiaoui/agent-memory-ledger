'use client';

import { useActionState, useState } from 'react';
import { JsonBlock } from '@/components/blocks';
import { ScoreBar } from '@/components/score-bar';
import { recall, type RecallState } from './actions';

const DEFAULT_WEIGHTS = { similarity: 0.6, recency: 0.2, importance: 0.2 };
type Factor = keyof typeof DEFAULT_WEIGHTS;

export function RecallPlayground({ subjects }: { subjects: string[] }) {
  const [state, action, pending] = useActionState<RecallState, FormData>(recall, {
    status: 'idle',
  });
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS);

  return (
    <div className="page">
      <form action={action} className="card recall-form">
        <div className="field">
          <label htmlFor="subjectId">Subject</label>
          <select id="subjectId" name="subjectId" className="select" defaultValue={subjects[0]}>
            {subjects.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="query">Query</label>
          <input
            id="query"
            name="query"
            className="input"
            placeholder="What does ada drink?"
            required
          />
        </div>
        <button type="submit" className="btn" disabled={pending}>
          {pending ? 'Recalling…' : 'Recall'}
        </button>
        <input type="hidden" name="limit" value="10" />
        <fieldset className="weights">
          <legend className="label">Weights</legend>
          {(Object.keys(weights) as Factor[]).map((f) => (
            <div key={f} className="weight">
              <label htmlFor={f} className="item-line">
                <span className="grow">{f}</span>
                <span className="num">{weights[f].toFixed(2)}</span>
              </label>
              <input
                id={f}
                name={f}
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={weights[f]}
                onChange={(e) => {
                  setWeights({ ...weights, [f]: Number(e.target.value) });
                }}
              />
            </div>
          ))}
        </fieldset>
      </form>

      {state.status === 'error' && (
        <p role="alert" className="out error">
          {state.message}
        </p>
      )}
      {state.status === 'done' && (
        <section aria-live="polite" className="page">
          <p className="meta">
            {state.result.results.length} results for “{state.query}” · embedder{' '}
            <code>{state.result.embedder}</code>
          </p>
          <ol className="items">
            {state.result.results.map((r, i) => (
              <li key={r.memory.id} className="card item">
                <div className="item-line">
                  <span className="meta num">#{i + 1}</span>
                  <span className="grow">{r.memory.content}</span>
                  <code className="num">{r.score.toFixed(3)}</code>
                </div>
                <ScoreBar breakdown={r.breakdown} score={r.score} />
              </li>
            ))}
          </ol>
          <details className="fold">
            <summary className="meta">The response as JSON</summary>
            <JsonBlock title="recall" value={state.result} />
          </details>
        </section>
      )}
    </div>
  );
}
