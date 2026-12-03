import type { ReactNode } from 'react';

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
    <section
      aria-labelledby={id}
      className="space-y-3 rounded-xl border border-border bg-card p-4 sm:p-5"
    >
      <div className="space-y-1">
        <h2 id={id} className="text-base font-semibold">
          {title}
        </h2>
        {hint !== undefined && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

const BUTTON = {
  primary: 'bg-ledger text-black hover:opacity-90',
  secondary: 'border border-border bg-background hover:bg-muted',
  danger: 'border border-destructive text-destructive hover:bg-muted',
} as const;

export function Button({
  variant = 'secondary',
  className = '',
  ...props
}: React.ComponentProps<'button'> & {
  variant?: keyof typeof BUTTON;
}) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-9 items-center justify-center rounded-md px-3 text-sm font-medium disabled:opacity-50 ${BUTTON[variant]} ${className}`}
      {...props}
    />
  );
}

const FIELD = 'w-full rounded-md border border-border bg-background px-3 py-2 text-sm';
export const fieldClass = FIELD;

export function Badge({ tone, children }: { tone: string; children: ReactNode }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}
    >
      {children}
    </span>
  );
}
