import { useState } from 'react';
import type { MemorySnapshot } from '../../../src/memories/domain/memory.js';
import { DataTable, type Column } from './blocks.js';
import { Button } from './ui.js';

/** A status is a shape plus its word: filled when active, half when superseded. */
const STATUS_STATE = { active: 'ok', superseded: 'warn', forgotten: 'fail' } as const;

const COLUMNS: readonly Column[] = [
  { key: 'status', label: 'Status' },
  { key: 'content', label: 'Content' },
  { key: 'version', label: 'Version', num: true },
  { key: 'forget', label: 'Forget', sortable: false },
];

/** The `memories` projection as a table, with forget as two steps: preview, then confirm. */
export function MemoryList({
  memories,
  busy,
  onForget,
}: {
  memories: readonly MemorySnapshot[];
  busy: boolean;
  onForget: (id: string) => void;
}) {
  const [confirming, setConfirming] = useState<string | null>(null);
  if (memories.length === 0) {
    return <p className="meta">No memories yet.</p>;
  }

  const forget = (m: MemorySnapshot) => {
    if (m.status === 'forgotten') return null;
    if (confirming !== m.id) {
      return (
        <Button
          disabled={busy}
          aria-label={`Forget "${m.content}"`}
          onClick={() => {
            setConfirming(m.id);
          }}
        >
          Forget
        </Button>
      );
    }
    return (
      <span className="actions">
        <Button
          variant="primary"
          disabled={busy}
          onClick={() => {
            setConfirming(null);
            onForget(m.id);
          }}
        >
          Confirm forget
        </Button>
        <Button
          onClick={() => {
            setConfirming(null);
          }}
        >
          Cancel
        </Button>
      </span>
    );
  };

  const rows = memories.map((m) => {
    const contradicts = m.contradicts.map((c) => c.slice(0, 8)).join(', ');
    const content = m.status === 'forgotten' ? 'content erased' : m.content;
    return {
      id: m.id,
      cells: {
        status: {
          value: m.status,
          node: <span className={`state ${STATUS_STATE[m.status]}`}>{m.status}</span>,
        },
        content: {
          value: content,
          node: (
            <span className="cell-lines">
              <span className={m.status === 'active' ? undefined : 'muted'}>
                {m.status === 'forgotten' ? <em>{content}</em> : content}
              </span>
              <span className="meta">
                <code>{m.id.slice(0, 8)}</code>
                {contradicts !== '' && ` · contradicts ${contradicts}`}
              </span>
            </span>
          ),
        },
        version: { value: String(m.version) },
        forget: { value: '', node: forget(m) },
      },
    };
  });

  return (
    <div className="memories">
      <DataTable title="memories" columns={COLUMNS} rows={rows} testId="memories" />
    </div>
  );
}
