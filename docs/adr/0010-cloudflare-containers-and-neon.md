# 0010. Cloudflare Containers for the API, OpenNext for the inspector, Neon without Hyperdrive

- Status: accepted
- Date: 2026-12-01

## Context

Standards 4.12: NestJS services in Cloudflare Containers, the Next.js UI on Workers through
OpenNext, Postgres on Neon through Hyperdrive, deployed only by CI after a release, with a smoke
test, and skipped with a notice when the secrets are missing. The Cloudflare and OpenNext docs
sites were not reachable from the session that wrote this; the configuration follows the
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
- **Database:** Neon Postgres with pgvector, reached **directly** with its connection string.
  Hyperdrive is a Worker binding; the API's Postgres client runs inside the container, not in the
  Worker, so it cannot use the binding as it stands. This deviates from 4.12 and is in the
  backlog.
- **Workflow:** `.github/workflows/deploy.yml` runs after the Release workflow succeeds on `main`:
  migrate Neon, deploy both Workers, set their secrets, then smoke-test `/health`, an
  authenticated recall, a 401 without a key, and the inspector page. A failure fails the job and
  adds a warning to the release notes.

## Consequences

Secrets needed in the repository: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`,
`NEON_DATABASE_URL`, `LEDGER_DEMO_API_KEY` (`lk_` + 43 base64url characters) and
`FORGET_CONFIRMATION_SECRET` (32+ characters). The live URLs are printed in the job summary.
The first request after the container sleeps is slow (cold start).
