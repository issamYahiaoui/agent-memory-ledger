import { useState } from 'react';
import type { MemorySnapshot } from '../../../src/memories/domain/memory.js';
import { Button } from './ui.js';

/** A status is a shape plus its word: filled when active, half when superseded. */
const STATUS_STATE = { active: 'ok', superseded: 'warn', forgotten: 'fail' } as const;

/** The `memories` projection, with forget as two steps: preview, then confirm. */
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
  return (
    <ul className="items" data-testid="memories">
      {memories.map((m) => (
        <li key={m.id} className="item item-line">
          <span className={`state ${STATUS_STATE[m.status]}`}>{m.status}</span>
          <span className={`grow ${m.status === 'active' ? '' : 'muted'}`}>
            {m.status === 'forgotten' ? <em>content erased</em> : m.content}
          </span>
          <span className="meta num">
            v{m.version} · {m.id.slice(0, 8)}
            {m.contradicts.length > 0 &&
              ` · contradicts ${m.contradicts.map((c) => c.slice(0, 8)).join(', ')}`}
          </span>
          {m.status !== 'forgotten' &&
            (confirming === m.id ? (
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
            ) : (
              <Button
                disabled={busy}
                aria-label={`Forget "${m.content}"`}
                onClick={() => {
                  setConfirming(m.id);
                }}
              >
                Forget
              </Button>
            ))}
        </li>
      ))}
    </ul>
  );
}
