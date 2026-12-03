import { useState } from 'react';
import type { MemorySnapshot } from '../../../src/memories/domain/memory.js';
import { Badge, Button } from './ui.js';

const STATUS_TONE = {
  active: 'bg-emerald-600/15 text-emerald-800 dark:text-emerald-300',
  superseded: 'bg-zinc-500/20 text-zinc-700 dark:text-zinc-300',
  forgotten: 'bg-red-600/15 text-red-800 dark:text-red-300',
} as const;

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
    return <p className="text-sm text-muted-foreground">No memories yet.</p>;
  }
  return (
    <ul className="space-y-2" data-testid="memories">
      {memories.map((m) => (
        <li
          key={m.id}
          className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-3 text-sm"
        >
          <Badge tone={STATUS_TONE[m.status]}>{m.status}</Badge>
          <span
            className={`min-w-0 flex-1 break-words ${m.status === 'active' ? '' : 'text-muted-foreground'}`}
          >
            {m.status === 'forgotten' ? <em>content erased</em> : m.content}
          </span>
          <span className="text-xs text-muted-foreground tabular-nums">
            v{m.version} · {m.id.slice(0, 8)}
            {m.contradicts.length > 0 &&
              ` · contradicts ${m.contradicts.map((c) => c.slice(0, 8)).join(', ')}`}
          </span>
          {m.status !== 'forgotten' &&
            (confirming === m.id ? (
              <span className="flex gap-2">
                <Button
                  variant="danger"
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
