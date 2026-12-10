# 0016. Recency counts from when a fact was said

- Status: accepted
- Date: 2026-12-10

## Context

Recall decayed recency from a memory's last change (ADR 0007), which is the time Ledger wrote it.
That is the right clock for a live chat, and the wrong one for everything imported: a conversation
from last spring loaded today looked brand new, every memory of a backfill had the same age, and
marking a contradiction made an old fact look fresh again. Benchmarks such as LongMemEval give
each session a date and ask questions whose answer depends on which statement came last; with the
write time, recency could not help them at all.

## Decision

- **A memory carries `statedAt`, when its current content was said.** Callers may send it:
  `occurredAt` per turn on `POST /conversations`, `statedAt` on `POST /memories` and on the MCP
  `remember` tool, as ISO 8601 date-times with a zone. Without it a fact counts as said when it is
  written, so existing callers see no change.
- **It lives in the events, and only when given.** `MemoryAdded`, `MemoryUpdated` and
  `MemoryMerged` record `statedAt` as an ISO string in their data; replaying the stream gives the
  same snapshot. Contradiction marks, supersession and forgetting do not change it: they are not
  new statements. A merge takes the later of its two statements. The projection keeps it in
  `memories.stated_at`; the migration fills existing rows with the time of the last event that set
  their content, which is what a replay gives.
- **A fact cannot be said after it is written.** A time more than five minutes ahead of the write
  is refused with 400; the margin absorbs clock skew between client and server.
- **An extracted fact takes the time of its turn.** If the extractor cannot name the turn, it takes
  the latest time in the conversation; a fact from an undated turn counts as said when written.
  The decision ledger records the candidate's time with its other inputs.
- **Scoring is unchanged except for its clock.** `recency = 0.5^(age / half-life)` with the age
  from `statedAt`. The recall use case can score as of another instant than now; the LongMemEval
  eval uses it to recall as of each question's date, with every turn dated by its session.

## Consequences

The breakdown's `ageDays` now means "how long ago this was said", which is what a reader expects.
A caller that sends wrong dates changes rankings, as it would with wrong importance; the ledger
shows the time it sent. Scoring as of another instant is not exposed over HTTP yet: replay and
evaluation are the only callers that need it.
