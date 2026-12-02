# Backlog

Ranked; one item per session, top first. Each item is delivered with tests and docs, then ticked.
New ideas go at the bottom.

- [x] **Publish the measured LongMemEval number.** Run the Eval workflow (it needs the Hugging Face
      download, which CI has), commit `eval/results/longmemeval.{json,md}` and regenerate the
      README table. _Why:_ the headline metric is still "not measured yet". _Done when:_ the README
      shows session recall_all@5 and recall_any@5 with the commit and date, `make stats-check`
      passes, and the per-question report is linked.
- [x] **Embedding-based fact comparator.** A `FactComparator` adapter on the configured embedder
      (hashing fake in CI), selectable by config. _Why:_ the lexical comparator merges 67.6% of the
      synthetic workload and misses paraphrases and value changes. _Done when:_ unit tests show
      "lives in Paris" then "lives in Lyon" marked as a contradiction and a paraphrase rejected as a
      duplicate, and `make bench` reports the decision shares for both comparators.
- [ ] **Hyperdrive for the deployed database, or a documented reason it cannot work.** _Why:_
      4.12 asks for Neon through Hyperdrive; the container connects to Neon directly (ADR 0010).
      _Done when:_ the deployed API reaches Postgres through Hyperdrive and the smoke test passes,
      or ADR 0010 records a tested reason and the standards deviation stays documented.
- [ ] **Rate limit and monthly budget cap before any real provider in the deployed demo.** _Why:_
      4.12 requires both when a deployed demo can spend tokens. _Done when:_ a per-key rate limit
      returns 429 in an e2e test, a configured monthly budget stops LLM calls (heuristic fallback)
      with a test using `@nestjs/ai` budgets, and the deploy job only passes a key when both are set.
- [ ] **Key management endpoints.** Issue, list and revoke tenant keys behind an admin key.
      _Why:_ keys can only be created with the CLI and revoked with SQL. _Done when:_ e2e tests show
      an issued key working, a revoked key getting 401, and a tenant key refused on admin routes.
- [ ] **ANN index for large subjects.** A fixed-dimension vector column per configured embedder
      with an HNSW index. _Why:_ recall is an exact scan, 81 ms p50 at 100k memories. _Done when:_
      `make bench` shows p95 at 100k under 20 ms and the top-10 overlap with exact search above 95%
      on the bench queries.
- [ ] **Recency from when a fact was said, not when it was written.** Carry the conversation
      timestamp into the candidate and the memory. _Why:_ LongMemEval sessions are dated; recency
      is currently the write time, so it cannot help temporal questions. _Done when:_ the scoring
      unit tests use event time, the API accepts an optional `occurredAt` per turn, and the eval
      passes `haystack_dates` through.
- [ ] **Rewrite merged content through the LLM port.** _Why:_ a merge joins the two statements
      verbatim. _Done when:_ a `FactMerger` port with a deterministic fake produces one statement,
      the decision ledger records the merger's output, and the merge unit test covers both.
- [ ] **`pnpm ledger:verify`.** Rebuild every projection from `ledger_events` and diff it with
      `memories`. _Why:_ replay is proven in tests, not checkable on a live database. _Done when:_
      the command exits 0 on a consistent database and non-zero with the memory ids on a tampered
      projection, covered by an integration test.
- [ ] **`agent-tool-confirm` adapter for forget.** Optional, off by default. _Why:_ the spec names
      it as the confirmation provider for `forget`. _Done when:_ with the adapter configured, the
      MCP e2e test forgets with its token and rejects an altered one; without it, nothing changes.
