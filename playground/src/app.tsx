import { useCallback, useEffect, useRef, useState } from 'react';
import type { MemorySnapshot } from '../../src/memories/domain/memory.js';
import type { PolicyDecision } from '../../src/policy/domain/decision.js';
import type { RecallResult } from '../../src/retrieval/application/recall.js';
import type { RecallWeights } from '../../src/retrieval/domain/scoring.js';
import { DecisionList } from './components/decision-list.js';
import { MemoryList } from './components/memory-list.js';
import { RecallResults, WeightSliders } from './components/recall-panel.js';
import { Button, fieldClass, Section } from './components/ui.js';
import { LIMITS, parseConversation, parseQuery, parseSubject, parseWeights } from './input.js';
import {
  createPlaygroundLedger,
  DEFAULT_WEIGHTS,
  type ComparatorKind,
  type PlaygroundLedger,
} from './ledger/playground-ledger.js';
import { DEFAULT_PRESET, PRESETS, type Preset } from './presets.js';

const REPO = 'https://github.com/issamYahiaoui/agent-memory-ledger';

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
  const darkToggle = () => document.documentElement.classList.toggle('dark');

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:py-10">
      <header className="space-y-3">
        <div className="flex items-center gap-3">
          <h1 className="flex-1 text-xl font-semibold sm:text-2xl">📒 Ledger playground</h1>
          <Button onClick={darkToggle} aria-label="Toggle light and dark theme">
            Theme
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          A memory service for agents where every write records why it happened and every recall
          shows its score. This page runs Ledger&apos;s own write policy, decision ledger and recall
          code in your browser, on Postgres compiled to WebAssembly (PGlite) with pgvector. Facts
          come from the deterministic heuristic extractor and embeddings from the hashing embedder:
          no model, no network calls, and nothing you type is stored or sent anywhere.{' '}
          <a className="underline" href={REPO}>
            Source on GitHub
          </a>
        </p>
      </header>

      <nav aria-label="Examples" className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <Button
            key={p.id}
            variant={p.id === preset.id ? 'primary' : 'secondary'}
            aria-pressed={p.id === preset.id}
            disabled={status === 'starting'}
            onClick={() => {
              choosePreset(p);
            }}
          >
            {p.label}
          </Button>
        ))}
      </nav>

      {error !== null && (
        <p
          role="alert"
          className="rounded-md border border-destructive p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {status === 'starting' && (
        <p role="status" className="text-sm text-muted-foreground">
          Starting Postgres in your browser…
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Section
          id="remember"
          title="1. Remember"
          hint="What the user says, one turn per line. Each first-person statement becomes a candidate fact; questions are skipped."
        >
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <label className="space-y-1 text-sm">
              <span>Subject</span>
              <input
                className={fieldClass}
                value={subject}
                maxLength={LIMITS.subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                }}
              />
            </label>
            <label className="space-y-1 text-sm">
              <span>Comparator</span>
              <select
                className={fieldClass}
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
            </label>
          </div>
          <label className="block space-y-1 text-sm">
            <span>Conversation</span>
            <textarea
              className={`${fieldClass} min-h-36 font-mono`}
              value={conversation}
              onChange={(e) => {
                setConversation(e.target.value);
              }}
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" disabled={busy} onClick={remember}>
              Remember
            </Button>
            <span className="text-xs text-muted-foreground">
              Adds to what is stored. Changing the comparator or the example starts over.
            </span>
          </div>
        </Section>

        <Section
          id="recall"
          title="2. Recall"
          hint="Score = similarity × weight + recency × weight + importance × weight."
        >
          <label className="block space-y-1 text-sm">
            <span>Query</span>
            <input
              className={fieldClass}
              value={query}
              maxLength={LIMITS.query}
              onChange={(e) => {
                setQuery(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') recall();
              }}
            />
          </label>
          <WeightSliders weights={weights} onChange={setWeights} />
          <Button variant="primary" disabled={busy} onClick={recall}>
            Recall
          </Button>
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

      <footer className="text-xs text-muted-foreground">
        The decisions and scores above come from the same code as the API. The API itself and its
        LLM extractor are not running here.{' '}
        <a className="underline" href={`${REPO}#quickstart`}>
          Run the full service
        </a>{' '}
        ·{' '}
        <a className="underline" href="/walkthrough.mp4">
          Walkthrough video
        </a>
      </footer>
    </div>
  );
}
