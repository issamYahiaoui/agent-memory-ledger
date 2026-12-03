'use client';

import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';

/*
 * The shared blocks of ink.css (code, diff, JSON tree, data table) rendered by React. ink.js is
 * loaded in <head> before the body exists, so it never rewrites React's markup; React calls its
 * `tokens` and `compare` and renders the same classes itself. Without ink.js everything still
 * reads: code is plain, tables keep their order.
 */

type Token = [kind: string, text: string];
interface Ink {
  tokens(source: string, lang: string): Token[];
  compare(a: string, b: string, down?: boolean): number;
}
declare global {
  interface Window {
    ink?: Ink;
  }
}

/** ink.js once mounted on the client; null during server rendering. */
function useInk(): Ink | null {
  const [ink, setInk] = useState<Ink | null>(null);
  useEffect(() => {
    setInk(window.ink ?? null);
  }, []);
  return ink;
}

/** The light theme switch: an icon (a sun in dark, a moon in light) and no text. */
export function ThemeButton() {
  const [light, setLight] = useState(false);
  useEffect(() => {
    setLight(document.documentElement.dataset['theme'] === 'light');
  }, []);
  const toggle = () => {
    const next = light ? 'dark' : 'light';
    document.documentElement.dataset['theme'] = next;
    try {
      localStorage.setItem('theme', next);
    } catch {
      // Storage is blocked: the choice lasts until the page closes.
    }
    setLight(!light);
  };
  return (
    <button
      type="button"
      className="theme"
      aria-label="Light theme"
      title="Light theme"
      aria-pressed={light}
      onClick={toggle}
    />
  );
}

export function CopyButton({ text }: { text: string }) {
  const [label, setLabel] = useState('Copy');
  useEffect(() => {
    if (label === 'Copy') return;
    const timer = setTimeout(() => {
      setLabel('Copy');
    }, 1600);
    return () => {
      clearTimeout(timer);
    };
  }, [label]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setLabel('Copied');
    } catch {
      setLabel('Blocked');
    }
  };
  return (
    <button type="button" className="copy" aria-live="polite" onClick={() => void copy()}>
      {label}
    </button>
  );
}

/** A titled frame. `copy` adds a copy button; `tools` sit in the title bar before it. */
export function Block({
  title,
  copy,
  tools,
  children,
}: {
  title: ReactNode;
  copy?: string;
  tools?: ReactNode;
  children: ReactNode;
}) {
  return (
    <figure className="block">
      <figcaption>
        <span>{title}</span>
        {tools}
        {copy !== undefined && <CopyButton text={copy} />}
      </figcaption>
      {children}
    </figure>
  );
}

/** Source text with shade-and-slant highlighting; `lang="diff"` marks added and removed lines. */
export function CodeBlock({
  title,
  lang,
  source,
}: {
  title: ReactNode;
  lang: string;
  source: string;
}) {
  const ink = useInk();
  const parts: Token[] = ink === null ? [['', source]] : ink.tokens(source, lang);
  return (
    <Block title={title} copy={source}>
      <pre>
        <code data-lang={lang}>
          {parts.map(([kind, text], i) => (
            <Fragment key={i}>
              {kind === '' ? text : <span className={`t-${kind}`}>{text}</span>}
            </Fragment>
          ))}
        </code>
      </pre>
    </Block>
  );
}

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

function Branch({ value, name, depth }: { value: Json; name?: string | number; depth: number }) {
  const label =
    name === undefined ? null : (
      <>
        <span className={typeof name === 'number' ? 'meta' : 't-key'}>{String(name)}</span>
        {': '}
      </>
    );
  if (value === null || typeof value !== 'object') {
    return (
      <div>
        {label}
        <span className={typeof value === 'string' ? 't-text' : undefined}>
          {JSON.stringify(value)}
        </span>
      </div>
    );
  }
  const list = Array.isArray(value);
  const entries: [string | number, Json][] = list
    ? value.map((item, i) => [i, item])
    : Object.entries(value);
  if (entries.length === 0) {
    return (
      <div>
        {label}
        {list ? '[]' : '{}'}
      </div>
    );
  }
  const size = `${entries.length} ${list ? 'item' : 'key'}${entries.length === 1 ? '' : 's'}`;
  return (
    <details open={depth < 2}>
      <summary>
        {label}
        <span className="meta">{list ? `[ ${size} ]` : `{ ${size} }`}</span>
      </summary>
      <ul>
        {entries.map(([key, item]) => (
          <li key={key}>
            <Branch value={item} name={key} depth={depth + 1} />
          </li>
        ))}
      </ul>
    </details>
  );
}

/** A value as a folding JSON tree, the first two levels open, with a copy button. */
export function JsonBlock({ title, value }: { title: ReactNode; value: unknown }) {
  const text = JSON.stringify(value, null, 2);
  const json = JSON.parse(text) as Json;
  return (
    <Block title={title} copy={text}>
      <div className="tree" tabIndex={0} role="group" aria-label="JSON">
        <Branch value={json} depth={0} />
      </div>
    </Block>
  );
}

export interface Column {
  readonly key: string;
  readonly label: string;
  /** Right-aligned with tabular figures. */
  readonly num?: boolean;
  readonly sortable?: boolean;
}

export interface Row {
  readonly id: string;
  /** Per column: the text used to sort and filter, and what to show (the text if omitted). */
  readonly cells: Readonly<Record<string, { readonly value: string; readonly node?: ReactNode }>>;
}

/** Rows of records: sortable headers and, with `filter`, a filter box in the title bar. */
export function DataTable({
  title,
  columns,
  rows,
  filter,
  testId,
}: {
  title: ReactNode;
  columns: readonly Column[];
  rows: readonly Row[];
  filter?: string;
  testId?: string;
}) {
  const ink = useInk();
  const [sort, setSort] = useState<{ key: string; down: boolean } | null>(null);
  const [wanted, setWanted] = useState('');
  const text = (row: Row, key: string) => row.cells[key]?.value ?? '';
  const shown = useMemo(() => {
    const needle = wanted.trim().toLowerCase();
    const kept = rows.filter((row) =>
      columns.some((c) => text(row, c.key).toLowerCase().includes(needle)),
    );
    if (sort === null || ink === null) return kept;
    return [...kept].sort((a, b) => ink.compare(text(a, sort.key), text(b, sort.key), sort.down));
  }, [rows, columns, wanted, sort, ink]);

  const tools =
    filter === undefined ? undefined : (
      <>
        <input
          className="filter"
          type="search"
          placeholder={filter}
          aria-label={filter}
          value={wanted}
          onChange={(e) => {
            setWanted(e.target.value);
          }}
        />
        <span className="sr" role="status">
          {wanted === '' ? '' : `${shown.length} rows shown`}
        </span>
      </>
    );

  return (
    <Block title={title} tools={tools}>
      <div className="scroll">
        <table className="data" data-testid={testId}>
          <thead>
            <tr>
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={c.num === true ? 'num' : undefined}
                  aria-sort={
                    sort?.key === c.key ? (sort.down ? 'descending' : 'ascending') : undefined
                  }
                >
                  {c.sortable === false ? (
                    c.label
                  ) : (
                    <button
                      type="button"
                      className="sort"
                      onClick={() => {
                        setSort({ key: c.key, down: sort?.key === c.key && !sort.down });
                      }}
                    >
                      {c.label}
                    </button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.id}>
                {columns.map((c) => (
                  <td key={c.key} className={c.num === true ? 'num' : undefined}>
                    {row.cells[c.key]?.node ?? row.cells[c.key]?.value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Block>
  );
}
