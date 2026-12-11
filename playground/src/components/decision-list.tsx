import type { PolicyDecision } from '../../../src/policy/domain/decision.js';
import type { DecisionKind } from '../../../src/policy/domain/policy.js';
import { CodeBlock, DataTable, JsonBlock, type Column } from './blocks.js';

/** A decision is told apart by its word and a shape, never by colour. */
const STATE: Record<DecisionKind, string> = {
  add: 'ok',
  update: 'ok',
  merge: 'warn',
  reject: '',
  contradiction: 'fail',
};

const COLUMNS: readonly Column[] = [
  { key: 'id', label: 'Memory' },
  { key: 'content', label: 'Content' },
  { key: 'similarity', label: 'Similarity', num: true },
  { key: 'relation', label: 'Relation' },
];

const short = (id: string) => id.slice(0, 8);

/**
 * An update or a merge rewrites what the target memory said: shown as the line removed and the
 * line added, with the merger that wrote a merged statement.
 */
function contentChange(d: PolicyDecision): { title: string; diff: string } | null {
  const before = d.inputs.comparisons.find((c) => c.memoryId === d.targetMemoryId)?.content;
  if (before === undefined) return null;
  if (d.kind === 'update') {
    return { title: 'memory content', diff: `- ${before}\n+ ${d.inputs.candidate.content}` };
  }
  if (d.kind === 'merge' && d.merge !== null) {
    return { title: `merged by ${d.merge.merger}`, diff: `- ${before}\n+ ${d.merge.content}` };
  }
  return null;
}

/** The decision ledger as a timeline, newest first: what the policy saw, decided, and why. */
export function DecisionList({ decisions }: { decisions: readonly PolicyDecision[] }) {
  if (decisions.length === 0) {
    return <p className="meta">No decisions yet.</p>;
  }
  return (
    <ol className="items" data-testid="decisions">
      {[...decisions].reverse().map((d) => {
        const change = contentChange(d);
        const count = d.inputs.comparisons.length;
        return (
          <li key={d.decisionId} className="item">
            <div className="item-line">
              <span className={`state ${STATE[d.kind]}`}>{d.kind}</span>
              <span className="grow">{d.inputs.candidate.content}</span>
              <span className="meta num">
                importance {d.inputs.candidate.importance.toFixed(1)}
              </span>
            </div>
            <p className="muted">
              {d.reason.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, (id) => short(id))}
            </p>
            {change !== null && <CodeBlock title={change.title} lang="diff" source={change.diff} />}
            {count > 0 && (
              <details className="fold">
                <summary className="meta">
                  {count} comparison{count === 1 ? '' : 's'} the policy saw
                </summary>
                <DataTable
                  title="comparisons"
                  columns={COLUMNS}
                  rows={d.inputs.comparisons.map((c) => ({
                    id: c.memoryId,
                    cells: {
                      id: { value: short(c.memoryId), node: <code>{short(c.memoryId)}</code> },
                      content: { value: c.content },
                      similarity: { value: c.similarity.toFixed(2) },
                      relation: { value: c.relation },
                    },
                  }))}
                />
              </details>
            )}
            <details className="fold">
              <summary className="meta">The recorded event</summary>
              <JsonBlock title="event" value={d} />
            </details>
          </li>
        );
      })}
    </ol>
  );
}
