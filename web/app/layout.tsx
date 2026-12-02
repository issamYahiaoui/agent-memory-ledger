import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'Ledger inspector',
  description: 'Memories, the decision ledger and recall scores of a Ledger tenant.',
};

const links = [
  { href: '/memories', label: 'Memories' },
  { href: '/decisions', label: 'Decision ledger' },
  { href: '/recall', label: 'Recall playground' },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased">
        <header className="border-b">
          <nav className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-3 text-sm">
            <span className="font-semibold">
              <span aria-hidden>📒</span> Ledger
            </span>
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="text-muted-foreground hover:text-foreground"
              >
                {l.label}
              </Link>
            ))}
          </nav>
        </header>
        <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
        <footer className="mx-auto max-w-6xl px-6 pb-8 text-xs text-muted-foreground">
          <a href="/walkthrough.mp4" className="hover:text-foreground">
            Walkthrough video
          </a>
        </footer>
      </body>
    </html>
  );
}
