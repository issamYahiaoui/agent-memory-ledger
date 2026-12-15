# 0008. MCP tools on the same use cases, and a two-step forget

- Status: accepted
- Date: 2026-12-01

## Context

Agents reach Ledger through MCP (`remember`, `recall`, `forget`). `forget` erases content, and an
agent can call it by mistake or be talked into it. The series has a library for this
(`agent-tool-confirm`); repos must work alone, so it can only be an optional adapter.

## Decision

- **`@nestjs/mcp`** serves the tools over Streamable HTTP at `/mcp`, statelessly, from the same
  Nest application. The tools are thin adapters to the use cases the HTTP API uses; nothing is
  duplicated. `remember` goes through the write policy (a duplicate is rejected with a reason),
  not straight to storage.
- **Authentication** is the API key guard of ADR 0006, which runs for the `/mcp` route and again
  for each tool call (it reads the request behind the MCP context). The module's OAuth option is
  not used: callers hold API keys, not tokens from an authorization server.
- **Typed errors** become `HttpException`s in an MCP interceptor, so the model reads "the
  confirmation token is invalid…" rather than "Internal server error".
- **Forget takes two calls.** Without a token it returns a preview and a token; with the token it
  forgets. The `ForgetConfirmation` port's default adapter signs
  `(tenant, memory, version, expiry)` with HMAC-SHA256 (5-minute expiry). Binding the version
  means a memory that changed after the preview cannot be forgotten with that token. HTTP and MCP
  share the flow. `agent-tool-confirm` can replace the adapter without touching the use case.
- **A typed client** (`packages/client`) validates every response with Zod and is exercised
  against the real API in `test/client.e2e-spec.ts`, so drift between server and client fails CI.

## Consequences

Without `FORGET_CONFIRMATION_SECRET` the secret is random per process: tokens do not survive a
restart and are not valid on another instance. Set it when running more than one instance.

`FORGET_CONFIRMATION=countersign` swaps in single-use Countersign tokens
([ADR 0018](0018-countersign-forget-tokens.md)).
