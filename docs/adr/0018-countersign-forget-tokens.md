# 0018. Countersign tokens for forget, as an optional adapter

- Status: accepted
- Date: 2026-12-15

## Context

`forget` erases content, so it takes two calls: a preview that returns a token and a confirmation
that spends it (ADR 0008). The default token is an HMAC over `(tenant, memory, version, expiry)`.
It is stateless and only this service can read it. Agents that already gate destructive tools
with [Countersign](https://github.com/issamYahiaoui/agent-tool-confirm) (`agent-tool-confirm`)
show the human a signed tool call and confirm it once; they should be able to treat Ledger's
`forget` the same way, with the same keys, the same token format and the same spent-token table.

Countersign is not on a package registry yet; its README installs it from a checkout. A git
dependency on a subdirectory that has to be built would make every install and Docker build
fetch and compile another project. The token format is small and fixed: `ctsg1.<payload>.<sig>`,
canonical JSON, HMAC-SHA256 or Ed25519 over the ASCII prefix and payload, and the library
publishes cross-language test vectors that pin it byte for byte.

## Decision

- **A second `ForgetConfirmation` adapter, chosen by `FORGET_CONFIRMATION=countersign`.** The
  default stays `hmac`; nothing changes unless the variable is set. With it, `COUNTERSIGN_KEYS`
  is required and validated at startup with Zod: the same JSON key ring Countersign reads, one
  active signing key, older keys verify only, so rotation works the same way.
- **The preview signs the call `forget { tenantId, memoryId, version }`.** The confirmation
  verifies the key id and its algorithm, the signature, and the expiry, then requires the signed
  call to equal this forget exactly. Only then is the token id spent.
- **Single use through one insert.** `countersign_spent_tokens` has the columns and index of
  Countersign's own Postgres store, and a confirmation is one
  `INSERT … ON CONFLICT DO NOTHING`, so the first confirm wins across instances and a service using
  the library can share the table. The migration uses `IF NOT EXISTS` for that case.
- **The format is implemented here, not imported.** About 150 lines with `node:crypto` and Zod.
  The tests run Countersign's `spec/vectors.json` unchanged: canonical JSON, signing with HMAC and
  Ed25519, and every verify outcome including audience binding.
- **The port became asynchronous.** `redeem` returns a promise because spending touches the
  database; `issue` stays synchronous and takes the issue time, and the preview's `expiresAt` is
  rounded to whole seconds so it matches the token's `exp`.

## Consequences

- Tokens bound to an approver (`aud`) are refused: no approver identity reaches the forget use
  case, and an unbound token is what Ledger issues.
- A token minted by a Countersign service for the call `forget` with the same arguments and keys
  confirms a forget here. That is the point, and why the key ring must stay server-side.
- Spent rows are not purged by Ledger. They are small; delete rows past `expires_at` on any
  schedule, or let a Countersign service sharing the table do it.
- If the format moves to `ctsg2`, this adapter needs the change and the new vectors; the copied
  vectors file is what will fail first.
