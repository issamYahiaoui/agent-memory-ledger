import type { Subject } from '@agent-memory-ledger/client';
import type { ReactNode } from 'react';
import { SubjectPicker } from './subject-picker';

/** A page's heading, its intro 12px below, and the content 24px below that. */
export function PageHead({ title, intro }: { title: ReactNode; intro: ReactNode }) {
  return (
    <div className="page-head">
      <h1>{title}</h1>
      <p className="muted">{intro}</p>
    </div>
  );
}

/** The subject list beside a view of one subject; both columns start on the same line. */
export function SubjectView({
  subjects,
  selected,
  basePath,
  children,
}: {
  subjects: Subject[];
  selected: string | undefined;
  basePath: string;
  children: ReactNode;
}) {
  return (
    <div className="subject-view">
      <aside className="page-head">
        <h2 className="label">Subjects</h2>
        <SubjectPicker subjects={subjects} selected={selected} basePath={basePath} />
      </aside>
      <section className="page">{children}</section>
    </div>
  );
}
