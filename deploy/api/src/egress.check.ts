// Why the API reaches Neon directly instead of through Hyperdrive (docs/adr/0010).
//
// Hyperdrive is a Worker binding: a Worker gets a connection string or a socket from it. The
// API's Postgres client runs inside the container, so its TCP connections would have to be
// handed to the Worker. The stable runtime only intercepts a container's outbound HTTP and
// HTTPS; TCP interception exists only in the experimental runtime, which cannot be deployed.
// An HTTP bridge per query is not an option either: the write path runs interactive
// transactions (an optimistic version check, then the ledger insert, on one connection).
//
// This file only typechecks. When TCP interception reaches the stable types, the last line no
// longer compiles, `pnpm typecheck` fails, and the decision in ADR 0010 is due for another look.

type ContainerCan<Method extends string> = Method extends keyof Container ? true : false;

// Stable: HTTP and HTTPS can be routed to Worker code.
export const interceptsHttp: ContainerCan<'interceptOutboundHttp'> = true;
export const interceptsHttps: ContainerCan<'interceptOutboundHttps'> = true;
// Not stable: no TCP interception, so Postgres cannot be routed to Hyperdrive.
export const interceptsTcp: ContainerCan<'interceptOutboundTcp'> = false;
