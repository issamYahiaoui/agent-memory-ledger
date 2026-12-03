'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const links = [
  { href: '/memories', label: 'Memories' },
  { href: '/decisions', label: 'Decision ledger' },
  { href: '/recall', label: 'Recall playground' },
];

/** The inspector's three views as chips; the current one is filled. */
export function SectionNav() {
  const path = usePathname();
  return (
    <nav aria-label="Inspector" className="chips views">
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={path.startsWith(l.href) ? 'page' : undefined}
          className="chip"
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
