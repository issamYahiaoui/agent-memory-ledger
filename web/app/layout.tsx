import type { Metadata } from 'next';
import Link from 'next/link';
import { SectionNav } from '@/components/section-nav';
import { ThemeButton } from '@/components/blocks';
import './globals.css';

export const metadata: Metadata = {
  title: 'Ledger inspector',
  description: 'Memories, the decision ledger and recall scores of a Ledger tenant.',
};

const REPO = 'https://github.com/issamYahiaoui/agent-memory-ledger';
const ALL_PROJECTS = 'https://agent-stack.mr-issam-yahiaoui.workers.dev';

// Runs before the first paint so a visitor who chose light never sees a dark flash.
const THEME_SCRIPT = `try{if(localStorage.getItem('theme')==='light')document.documentElement.dataset.theme='light'}catch{}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {/* Runs before the body exists: it only defines window.ink for the React blocks. */}
        <script src="/ink.js" />
      </head>
      <body className="min-h-screen">
        <a className="skip" href="#main">
          Skip to content
        </a>
        <header className="top">
          <div className="wrap">
            <Link className="brand" href="/memories">
              Ledger
            </Link>
            <nav aria-label="Site">
              <a href={ALL_PROJECTS} data-keep>
                All projects
              </a>
              <a href={REPO} data-keep>
                GitHub
              </a>
            </nav>
            <ThemeButton />
          </div>
        </header>
        <div className="wrap">
          <SectionNav />
        </div>
        <main id="main" className="wrap">
          {children}
        </main>
        <footer className="foot">
          <div className="wrap">
            <span>Ledger inspector</span>
            <a href="/walkthrough.mp4">Walkthrough video</a>
          </div>
        </footer>
      </body>
    </html>
  );
}
