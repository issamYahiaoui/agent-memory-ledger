'use client';

import { useActionState, useState } from 'react';
import { ScoreBar } from '@/components/score-bar';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { recall, type RecallState } from './actions';

const DEFAULT_WEIGHTS = { similarity: 0.6, recency: 0.2, importance: 0.2 };
type Factor = keyof typeof DEFAULT_WEIGHTS;

export function RecallPlayground({ subjects }: { subjects: string[] }) {
  const [state, action, pending] = useActionState<RecallState, FormData>(recall, {
    status: 'idle',
  });
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS);

  return (
    <div className="space-y-6">
      <form action={action} className="grid gap-4 md:grid-cols-[1fr_2fr_auto] md:items-end">
        <div className="space-y-2">
          <Label htmlFor="subjectId">Subject</Label>
          <select
            id="subjectId"
            name="subjectId"
            className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
            defaultValue={subjects[0]}
          >
            {subjects.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="query">Query</Label>
          <Input
            id="query"
            name="query"
            placeholder="What does the user drink in the morning?"
            required
          />
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? 'Recalling…' : 'Recall'}
        </Button>
        <input type="hidden" name="limit" value="10" />
        <fieldset className="grid gap-4 sm:grid-cols-3 md:col-span-3">
          <legend className="mb-2 text-sm font-medium">Weights</legend>
          {(Object.keys(weights) as Factor[]).map((f) => (
            <div key={f} className="space-y-1">
              <Label htmlFor={f} className="flex justify-between text-xs">
                <span>{f}</span>
                <span className="tabular-nums">{weights[f].toFixed(2)}</span>
              </Label>
              <input
                id={f}
                name={f}
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={weights[f]}
                onChange={(e) => {
                  setWeights({ ...weights, [f]: Number(e.target.value) });
                }}
                className="w-full accent-[var(--ledger)]"
              />
            </div>
          ))}
        </fieldset>
      </form>

      {state.status === 'error' && (
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
      )}
      {state.status === 'done' && (
        <section aria-live="polite" className="space-y-3">
          <p className="text-xs text-muted-foreground">
            {state.result.results.length} results for “{state.query}” · embedder{' '}
            <code>{state.result.embedder}</code>
          </p>
          {state.result.results.map((r, i) => (
            <Card key={r.memory.id}>
              <CardContent className="space-y-3">
                <div className="flex items-baseline gap-3">
                  <span className="text-xs text-muted-foreground tabular-nums">#{i + 1}</span>
                  <span className="flex-1">{r.memory.content}</span>
                  <span className="font-mono text-sm tabular-nums">{r.score.toFixed(3)}</span>
                </div>
                <ScoreBar breakdown={r.breakdown} score={r.score} />
              </CardContent>
            </Card>
          ))}
        </section>
      )}
    </div>
  );
}
