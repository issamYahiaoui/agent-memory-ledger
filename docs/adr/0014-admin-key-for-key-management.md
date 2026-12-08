# 0014. A configured admin key for issuing, listing and revoking tenant keys

- Status: accepted
- Date: 2026-12-08

## Context

Tenant keys could only be issued with `pnpm keys:create`, which needs a shell next to the
database, and revoked by setting `api_keys.revoked_at` in SQL. A deployment behind a container
platform has neither at hand. Key management needs an HTTP surface, and that surface needs a
credential that is not a tenant key: a tenant must never be able to issue keys for another one.

## Decision

- `ADMIN_API_KEY`, in the same `lk_` format as tenant keys, opens three routes under
  `/admin/keys`: issue (`POST`), list (`GET`, optionally per tenant) and revoke
  (`POST /admin/keys/:id/revoke`). It is configured, not stored, and belongs to no tenant. Only
  its SHA-256 is kept in memory, and a presented key is compared in constant time.
- Routes are marked `@AdminOnly()` and checked by the same global guard as tenant routes, so a
  route cannot be added without a decision about who may call it. A tenant key on an admin route
  is recognised and answered with 403; a missing, malformed or unknown key with 401. The admin
  key on a tenant route is unknown, so 401: it reads no memories.
- Without `ADMIN_API_KEY` the admin routes refuse every request. The configuration refuses an
  admin key equal to `BOOTSTRAP_API_KEY`.
- Revoking sets `revoked_at` once; a second revoke returns the key unchanged. The guard looks the
  key up on every request, so a revoked key gets 401 on its next request, over HTTP and MCP.
- Responses never carry the hash. The plaintext appears once, in the response that issues it.

## Consequences

Keys can be rotated without database access: issue a new key, switch the caller, revoke the old
one. There is one admin key per deployment and no audit trail of admin actions beyond the
`created_at` and `revoked_at` columns; rotating the admin key means restarting with a new value.
The admin routes share the per-key rate limit with every other route.
