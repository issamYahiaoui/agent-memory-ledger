# 0006. Per-tenant API keys, hashed, checked by a global guard

- Status: accepted
- Date: 2026-12-01

## Context

Until M3 the tenant came from an `x-tenant-id` header taken on trust. Every table is already
partitioned by `tenant_id`; what was missing is a credential that decides the tenant. End-user
auth is out of scope: callers are services (agents, the inspector), one or more per tenant.

## Decision

- An `auth` bounded context. A key is `lk_` followed by 32 random bytes in base64url. Only its
  SHA-256 is stored (`api_keys.key_hash`, unique); a fast hash is enough because the key has 256
  bits of entropy, so there is nothing to brute-force. A revoked key has `revoked_at` set.
- A global Nest guard (`APP_GUARD`) reads `Authorization: Bearer <key>`, resolves the tenant and
  attaches it to the request. `@CurrentTenant()` reads it from there; `@Public()` opts a route out
  (only `/health`). A route cannot forget to authenticate.
- Keys are issued by `pnpm keys:create <tenant>` (prints the key once). `BOOTSTRAP_API_KEY`
  registers one configured key at startup, idempotently, so `docker compose up` and a demo
  deployment work without a manual step.

## Consequences

Tenant isolation now rests on the key, and is covered end to end in
`test/tenant-isolation.e2e-spec.ts`. Issuing and revoking keys over HTTP came later, behind a
separate admin key ([ADR 0014](0014-admin-key-for-key-management.md)). The compose file carries a fixed local key that
must never be used for a deployment.
