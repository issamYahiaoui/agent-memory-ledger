import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { TenantId } from '../../memories/domain/value-objects.js';

/** Marks a route that needs no API key (health checks). */
export const Public = Reflector.createDecorator<boolean>({ transform: () => true });

/** Marks a route that needs the admin key instead of a tenant key (key management). */
export const AdminOnly = Reflector.createDecorator<boolean>({ transform: () => true });

/** What the API key guard reads from a request, and the tenant it attaches once authenticated. */
export interface AuthenticatedRequest {
  headers: Request['headers'];
  tenantId?: TenantId;
}

/** The tenant that owns the API key the request was made with. */
export const CurrentTenant = createParamDecorator((_: unknown, ctx: ExecutionContext): TenantId => {
  const tenantId = ctx.switchToHttp().getRequest<AuthenticatedRequest>().tenantId;
  if (tenantId === undefined) {
    // Only reachable if a route is both @Public() and asks for a tenant: a programming error.
    throw new Error('CurrentTenant used on a route without API key authentication');
  }
  return tenantId;
});

/** The tenant of an MCP tool call, attached to its request by the API key guard. */
export function mcpTenant(request: AuthenticatedRequest | undefined): TenantId {
  if (request?.tenantId === undefined) {
    throw new Error('MCP call without API key authentication');
  }
  return request.tenantId;
}
