import { useCallback, useEffect, useRef, useState } from 'react';
import type { MemorySnapshot } from '../../src/memories/domain/memory.js';
import type { PolicyDecision } from '../../src/policy/domain/decision.js';
import type { RecallResult } from '../../src/retrieval/application/recall.js';
import type { RecallWeights } from '../../src/retrieval/domain/scoring.js';
import { DecisionList } from './components/decision-list.js';
import { MemoryList } from './components/memory-list.js';
import { RecallResults, WeightSliders } from './components/recall-panel.js';
import { Button, REPO, Section, TopBar } from './components/ui.js';
import { LIMITS, parseConversation, parseQuery, parseSubject, parseWeights } from './input.js';
import {
  createPlaygroundLedger,
  DEFAULT_WEIGHTS,
  type ComparatorKind,
  type PlaygroundLedger,
} from './ledger/playground-ledger.js';
import { DEFAULT_PRESET, PRESETS, type Preset } from './presets.js';

interface View {
  readonly subject: string;
  readonly decisions: readonly PolicyDecision[];
  readonly memories: readonly MemorySnapshot[];
  readonly recall: { readonly query: string; readonly result: RecallResult } | null;
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function App() {
  const ledger = useRef<PlaygroundLedger | null>(null);
  const [status, setStatus] = useState<'starting' | 'ready' | 'busy'>('starting');
  const [error, setError] = useState<string | null>(null);
  const [preset, setPreset] = useState<Preset>(DEFAULT_PRESET);
  const [subject, setSubject] = useState(DEFAULT_PRESET.subject);
  const [conversation, setConversation] = useState(DEFAULT_PRESET.conversation);
  const [query, setQuery] = useState(DEFAULT_PRESET.query);
  const [comparator, setComparator] = useState<ComparatorKind>(DEFAULT_PRESET.comparator);
  const [weights, setWeights] = useState<RecallWeights>(DEFAULT_WEIGHTS);
  const [view, setView] = useState<View | null>(null);

  /** Runs one action against the ledger, then re-reads everything the page shows. */
  const run = useCallback(
    async (
      action: (l: PlaygroundLedger) => Promise<unknown>,
      next: { subject: string; query: string; weights: RecallWeights },
    ) => {
      const l = ledger.current;
      if (l === null) return;
      setStatus('busy');
      setError(null);
      try {
        await action(l);
        const [decisions, memories] = await Promise.all([
          l.decisions(next.subject),
          l.memories(next.subject),
        ]);
        const q = parseQuery(next.query);
        const recall = q.ok
          ? { query: q.value, result: await l.recall(next.subject, q.value, next.weights) }
          : null;
        setView({ subject: next.subject, decisions, memories, recall });
      } catch (e) {
        setError(message(e));
      } finally {
        setStatus('ready');
      }
    },
    [],
  );

  /** A fresh database, then the preset's conversation and query, so a result is on screen. */
  const start = useCallback(
    async (p: Preset, kind: ComparatorKind) => {
      setStatus('starting');
      setError(null);
      try {
        await ledger.current?.close();
        ledger.current = await createPlaygroundLedger({ comparator: kind });
      } catch (e) {
        setError(`Could not start Postgres in this browser: ${message(e)}`);
        return;
      }
      const turns = parseConversation(p.conversation);
      await run((l) => (turns.ok ? l.remember(p.subject, turns.value) : Promise.resolve()), {
        subject: p.subject,
        query: p.query,
        weights: DEFAULT_WEIGHTS,
      });
    },
    [run],
  );

  useEffect(() => {
    void start(DEFAULT_PRESET, DEFAULT_PRESET.comparator);
    return () => void ledger.current?.close();
  }, [start]);

  const choosePreset = (p: Preset) => {
    setPreset(p);
    setSubject(p.subject);
    setConversation(p.conversation);
    setQuery(p.query);
    setComparator(p.comparator);
    setWeights(DEFAULT_WEIGHTS);
    void start(p, p.comparator);
  };

  const remember = () => {
    const s = parseSubject(subject);
    const turns = parseConversation(conversation);
    if (!s.ok) {
      setError(s.message);
      return;
    }
    if (!turns.ok) {
      setError(turns.message);
      return;
    }
    void run((l) => l.remember(s.value, turns.value), { subject: s.value, query, weights });
  };

  const recall = () => {
    const s = parseSubject(subject);
    const q = parseQuery(query);
    const w = parseWeights(weights);
    for (const parsed of [s, q, w]) {
      if (!parsed.ok) {
        setError(parsed.message);
        return;
      }
    }
    void run(() => Promise.resolve(), { subject: subject.trim(), query, weights });
  };

  const busy = status !== 'ready';

  return (
    <>
      <a className="skip" href="#main">
        Skip to the playground
      </a>
      <TopBar />
      <main id="main" className="wrap page">
        <div className="stack intro">
          <p className="eyebrow">Playground</p>
          <h1>Ledger playground</h1>
          <p className="lead">
            A memory service for agents where every write records why it happened and every recall
            shows its score. This page runs Ledger&apos;s own write policy, decision ledger and
            recall code in your browser, on Postgres compiled to WebAssembly (PGlite) with pgvector.
            Facts come from the deterministic heuristic extractor and embeddings from the hashing
            embedder: no model, no network calls, and nothing you type is stored or sent anywhere.
          </p>
        </div>

        <nav aria-label="Examples" className="chips">
          {PRESETS.map((p) => (
            <button
              type="button"
              key={p.id}
              className="chip"
              aria-pressed={p.id === preset.id}
              disabled={status === 'starting'}
              onClick={() => {
                choosePreset(p);
              }}
            >
              {p.label}
            </button>
          ))}
        </nav>

        {error !== null && (
          <p role="alert" className="out error">
            {error}
          </p>
        )}
        {status === 'starting' && (
          <p role="status" className="meta">
            Starting Postgres in your browser…
          </p>
        )}

        <div className="play">
          <Section
            id="remember"
            title="1. Remember"
            hint="What the user says, one turn per line. Each first-person statement becomes a candidate fact; questions are skipped."
          >
            <div className="fields">
              <div className="field">
                <label htmlFor="subject">Subject</label>
                <input
                  id="subject"
                  className="input"
                  value={subject}
                  maxLength={LIMITS.subject}
                  onChange={(e) => {
                    setSubject(e.target.value);
                  }}
                />
              </div>
              <div className="field">
                <label htmlFor="comparator">Comparator</label>
                <select
                  id="comparator"
                  className="select"
                  value={comparator}
                  disabled={busy}
                  onChange={(e) => {
                    const kind = e.target.value as ComparatorKind;
                    setComparator(kind);
                    void start({ ...preset, subject, conversation, query }, kind);
                  }}
                >
                  <option value="lexical">lexical (word overlap)</option>
                  <option value="embedding">embedding (hashing)</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="conversation">Conversation</label>
              <textarea
                id="conversation"
                className="textarea"
                value={conversation}
                onChange={(e) => {
                  setConversation(e.target.value);
                }}
              />
            </div>
            <div className="item-line">
              <Button variant="primary" disabled={busy} onClick={remember}>
                Remember
              </Button>
              <span className="meta grow">
                Adds to what is stored. Changing the comparator or the example starts over.
              </span>
            </div>
          </Section>

          <Section
            id="recall"
            title="2. Recall"
            hint="Score = similarity × weight + recency × weight + importance × weight."
          >
            <div className="field">
              <label htmlFor="query">Query</label>
              <input
                id="query"
                className="input"
                value={query}
                maxLength={LIMITS.query}
                onChange={(e) => {
                  setQuery(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') recall();
                }}
              />
            </div>
            <WeightSliders weights={weights} onChange={setWeights} />
            <div>
              <Button variant="primary" disabled={busy} onClick={recall}>
                Recall
              </Button>
            </div>
            {view?.recall != null && (
              <RecallResults query={view.recall.query} result={view.recall.result} />
            )}
          </Section>

          <Section
            id="decisions"
            title="3. Decision ledger"
            hint="Every write-policy decision, rejections included, with the comparisons behind it."
          >
            <DecisionList decisions={view?.decisions ?? []} />
          </Section>

          <Section
            id="memories"
            title="4. Memories"
            hint="The projection rebuilt from the event ledger. Forgetting erases the content and keeps the event."
          >
            <MemoryList
              memories={view?.memories ?? []}
              busy={busy}
              onForget={(id) =>
                void run((l) => l.forget(id, 'forgotten in the playground'), {
                  subject: view?.subject ?? subject,
                  query,
                  weights,
                })
              }
            />
          </Section>
        </div>
      </main>

      <footer className="foot">
        <div className="wrap">
          <p>
            The decisions and scores above come from the same code as the API. The API itself and
            its LLM extractor are not running here.
          </p>
          <p>
            <a href={`${REPO}#quickstart`}>Run the full service</a> ·{' '}
            <a href="/walkthrough.mp4">Walkthrough video</a>
          </p>
        </div>
      </footer>
    </>
  );
}
