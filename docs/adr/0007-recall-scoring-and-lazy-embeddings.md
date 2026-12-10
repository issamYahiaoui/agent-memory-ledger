# 0007. Recall: similarity, recency and importance, embedded lazily

- Status: accepted
- Date: 2026-12-01

## Context

Every recall should return the score breakdown per memory. Most memory layers return
a single similarity number, which hides why a stale or trivial memory outranked a recent critical
one. Embedding providers are optional (CI runs without keys) and change over time.

## Decision

- **Scoring is a pure domain function** (`src/retrieval/domain/scoring.ts`):
  `score = wₛ·similarity + wᵣ·recency + wᵢ·importance`, where similarity is the cosine clamped to
  [0, 1], recency is `0.5^(age / half-life)` on the memory's last change (since ADR 0016: on when
  its content was said) and importance is the
  stored value. The response carries each factor's value, weight and contribution; they add up to
  the score. Weights default to 0.6 / 0.2 / 0.2 with a 30-day half-life, are configurable, and can
  be overridden per call.
- **Two-stage retrieval.** pgvector returns the nearest `max(50, 5 × limit)` active memories of
  the subject by cosine distance; the domain re-ranks them with the full score. A memory far from
  the query but very important can therefore only win if it is in the candidate pool.
- **Embedder as a strategy** behind the `Embedder` port: a deterministic feature-hashing embedder
  (`hashing-256`) when no key is set, or any OpenAI-compatible embedding model through
  `@nestjs/ai` (contract C4).
- **Lazy embeddings.** Writes never call the embedder. `memories.embedding` is cleared in the same
  statement that changes a memory's content; recall embeds whatever is missing or was produced by
  another model (`embedding_model`), then searches. Storing an embedding is conditional on the
  content it was computed from, so a concurrent update cannot attach a stale vector.

## Consequences

The first recall after many writes pays for their embeddings. The vector column has no fixed
dimension; search on a small subject is an exact scan after the btree filter on tenant, subject
and status, and a large subject is searched through an HNSW index per embedder
([ADR 0015](0015-hnsw-index-per-embedder.md)). The latency at 10k and 100k is measured in the
benchmark.
