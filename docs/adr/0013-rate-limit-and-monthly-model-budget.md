# 0013. A rate limit per API key and a hard monthly model budget

- Status: accepted
- Date: 2026-12-07

## Context

The public demo runs on the heuristic extractor and the hashing embedder, so it costs nothing.
Pointing it at a real provider would let anyone who can reach it spend money: every
`POST /conversations` is a model call, and a recall can embed hundreds of memories. Two limits
are needed before a provider key goes anywhere public: how fast one caller may go, and how much
the service may spend in total.

## Decision

- **Rate limit per API key**, with `@nestjs/throttler` as a global guard (`KeyRateLimitGuard`).
  The tracker is the SHA-256 of a well-formed bearer key, so every request made with one key
  counts against one window across all routes; a request without such a key is counted against
  its client address. Over the limit the API answers 429 with `Retry-After`. Defaults:
  `RATE_LIMIT_REQUESTS=120` per `RATE_LIMIT_WINDOW_SECONDS=60`. `/health` is not limited. MCP
  tool calls are counted once, as the HTTP request that carries them. The guard runs before the
  key is looked up, so a flood with one key does not reach the database.
- **Monthly budget** (`LLM_MONTHLY_BUDGET_USD`), a `budget` bounded context. Each priced call's
  cost, from `@nestjs/ai`'s usage events, is added to a row per calendar month (UTC) in
  `llm_spend`, so every instance and every restart sees the same total. Before an extraction call,
  what is left of the month is passed as that call's `@nestjs/ai` `budget.maxCost`: with nothing
  left, `@nestjs/ai` refuses the call before it reaches the provider (`AiBudgetExceededError`), and
  the heuristic extractor answers instead, so ingestion keeps working. Embeddings cannot fall back
  (mixing vector spaces would corrupt recall), so a paid embedder refuses with 503
  `llm_budget_spent` until the month turns.
- A budget needs prices: the service refuses to start with `LLM_MONTHLY_BUDGET_USD` and without
  `LLM_PRICE_INPUT` and `LLM_PRICE_OUTPUT` (and `EMBEDDING_PRICE_INPUT` when an embedding model is
  set), because an unpriced call counts as free.
- **Deploy.** The Deploy workflow passes a provider key (`DEMO_LLM_API_KEY`) to the container
  only with a model, its prices, a monthly budget and a rate limit (repository variables). The
  Worker applies the same rule (`deploy/api/src/llm-env.ts`), so a stale key secret on the Worker
  is never used once those variables are removed.

## Consequences

- The rate limit window lives in process memory: with several instances, a key gets the limit on
  each. The demo runs one instance. A shared store (Redis) is a drop-in `ThrottlerStorage`.
- The budget is checked before each call and updated after it, so calls already in flight when it
  runs out still finish: a month can end over the cap by the cost of those calls.
- The inspector uses one key for all its visitors, so the demo's limit is shared by everyone using
  it at once.
