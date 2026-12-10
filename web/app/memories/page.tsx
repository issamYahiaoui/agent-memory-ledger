import { connection } from 'next/server';
import { DataTable, type Column } from '@/components/blocks';
import { PageHead, SubjectView } from '@/components/page';
import { ledger, param } from '@/lib/ledger';

export const metadata = { title: 'Memories · Ledger' };

const STATE = { active: 'ok', superseded: 'warn', forgotten: 'fail' } as const;

const COLUMNS: readonly Column[] = [
  { key: 'content', label: 'Content' },
  { key: 'status', label: 'Status' },
  { key: 'importance', label: 'Importance', num: true },
  { key: 'event', label: 'Last event' },
  { key: 'stated', label: 'Stated' },
  { key: 'updated', label: 'Updated' },
];

/** Sorts by the minute; shows the day, with the minute on hover, so the content keeps its room. */
const when = (iso: string) => {
  const minute = new Date(iso).toISOString().slice(0, 16).replace('T', ' ');
  return {
    value: minute,
    node: (
      <time dateTime={iso} title={`${minute} UTC`}>
        {minute.slice(0, 10)}
      </time>
    ),
  };
};

/** Memories per subject, every status, with the ledger events behind each one. */
export default async function MemoriesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Every view reads live data from the API at request time.
  await connection();
  const client = ledger();
  const subjects = await client.subjects();
  const selected = param((await searchParams).subject) ?? subjects[0]?.subjectId;
  const memories =
    selected === undefined ? [] : await client.listMemories(selected, { includeInactive: true });
  const events = await Promise.all(memories.map((m) => client.memoryEvents(m.id)));
  const active = memories.filter((m) => m.status === 'active').length;

  const rows = memories.map((m, i) => {
    const last = events[i]?.at(-1);
    const reason = (last?.data['provenance'] as { reason?: string } | undefined)?.reason;
    const content = m.content === '' ? 'forgotten' : m.content;
    const event = `${last?.type ?? ''}${reason === undefined ? '' : `: ${reason}`}`;
    return {
      id: m.id,
      cells: {
        content: {
          value: content,
          node: (
            <span className={m.status === 'active' ? undefined : 'muted'}>
              {m.content === '' ? <em>{content}</em> : content}
              {m.contradicts.length > 0 && (
                <span className="meta"> · contradicts {m.contradicts.length}</span>
              )}
            </span>
          ),
        },
        status: {
          value: m.status,
          node: <span className={`state ${STATE[m.status]}`}>{m.status}</span>,
        },
        importance: { value: m.importance.toFixed(2) },
        event: {
          value: event,
          node: (
            <span className="meta">
              <code>{last?.type}</code>
              {reason !== undefined && `: ${reason}`}
            </span>
          ),
        },
        // When the fact was said; recall's recency counts from here, not from the last write.
        stated: when(m.statedAt),
        updated: when(m.updatedAt),
      },
    };
  });

  return (
    <SubjectView subjects={subjects} selected={selected} basePath="/memories">
      <PageHead
        title={`Memories ${selected === undefined ? '' : `about ${selected}`}`}
        intro={`${active} active of ${memories.length}, every status included. The last event says why each one looks the way it does; recency counts from when a fact was stated.`}
      />
      <DataTable title="memories" columns={COLUMNS} rows={rows} filter="Filter memories" />
    </SubjectView>
  );
}
