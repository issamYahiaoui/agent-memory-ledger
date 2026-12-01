import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthenticateApiKey } from '../application/auth-use-cases.js';
import { UnauthenticatedError } from '../application/ports.js';
import { Public, type AuthenticatedRequest } from './auth.decorators.js';

const BEARER = /^Bearer\s+(\S+)$/i;

/**
 * Global guard: every route except `@Public()` ones needs `Authorization: Bearer <key>`. The
 * key's tenant scopes everything the request reads or writes.
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authenticate: AuthenticateApiKey,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Undefined on routes without the decorator.
    const isPublic: boolean | undefined = this.reflector.getAllAndOverride(Public, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const presented = BEARER.exec(request.header('authorization') ?? '')?.[1];
    try {
      request.tenantId = await this.authenticate.execute(presented);
    } catch (error) {
      if (error instanceof UnauthenticatedError) {
        throw new UnauthorizedException(error.message);
      }
      throw error;
    }
    return true;
  }
}
