# 0001. Memories are event-sourced; the ledger is an append-only table

- Status: accepted
- Date: 2026-12-01

## Context

The point of Ledger is auditability: every write must say why it happened, and the spec
requires that replaying the ledger reproduces current memory state. A mutable `memories` table
with an audit log on the side can drift from that log, and nothing forces each change to carry a
reason.

## Decision

- `Memory` is an aggregate root whose state changes only by applying domain events
  (`MemoryAdded`, `MemoryUpdated`, `MemoryMerged`, `MemorySuperseded`,
  `MemoryContradictionMarked`, `MemoryForgotten`). Every event carries a `Provenance`
  (actor and reason); the factory refuses an empty reason.
- The same `apply` function advances a live aggregate and rehydrates one from its stream, so
  replay and live behaviour cannot diverge.
- `ledger_events` is the source of truth, one stream per memory. `memories` is a projection
  written in the same transaction, so list queries do not replay streams.
- Optimistic concurrency: `(memory_id, sequence)` is unique and the projection update is
  conditioned on the expected version. A stale writer gets `ConcurrentWriteError` (HTTP 409).
- A Postgres trigger rejects `UPDATE` and `DELETE` on `ledger_events`.
- Patterns used: **repository** (the `MemoryRepository` port, with a Drizzle adapter and an
  in-memory fake that pass one shared contract test suite) and **adapter** for Drizzle.

## Consequences

- Rebuilding state from the ledger is a function call, tested at the domain level and against
  Postgres. `pnpm ledger:verify` makes the same check on a live database: it replays every
  stream, compares the result with `memories` field by field, and lists the memory ids that
  differ. Nothing in Postgres stops a direct `UPDATE` of the projection, so this is how an
  operator finds one.
- Merges touch two aggregates; both are saved in one transaction.
- `forget` clears the content in the projection, but earlier events still hold the original
  text. True erasure (for example, crypto-shredding the payloads) has to be designed together
  with the `forget` tool in M4; until then, forgotten content is recoverable from the ledger.
