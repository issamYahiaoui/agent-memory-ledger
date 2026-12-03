import type { ReactNode } from 'react';

export const REPO = 'https://github.com/issamYahiaoui/agent-memory-ledger';
const ALL_PROJECTS = 'https://agent-stack.mr-issam-yahiaoui.workers.dev';

/** The site header: the name in plain type, the source, every project, and the theme switch. */
export function TopBar() {
  return (
    <header className="top">
      <div className="wrap">
        <a className="brand" href="/">
          Ledger
        </a>
        <nav aria-label="Site">
          <a href={REPO} data-keep>
            GitHub
          </a>
          <a href={ALL_PROJECTS} data-keep>
            All projects
          </a>
        </nav>
        <button
          type="button"
          className="theme"
          data-theme-toggle
          aria-label="Switch between dark and light theme"
        >
          Theme
        </button>
      </div>
    </header>
  );
}

export function Section({
  id,
  title,
  hint,
  children,
}: {
  id: string;
  title: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="card stack">
      <div className="section-head">
        <h2 id={id}>{title}</h2>
        {hint !== undefined && <p className="meta">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

const BUTTON = { primary: 'btn', secondary: 'btn outline' } as const;

export function Button({
  variant = 'secondary',
  className = '',
  ...props
}: React.ComponentProps<'button'> & {
  variant?: keyof typeof BUTTON;
}) {
  return <button type="button" className={`${BUTTON[variant]} ${className}`} {...props} />;
}
