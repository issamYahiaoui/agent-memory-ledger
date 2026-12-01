import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { TenantId } from '../../memories/domain/value-objects.js';

/** Marks a route that needs no API key (health checks). */
export const Public = Reflector.createDecorator<boolean>({ transform: () => true });

/** What the API key guard attaches to an authenticated request. */
export interface AuthenticatedRequest extends Request {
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
