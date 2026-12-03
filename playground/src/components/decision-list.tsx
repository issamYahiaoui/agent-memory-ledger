import type { PolicyDecision } from '../../../src/policy/domain/decision.js';
import type { DecisionKind } from '../../../src/policy/domain/policy.js';
import { Badge } from './ui.js';

const TONE: Record<DecisionKind, string> = {
  add: 'bg-emerald-600/15 text-emerald-800 dark:text-emerald-300',
  update: 'bg-sky-600/15 text-sky-800 dark:text-sky-300',
  merge: 'bg-violet-600/15 text-violet-800 dark:text-violet-300',
  reject: 'bg-zinc-500/20 text-zinc-700 dark:text-zinc-300',
  contradiction: 'bg-red-600/15 text-red-800 dark:text-red-300',
};

const short = (id: string) => id.slice(0, 8);

/** The decision ledger as a timeline, newest first: what the policy saw, decided, and why. */
export function DecisionList({ decisions }: { decisions: readonly PolicyDecision[] }) {
  if (decisions.length === 0) {
    return <p className="text-sm text-muted-foreground">No decisions yet.</p>;
  }
  return (
    <ol className="space-y-3" data-testid="decisions">
      {[...decisions].reverse().map((d) => (
        <li key={d.decisionId} className="rounded-lg border border-border p-3 text-sm">
          <div className="flex flex-wrap items-baseline gap-2">
            <Badge tone={TONE[d.kind]}>{d.kind}</Badge>
            <span className="min-w-0 flex-1 break-words">{d.inputs.candidate.content}</span>
            <span className="text-xs text-muted-foreground tabular-nums">
              importance {d.inputs.candidate.importance.toFixed(1)}
            </span>
          </div>
          <p className="mt-1 break-words text-muted-foreground">
            {d.reason.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, (id) => short(id))}
          </p>
          {d.inputs.comparisons.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs text-muted-foreground">
                {d.inputs.comparisons.length} comparison
                {d.inputs.comparisons.length === 1 ? '' : 's'} the policy saw
              </summary>
              <ul className="mt-1 space-y-1 text-xs">
                {d.inputs.comparisons.map((c) => (
                  <li key={c.memoryId} className="flex gap-2">
                    <code className="text-muted-foreground">{short(c.memoryId)}</code>
                    <span className="min-w-0 flex-1 break-words">{c.content}</span>
                    <span className="tabular-nums">{c.similarity.toFixed(2)}</span>
                    <span className="text-muted-foreground">{c.relation}</span>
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
