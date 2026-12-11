# 0005. A pure write policy, a comparator strategy, and a decision ledger

- Status: accepted
- Date: 2026-12-01

## Context

Facts extracted from a conversation must be added, used to update or merge a stored memory,
rejected, or marked as contradicting one. Other memory layers make this choice inside one LLM
call and keep no record of why. Ledger's point is that every write, and every non-write, can be
explained afterwards.

## Decision

- **Policy as a pure domain function.** `decide(candidate, comparisons, settings)` in
  `src/policy/domain/policy.ts` has no I/O. Rules: below `minImportance` → reject; otherwise act
  on the most similar _related_ memory: duplicate → reject, refinement → update, complement →
  merge, contradiction → add the candidate and mark both memories; nothing related → add.
- **Comparator as a strategy** (`FactComparator` port). The default, `LexicalFactComparator`,
  is deterministic: Jaccard similarity over content words plus a polarity check. It needs no
  model, so CI and the heuristic mode run without keys. An embedding comparator (M3) or an LLM
  judge can replace it without touching the policy.
- **Decision ledger.** Each decision is a `PolicyDecisionRecorded` domain event stored in the
  append-only `policy_decisions` table with its inputs (the candidate, its source turn, and
  every comparison with similarity and relation), the verdict, the reason and the memories it
  touched. Rejections are recorded too. The decision and the memory events it causes commit in
  one transaction, and each memory event's provenance carries the `decisionId`.
- **Merge keeps the candidate.** A merge adds the candidate as its own memory, then the target
  absorbs it (`MemoryMerged` on the target, `MemorySuperseded` on the candidate), so the exact
  incoming wording stays in the ledger.
- **Extraction behind a port.** `FactExtractor` has two adapters: `AiFactExtractor`, built on
  the official `@nestjs/ai` module (`generateObject` with a Zod schema) and an OpenAI-compatible
  provider whose base URL and key come from the environment (contract C4); and
  `HeuristicFactExtractor`, a deterministic fake used when no key is set.

## Consequences

Every branch is unit-testable without a database or a model, and a decision can be replayed
from its recorded inputs. The lexical comparator misses paraphrases and value changes with few
shared words ("lives in Paris" against "lives in Lyon" reads as unrelated and is added); the
README states this. Merged content is a plain join of the two statements, not a rewrite; ADR 0017
moves the merged statement behind a `FactMerger` port, with a rewriting adapter.
