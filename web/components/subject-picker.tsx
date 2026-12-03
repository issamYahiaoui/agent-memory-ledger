import Link from 'next/link';
import type { Subject } from '@agent-memory-ledger/client';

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
    return <p className="meta">No memories yet for this tenant.</p>;
  }
  return (
    <ul className="subjects">
      {subjects.map((s) => (
        <li key={s.subjectId}>
          <Link
            href={`${basePath}?subject=${encodeURIComponent(s.subjectId)}`}
            aria-current={s.subjectId === selected ? 'page' : undefined}
          >
            <span>{s.subjectId}</span>
            <span className="meta num">
              {s.activeMemories}/{s.totalMemories}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
