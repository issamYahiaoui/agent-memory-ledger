import type { Decision } from '@agent-memory-ledger/client';
import { connection } from 'next/server';
import { CodeBlock, DataTable, JsonBlock, type Column } from '@/components/blocks';
import { DecisionBadge } from '@/components/decision-badge';
import { PageHead, SubjectView } from '@/components/page';
import { ledger, param } from '@/lib/ledger';

export const metadata = { title: 'Decision ledger · Ledger' };

const COLUMNS: readonly Column[] = [
  { key: 'relation', label: 'Relation' },
  { key: 'similarity', label: 'Similarity', num: true },
  { key: 'content', label: 'Content' },
];

/**
 * An update or a merge rewrites what the target memory said: shown as the line removed and the
 * line added, with the merger that wrote a merged statement.
 */
function contentChange(d: Decision): { title: string; diff: string } | null {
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

function DecisionItem({ d }: { d: Decision }) {
  const change = contentChange(d);
  const count = d.inputs.comparisons.length;
  const changed = d.affectedMemoryIds.length;
  return (
    <li className="card item">
      <div className="item-line">
        <DecisionBadge kind={d.kind} />
        <span className="grow">“{d.inputs.candidate.content}”</span>
        <time className="meta num">
          {new Date(d.occurredAt).toISOString().replace('T', ' ').slice(0, 19)}
        </time>
      </div>
      <p>{d.reason}</p>
      <p className="meta">
        importance {d.inputs.candidate.importance.toFixed(2)}
        {d.inputs.source.turnIndex !== null && ` · turn ${d.inputs.source.turnIndex}`}
        {changed > 0 && ` · changed ${changed} ${changed === 1 ? 'memory' : 'memories'}`}
      </p>
      {change !== null && <CodeBlock title={change.title} lang="diff" source={change.diff} />}
      {count > 0 && (
        <details className="fold">
          <summary className="meta">
            Compared with {count} memor{count === 1 ? 'y' : 'ies'}
          </summary>
          <DataTable
            title="comparisons"
            columns={COLUMNS}
            rows={d.inputs.comparisons.map((c) => ({
              id: c.memoryId,
              cells: {
                relation: { value: c.relation, node: <code>{c.relation}</code> },
                similarity: { value: c.similarity.toFixed(2) },
                content: { value: c.content },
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
}

/** Every write-policy decision about one subject as a timeline, newest first, with its inputs. */
export default async function DecisionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Every view reads live data from the API at request time.
  await connection();
  const client = ledger();
  const subjects = await client.subjects();
  const selected = param((await searchParams).subject) ?? subjects[0]?.subjectId;
  const decisions = selected === undefined ? [] : (await client.decisions(selected)).reverse();

  return (
    <SubjectView subjects={subjects} selected={selected} basePath="/decisions">
      <PageHead
        title="Decision ledger"
        intro="Every write-policy decision, newest first: what the policy saw, what it decided and why. Rejections are recorded too."
      />
      {decisions.length === 0 ? (
        <p className="meta">No decisions recorded for this subject.</p>
      ) : (
        <ol className="items">
          {decisions.map((d) => (
            <DecisionItem key={d.decisionId} d={d} />
          ))}
        </ol>
      )}
    </SubjectView>
  );
}
