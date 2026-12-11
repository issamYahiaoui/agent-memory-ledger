# 0017. Merged statements come from a `FactMerger` port and are recorded with the decision

- Status: accepted
- Date: 2026-12-11

## Context

When a candidate complements a stored memory, the policy merges the two. The merged content was
always the stored statement and the candidate joined by a semicolon ("Has a dog named Rex; The
dog Rex is a beagle"). That is deterministic and needs no model, but memories grow into lists of
clauses, repeat words, and read worse with every merge. A language model can write the two as one
statement ("Has a beagle named Rex"), but then the content of a memory depends on a model's
answer, which the ledger did not record anywhere except in the memory event.

## Decision

- **A `FactMerger` port (strategy) in the policy's application layer**, with two adapters:
  `JoinFactMerger`, the previous join, deterministic and the default; and `AiFactMerger`, which
  asks the configured model through `@nestjs/ai` `generateObject` for one statement, validated by
  a Zod schema (non-empty, at most the memory length limit). `POLICY_MERGER=join|llm` selects one;
  `llm` needs `LLM_API_KEY`.
- **The domain decides _whether_ to merge; the merger writes _what_.** `decide` returns a merge
  verdict with its target and reason only. `ApplyPolicy` asks the merger for the statement, then
  the pure `settleMerge` keeps the merge or, when the statement does not fit in one memory, turns
  it into an add whose reason says so.
- **The decision ledger records the merger's output.** `PolicyDecision.merge` holds
  `{ content, merger }` for every complement, including one that became an add, and `null` for
  every other decision. It is a nullable `jsonb` column on `policy_decisions`, returned by
  `GET /decisions` and the typed client. Decisions written before this column existed read
  `null`.
- **Budget first.** `AiFactMerger` gets what is left of the monthly budget per call, like the
  extractor; once it is spent the join answers instead, and the ledger shows `join` for those
  merges.

## Consequences

The merged content of a memory can always be traced to the merger that wrote it, and the policy
stays a pure function that is unit-tested without a model. With `llm`, each merge costs one model
call and adds its latency to the write, and the model may drop or reword a detail; the previous
content stays in the `MemoryMerged` event, and the candidate's own wording stays in the absorbed
memory. The bench and CI keep the join, so their numbers do not depend on a model.
