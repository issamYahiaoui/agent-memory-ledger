import type { PolicyDecision } from '../../../src/policy/domain/decision.js';
import type { DecisionKind } from '../../../src/policy/domain/policy.js';

/** A decision is told apart by its word and a shape, never by colour. */
const STATE: Record<DecisionKind, string> = {
  add: 'ok',
  update: 'ok',
  merge: 'warn',
  reject: '',
  contradiction: 'fail',
};

const short = (id: string) => id.slice(0, 8);

/** The decision ledger as a timeline, newest first: what the policy saw, decided, and why. */
export function DecisionList({ decisions }: { decisions: readonly PolicyDecision[] }) {
  if (decisions.length === 0) {
    return <p className="meta">No decisions yet.</p>;
  }
  return (
    <ol className="items" data-testid="decisions">
      {[...decisions].reverse().map((d) => (
        <li key={d.decisionId} className="item">
          <div className="item-line">
            <span className={`state ${STATE[d.kind]}`}>{d.kind}</span>
            <span className="grow">{d.inputs.candidate.content}</span>
            <span className="meta num">importance {d.inputs.candidate.importance.toFixed(1)}</span>
          </div>
          <p className="muted">
            {d.reason.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, (id) => short(id))}
          </p>
          {d.inputs.comparisons.length > 0 && (
            <details>
              <summary className="meta">
                {d.inputs.comparisons.length} comparison
                {d.inputs.comparisons.length === 1 ? '' : 's'} the policy saw
              </summary>
              <ul className="comparisons">
                {d.inputs.comparisons.map((c) => (
                  <li key={c.memoryId} className="item-line">
                    <code className="meta">{short(c.memoryId)}</code>
                    <span className="grow">{c.content}</span>
                    <span className="num">{c.similarity.toFixed(2)}</span>
                    <span className="meta">{c.relation}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </li>
      ))}
    </ol>
  );
}
