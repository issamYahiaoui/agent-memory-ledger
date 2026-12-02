# 0011. An embedding fact comparator beside the lexical one

- Status: accepted
- Date: 2026-12-02

## Context

The write policy acts on the relation a `FactComparator` reports (ADR 0005). The lexical
comparator compares word overlap: it misses paraphrases that share few words and reads a changed
value ("lives in Paris", then "lives in Lyon") as a complement, so it merges the two. On the
synthetic bench workload it merged 67.6% of writes.

## Decision

- `EmbeddingFactComparator` (`src/policy/adapters/`) relates facts by the cosine similarity of
  their embeddings from the configured `Embedder` (hashing in CI, any OpenAI-compatible model
  otherwise). Below `related` they are unrelated; at or above `duplicate` they are a duplicate.
- Embeddings place a negation or a changed value close to the original, so two checks on the
  statement's structure (`src/policy/domain/statement.ts`, pure) run once two facts are related:
  opposite polarity, and a *value change*: the same sentence except for one run of at most two
  words in the same place, with content words on both sides of the change. Either one is a
  contradiction. Containment of the stored terms is a refinement; anything else a complement.
- Selected by `POLICY_COMPARATOR=lexical|embedding`; `lexical` stays the default so existing
  deployments and the published eval number do not change. `POLICY_RELATED_SIMILARITY` (0.5) and
  `POLICY_DUPLICATE_SIMILARITY` (0.85) are calibrated on the hashing embedder; a real model spreads
  cosines differently and needs its own values.
- Vectors are cached in process (10,000 texts), so a subject's memories are not embedded again on
  every write.
- `make bench` reports the decision shares and write latency for both comparators.

## Consequences

Paraphrases are rejected as duplicates and value changes are flagged instead of merged. The
value-change rule is a heuristic: it also flags a second value of a multi-valued attribute
("likes jazz", then "likes rock") as a contradiction. A contradiction keeps both memories and marks
them, so the cost of a false one is a flag, not lost data. The comparison is still recorded with
its cosine in every decision, so each call can be checked afterwards.
