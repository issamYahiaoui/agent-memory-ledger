import type { ReactNode } from 'react';
import { ThemeButton } from './blocks.js';

export const REPO = 'https://github.com/issamYahiaoui/agent-memory-ledger';
const ALL_PROJECTS = 'https://agent-stack.mr-issam-yahiaoui.workers.dev';

/** The site header: the name in plain type, every project, the source, and the theme switch. */
export function TopBar() {
  return (
    <header className="top">
      <div className="wrap">
        <a className="brand" href="/">
          Ledger
        </a>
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
  );
}

/** A step of the playground: its heading, a line on what it does, then its content. */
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
    <section aria-labelledby={id} className="card step">
      <div className="step-head">
        <h2 id={id}>{title}</h2>
        {hint !== undefined && <p className="meta">{hint}</p>}
      </div>
      <div className="stack">{children}</div>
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
