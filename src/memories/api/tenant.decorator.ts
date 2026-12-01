import { BadRequestException, createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

export const TENANT_HEADER = 'x-tenant-id';

/**
 * The calling tenant. Until per-tenant API keys land (roadmap M3) the tenant is taken from the
 * `x-tenant-id` header, which is trusted as given: do not expose this service publicly before M3.
 */
export const CurrentTenant = createParamDecorator((_: unknown, ctx: ExecutionContext): string => {
  const value = ctx.switchToHttp().getRequest<Request>().header(TENANT_HEADER);
  if (value === undefined || value.length === 0) {
    throw new BadRequestException(`The ${TENANT_HEADER} header is required`);
  }
  return value;
});
