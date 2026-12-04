# 0010. Cloudflare Containers for the API, OpenNext for the inspector, Neon without Hyperdrive

- Status: accepted
- Date: 2026-12-01, Hyperdrive section added 2026-12-04

## Context

The target: NestJS services in Cloudflare Containers, the Next.js UI on Workers through
OpenNext, Postgres on Neon through Hyperdrive, deployed only by CI after a release, with a smoke
test, and skipped with a notice when the secrets are missing. The Cloudflare and OpenNext docs
sites were not reachable when this was written; the configuration follows the
READMEs, templates and JSON schema shipped in `@cloudflare/containers` 0.3.7,
`@opennextjs/cloudflare` 1.20.19 and `wrangler` 4.170.0, and was checked with
`wrangler deploy --dry-run` for both Workers.

## Decision

- **API:** `deploy/api` is a Worker whose only job is to forward requests to one `LedgerApi`
  container (a Durable Object from `@cloudflare/containers`) built from the repository's
  Dockerfile, `basic` instance type, sleeping after 10 minutes idle. The container gets
  `DATABASE_URL`, the demo `BOOTSTRAP_API_KEY` and `FORGET_CONFIRMATION_SECRET` from Worker
  secrets, and no LLM key: the public demo runs on the heuristic extractor and the hashing
  embedder and spends no tokens.
- **Inspector:** `web/` builds with `opennextjs-cloudflare` without an incremental cache (every
  page is dynamic), so no R2 bucket is needed. `LEDGER_API_URL` is a deploy-time var and
  `LEDGER_API_KEY` a secret.
- **Database:** Neon Postgres with pgvector, reached **directly** with its connection string
  over TLS. Hyperdrive was considered and is not used; see "Why not Hyperdrive" below.
- **Workflow:** `.github/workflows/deploy.yml` runs after the Release workflow succeeds on `main`:
  migrate Neon, deploy both Workers, set their secrets, then smoke-test `/health`, an
  authenticated recall, a 401 without a key, and the inspector page. A failure fails the job and
  adds a warning to the release notes.

## Why not Hyperdrive

Hyperdrive would pool connections near the database and cut connection setup from each cold
start. It was checked on 2026-12-04 against `@cloudflare/containers` 0.3.7, workerd 1.20261129.1
and `@cloudflare/workers-types` 5.20261129.1:

- Hyperdrive is a **Worker binding**: Worker code gets a connection string or a socket
  (`env.HYPERDRIVE.connect()`). The API's Postgres client runs inside the container, which has
  no bindings.
- To hand the container's connections to the Worker, the Worker would have to intercept the
  container's outbound **TCP**. The stable runtime intercepts only outbound HTTP and HTTPS
  (`interceptOutboundHttp`, `interceptOutboundHttps`, `interceptAllOutboundHttp`);
  `interceptOutboundTcp` exists only in the experimental runtime, which cannot be deployed.
  `deploy/api/src/egress.check.ts` asserts this at type level: it passes against the stable
  types and fails against the experimental ones, so `pnpm typecheck` fails the day TCP
  interception becomes stable, and this decision is due again.
- An HTTP bridge (the container sends each query to Worker code, which runs it through
  Hyperdrive) would break the write path. A memory write is one interactive transaction: an
  update guarded by the expected version, a check of its row count, then the ledger insert. Each
  bridged query would run on its own pooled connection, so the version check and the insert
  would no longer be atomic.

Revisit when TCP egress interception is stable, or if the API moves out of the container into a
Worker.

## Consequences

Secrets needed in the repository: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`,
`NEON_DATABASE_URL`, `LEDGER_DEMO_API_KEY` (`lk_` + 43 base64url characters) and
`FORGET_CONFIRMATION_SECRET` (32+ characters). The live URLs are printed in the job summary.
The first request after the container sleeps is slow (cold start).
