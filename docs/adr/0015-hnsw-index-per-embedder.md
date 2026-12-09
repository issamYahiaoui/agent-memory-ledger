# 0015. An HNSW index per embedder on a dimensionless vector column

- Status: accepted
- Date: 2026-12-09

## Context

Recall scanned every vector of a subject exactly (ADR 0007). At 100,000 memories in one subject
that took about 65 ms of database time per recall, plus a second full read of the subject to find
memories without an embedding. The `embedding` column has no fixed dimension because the
configured embedder decides it, and pgvector can only index vectors of one dimension.

## Decision

- **Keep the column dimensionless, index a cast per embedder.** pgvector indexes an expression:
  `(embedding::vector(n))` with `WHERE embedding_model = '<model>'` is a partial HNSW index over
  one embedder's rows, with that embedder's dimension. Switching embedders needs no migration;
  the old model's rows simply fall outside the new index. The recall query uses the same cast, so
  Postgres can match it to the index.
- **Created at startup, not in a migration.** The dimension is only known from configuration:
  the hashing embedder states it, a real model takes `EMBEDDING_DIMENSIONS`. The service runs
  `CREATE INDEX CONCURRENTLY IF NOT EXISTS` before serving, so writes continue during a build,
  and drops and rebuilds an index a failed concurrent build left invalid. A failure is logged and
  recall stays exact. `RECALL_VECTOR_INDEX=none` leaves index management to the operator.
  Without a stated dimension, or above pgvector's 2,000 dimensions for `vector`, there is no index.
- **Postgres chooses per query.** A small subject is read through the btree on tenant, subject
  and status and scanned exactly; a large one through HNSW. The query orders by distance alone,
  because a second sort key stops Postgres from reading the order from the index; ties are broken
  by id in the adapter.
- **Iterative scans with relaxed order.** The tenant and subject filter is applied after the
  index is read. `hnsw.iterative_scan = relaxed_order` keeps reading until enough rows pass it,
  and `hnsw.ef_search` (`RECALL_HNSW_EF_SEARCH`, default 150) is raised to the candidate pool
  when smaller. Both are set per transaction. This needs pgvector 0.8 or later.
- **`ef_construction` 400, `m` 16.** With pgvector's default build (`ef_construction` 64) the
  benchmark's dense clusters of near-identical facts, one detail apart, were poorly connected:
  only about 80% of the top 10 were as close as the exact top 10. Building with 400 costs slower
  builds and inserts, which a memory store written at conversation pace can afford. The build
  settings are part of the index name, so changing them builds a new index.
- **The stale-embedding lookup gets a partial btree** on (tenant, subject, embedding model) for
  active memories, and asks for "model is null, below or above the configured one" as three
  ranges instead of `IS DISTINCT FROM`, which an index cannot serve.

## Consequences

`make bench` reports which index the recall query used at each size, and how many of the HNSW
top 10 are as close as the exact top 10 over 20 queries. The recall benchmark now loads distinct
facts: the write policy never stores the same fact twice, and thousands of identical vectors are
a known worst case for an HNSW graph rather than a realistic subject.

Recall on a large subject is approximate: a memory can be missed that an exact scan would have
ranked in the candidate pool. All tenants share one index per embedder, so a large tenant affects
the graph that a small one's large subjects are searched in; partitioning by tenant is the next
step if that matters. The first start against a large existing table builds the index before
serving.
