import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { McpExecutionContext } from '@nestjs/mcp';
import { AuthenticateAdmin, AuthenticateApiKey } from '../application/auth-use-cases.js';
import { ForbiddenError, UnauthenticatedError } from '../application/ports.js';
import { AdminOnly, Public, type AuthenticatedRequest } from './auth.decorators.js';

const BEARER = /^Bearer\s+(\S+)$/i;

/**
 * Global guard: every route except `@Public()` ones needs `Authorization: Bearer <key>`. The
 * key's tenant scopes everything the request reads or writes. `@AdminOnly()` routes take the
 * admin key instead, and refuse tenant keys with 403.
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authenticate: AuthenticateApiKey,
    private readonly authenticateAdmin: AuthenticateAdmin,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Undefined on routes without the decorator.
    const targets = [context.getHandler(), context.getClass()];
    const isPublic: boolean | undefined = this.reflector.getAllAndOverride(Public, targets);
    if (isPublic) {
      return true;
    }
    const isAdmin: boolean | undefined = this.reflector.getAllAndOverride(AdminOnly, targets);
    if (isAdmin) {
      await this.checkAdmin(context);
      return true;
    }
    const request = requestOf(context);
    if (request === undefined) {
      throw new UnauthorizedException('A valid API key is required');
    }
    if (request.tenantId !== undefined) {
      // Already authenticated: the MCP endpoint's route, then each tool call on that request.
      return true;
    }
    try {
      request.tenantId = await this.authenticate.execute(bearerKey(request));
    } catch (error) {
      throw toHttpError(error);
    }
    return true;
  }

  /** Admin routes are plain HTTP; no tenant is attached, so tenant routes stay unreachable. */
  private async checkAdmin(context: ExecutionContext): Promise<void> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    try {
      await this.authenticateAdmin.execute(bearerKey(request));
    } catch (error) {
      throw toHttpError(error);
    }
  }
}

function bearerKey(request: AuthenticatedRequest): string | undefined {
  const header = request.headers.authorization;
  return BEARER.exec(typeof header === 'string' ? header : '')?.[1];
}

function toHttpError(error: unknown): unknown {
  if (error instanceof UnauthenticatedError) return new UnauthorizedException(error.message);
  if (error instanceof ForbiddenError) return new ForbiddenException(error.message);
  return error;
}

/**
 * The HTTP request behind a route or an MCP call. Over MCP it is the platform request (or a plain
 * `{ headers }` object for the in-memory test client); over stdio there is none.
 */
function requestOf(context: ExecutionContext): AuthenticatedRequest | undefined {
  if (context.getType<string>() === 'mcp') {
    return McpExecutionContext.create(context).getRequest<AuthenticatedRequest>();
  }
  return context.switchToHttp().getRequest<AuthenticatedRequest>();
}
