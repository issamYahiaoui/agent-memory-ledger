import Link from 'next/link';
import type { Subject } from '@agent-memory-ledger/client';
import { cn } from '@/lib/utils';

/** The tenant's subjects as links that set `?subject=` on the current page. */
export function SubjectPicker({
  subjects,
  selected,
  basePath,
}: {
  subjects: Subject[];
  selected: string | undefined;
  basePath: string;
}) {
  if (subjects.length === 0) {
    return <p className="text-sm text-muted-foreground">No memories yet for this tenant.</p>;
  }
  return (
    <ul className="space-y-1 text-sm">
      {subjects.map((s) => (
        <li key={s.subjectId}>
          <Link
            href={`${basePath}?subject=${encodeURIComponent(s.subjectId)}`}
            aria-current={s.subjectId === selected ? 'page' : undefined}
            className={cn(
              'flex justify-between rounded-md px-3 py-2 hover:bg-accent',
              s.subjectId === selected && 'bg-accent font-medium',
            )}
          >
            <span>{s.subjectId}</span>
            <span className="text-muted-foreground tabular-nums">
              {s.activeMemories}/{s.totalMemories}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
