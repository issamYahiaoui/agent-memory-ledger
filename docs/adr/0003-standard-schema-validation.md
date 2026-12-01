# 0003. Validate input with Zod through Nest's Standard Schema support

- Status: accepted
- Date: 2026-12-01

## Context

NestJS 12 adds a `schema` option to `@Body()`, `@Query()` and `@Param()` and a built-in
`StandardSchemaValidationPipe`; `@nestjs/config` 12 validates the environment with any Standard
Schema library. The `class-validator` route needs DTO classes that duplicate the domain rules.

## Decision

Zod 4 schemas validate HTTP input (`src/memories/api/memory.dto.ts`) and the environment
(`src/config/env.ts`). The API layer checks shape only; the domain value objects own the business
rules (identifier format, content length, importance range) and raise typed errors that an
exception filter maps to HTTP status codes.

## Consequences

One validation library across config and transport, no DTO classes. A rule can surface either as
a schema error or a domain error, but both become HTTP 400.
