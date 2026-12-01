# Spec: agent-memory-ledger

Read `STANDARDS.md` first; it applies to everything here.

## `agent-memory-ledger` — 📒 Ledger

**Pitch.** A memory service for agents where every write records why it happened and every recall shows its score.

**Why it exists.** Memory layers are plentiful (one has roughly 70k stars) and at least one
small repo already uses this exact stack. None documents a write-decision record with reasons
or a per-result score breakdown. The angle is auditability, not another memory store.

**Stack.** NestJS, Postgres with pgvector, Drizzle ORM, Zod, official `@nestjs/mcp`, Next.js.

**Scope.**
- Bounded contexts as Nest modules: `memories`, `extraction` (conversation turns into candidate facts through an LLM port), `policy` (add, update, merge, reject, mark contradiction), `retrieval` (similarity + recency decay + importance), `mcp` (`remember`, `recall`, `forget`), `auth` (API key per tenant).
- The ledger: every policy decision is an immutable domain event with the inputs, the decision and the reason. Memory state is rebuilt from the ledger in a test.
- Every recall returns the score breakdown per memory.
- `forget` is destructive and requires a confirmation token (`agent-tool-confirm`, optional adapter).
- Typed TypeScript client in the repo.
- Next.js inspector: memories per user, the decision ledger as a timeline, a recall playground with score bars.
- Eval: recall on LongMemEval (cite it; state the subset used), deterministic with a fake embedder in CI, real embeddings on demand. Compare the number with published ones honestly.
- Observability per 4.7.

**Out of scope.** Graph memory, multi-modal memory, end-user auth.

**Acceptance.**
- Tenant isolation covered by an end-to-end test.
- Every policy branch covered by unit tests; replaying the ledger reproduces current state.
- MCP tools callable from a standard MCP client; README shows the config.
- Eval produces a number and a per-question report.

**Milestones**
- [ ] M1 Domain model (aggregates, events), Drizzle schema, memories module, CI, compose
- [ ] M2 Extraction and policy with the decision ledger; unit tests per branch
- [ ] M3 Retrieval with score breakdown; tenant auth; end-to-end isolation test
- [ ] M4 MCP server module and typed client
- [ ] M5 Next.js inspector
- [ ] M6 LongMemEval eval, observability dashboard, README, logo and banner, ADRs
