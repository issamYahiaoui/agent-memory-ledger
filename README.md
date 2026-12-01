# 📒 Ledger

A memory service for agents where every write records why it happened and every recall shows its score.

> [!NOTE]
> Under construction. See `SPEC.md` for what is being built and `ROADMAP.md` for progress.

## Quickstart

```sh
docker compose up --build
curl -s -X POST localhost:3000/memories -H 'content-type: application/json' -H 'x-tenant-id: acme' \
  -d '{"subjectId":"user-1","content":"Prefers metric units","importance":0.8,"reason":"stated by the user"}'
curl -s -X POST localhost:3000/conversations -H 'content-type: application/json' -H 'x-tenant-id: acme' \
  -d '{"subjectId":"user-1","turns":[{"role":"user","content":"I like green tea in the morning."}]}'
curl -s "localhost:3000/decisions?subjectId=user-1" -H 'x-tenant-id: acme'
```

Compose starts Postgres with pgvector, applies the Drizzle migrations and starts the API on port
3000.

## API so far

| Method | Path | What it does |
|---|---|---|
| `POST` | `/memories` | Record a memory with the reason for writing it. |
| `GET` | `/memories?subjectId=…&includeInactive=false` | Memories about one subject, newest first. |
| `GET` | `/memories/:id` | One memory. |
| `GET` | `/memories/:id/events` | The ledger entries of one memory, oldest first. |
| `POST` | `/conversations` | Extract facts from conversation turns and run each through the write policy. Returns one decision per fact. |
| `GET` | `/decisions?subjectId=…` | The decision ledger for one subject, oldest first: inputs, verdict, reason, memories touched. |
| `GET` | `/health` | Database reachability. |

The tenant comes from the `x-tenant-id` header and is trusted as given. Per-tenant API keys
arrive in M3; do not expose the service before then.

## How it works

Each memory is an event-sourced aggregate. Every change is an immutable event in the
`ledger_events` table, carrying who decided it and why; Postgres rejects updates and deletes on
that table. The `memories` table is a projection written in the same transaction, and replaying
a memory's events rebuilds it exactly. See [ADR 0001](docs/adr/0001-event-sourced-memory-ledger.md).

```mermaid
flowchart LR
  T[conversation turns] --> X[FactExtractor<br/>LLM via @nestjs/ai, or heuristic]
  X -- candidate facts --> C[FactComparator<br/>similarity + relation]
  C --> P{decide}
  P -- add / update / merge / contradiction --> M[(ledger_events<br/>+ memories)]
  P -- every decision, rejections too --> D[(policy_decisions)]
```

`POST /conversations` extracts candidate facts, compares each with the subject's active
memories and lets the write policy decide: a duplicate is rejected, a refinement updates the
memory, a complement is merged into it, a contradiction is added and both memories are marked,
anything else is added. Each decision is stored with everything it saw (candidate, source turn,
every comparison with its similarity and relation) and the reason, in the same transaction as
the memory events it caused; those events carry its `decisionId`. See
[ADR 0005](docs/adr/0005-write-policy-and-decision-ledger.md).

Extraction uses an LLM when `LLM_API_KEY` and `LLM_MODEL` are set (any OpenAI-compatible
endpoint, via `LLM_BASE_URL`); otherwise a deterministic heuristic keeps first-person user
statements.

## When not to use this

- The default comparator is lexical. It catches duplicates, refinements and negations that
  share words, but not paraphrases or value changes with few shared words: "lives in Paris" then
  "lives in Lyon" are both kept, with no contradiction marked. An embedding comparator is planned.
- Merged content is the two statements joined, not rewritten.
- Not yet for production: tenants come from a trusted header until per-tenant API keys land (M3).

## Development

```sh
pnpm install
make lint typecheck test-unit   # no database needed
make db migrate test-e2e        # Postgres in Docker, then integration and e2e tests
```

Decisions are recorded in [`docs/adr/`](docs/adr/).

<!-- SERIES:START -->
## Part of a series

Small, measured pieces of the agent stack. Each works alone and plugs into the next.

| | Repo | What it is |
|---|---|---|
| 📼 Tape | [`llm-replay-proxy`](https://github.com/issamYahiaoui/llm-replay-proxy) | Record real LLM API traffic once, replay it byte for byte in tests, in any language. |
| 🧰 Once | [`tool-once`](https://github.com/issamYahiaoui/tool-once) | Define an agent tool once in TypeScript; use it in every SDK and over MCP. |
| 🤺 Shootout | [`agent-harness-shootout`](https://github.com/issamYahiaoui/agent-harness-shootout) | The same ten agent tasks run through five harnesses, with trajectories, tokens, latency and success side by side. |
| 👣 Trail | [`agent-trajectory-evals`](https://github.com/issamYahiaoui/agent-trajectory-evals) | pytest assertions for what an agent did, not just what it said, with the score change posted on every pull request. |
| **📒 Ledger** | [`agent-memory-ledger`](https://github.com/issamYahiaoui/agent-memory-ledger) | A memory service for agents where every write records why it happened and every recall shows its score. |
| 🎧 Callsift | [`callsift`](https://github.com/issamYahiaoui/callsift) | Classify call recordings into a strict QA schema using several engines fused by deterministic rules, with reproducible evals. |
| 🚧 Gatekeeper | [`rag-pr-gate`](https://github.com/issamYahiaoui/rag-pr-gate) | A RAG service where no retrieval change merges without its effect on recall and citation correctness showing up on the pull request. |
| ✍️ Countersign | [`agent-tool-confirm`](https://github.com/issamYahiaoui/agent-tool-confirm) | Human approval for destructive agent tool calls, as a small library: the model cannot change the arguments between preview and execution. |
| ⏱️ Stopwatch | [`voice-latency-bench`](https://github.com/issamYahiaoui/voice-latency-bench) | How much latency does your voice agent framework add, and how do Arabic and English compare? |
| 📞 Caller | [`voice-agent-evals`](https://github.com/issamYahiaoui/voice-agent-evals) | Regression tests for voice agents with pre-recorded callers, so the same call is placed the same way every time. |
| 🔦 Beacon | [`agent-observability-grafana`](https://github.com/issamYahiaoui/agent-observability-grafana) | One Grafana stack for agents built on any SDK: collector rules that normalise each SDK's telemetry to the OpenTelemetry GenAI conventions, and dashboards built only on those names. |
| ✂️ Tailor | [`llm-context-fit`](https://github.com/issamYahiaoui/llm-context-fit) | Fit a conversation into a token budget without breaking it: tool results are cut by whole records, stay valid JSON, and say how much was removed. |
| 🧹 Thrift | [`prompt-cache-lint`](https://github.com/issamYahiaoui/prompt-cache-lint) | Find what breaks your prompt cache, offline, in CI, and put a price on it. |
| ⚖️ Verdict | [`llm-decide`](https://github.com/issamYahiaoui/llm-decide) | Ask a model a typed question and get probabilities, not prose. |
| 🚪 Open Door | [`ai-crawl-readiness`](https://github.com/issamYahiaoui/ai-crawl-readiness) | Can AI crawlers and answer engines actually read your site? One binary, one score, with evidence. |
| 🧱 Stack | [`agent-stack`](https://github.com/issamYahiaoui/agent-stack) | The whole series running together from one compose file. |
<!-- SERIES:END -->
