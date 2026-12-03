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
    <nav aria-label="Inspector" className="chips py-4">
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          aria-current={path.startsWith(l.href) ? 'page' : undefined}
          className="chip inline-flex items-center aria-[current=page]:border-foreground aria-[current=page]:bg-foreground aria-[current=page]:text-background"
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
