# 0012. A browser playground that runs the service's own code on PGlite

- Status: accepted
- Date: 2026-12-03

## Context

Trying Ledger meant cloning it and running Docker. A hosted demo of the API needs a Postgres
database and keys, and a shared demo database would show every visitor what others typed. A
playground that reimplements the policy in the page would show behaviour the service does not
have.

## Decision

- `playground/` is a static site (Vite, React, Tailwind) deployed on Workers static assets by the
  Deploy workflow. It has no server code: everything runs in the visitor's tab and nothing is sent
  or stored.
- It bundles the service's own `domain`, `application` and Drizzle adapters from `src/`, and wires
  them by hand in `playground/src/ledger/playground-ledger.ts` onto
  [PGlite](https://pglite.dev) (Postgres compiled to WebAssembly) with its pgvector extension. The
  schema comes from applying the same `drizzle/*.sql` migrations, triggers included, so recall is
  the same `<=>` query the API runs.
- To make that possible, the Drizzle adapters depend on `SqlDatabase`
  (`src/shared/database/sql-database.ts`), an abstract handle with only the Drizzle query API.
  The service provides it over a node-postgres pool (`Database`); the playground over PGlite. The
  ID generator uses Web Crypto, which Node 22 and browsers share.
- What cannot run in a browser is replaced and the page says so: the heuristic extractor instead of
  an LLM, the hashing embedder instead of an embedding model, and a per-tab forget confirmation
  (random tokens remembered in memory) instead of HMAC tokens, which need a server-side secret.
- The same composition root is tested in Node (`playground/src/ledger/playground-ledger.spec.ts`),
  and Playwright drives the built site on desktop and phone in CI and against the live URL after
  each deploy.

## Consequences

- The page downloads about 6 MB compressed (mostly the Postgres WebAssembly and data) before the first
  result, and starts in about three seconds on a desktop.
- The `@nestjs/common` decorators on use cases and adapters are bundled too; they only record
  metadata and are inert without a Nest container.
- A change to the policy, scoring or schema reaches the playground on the next release with no
  separate code to update; a change that adds a Node-only dependency to those layers breaks the
  playground build, which CI catches.
