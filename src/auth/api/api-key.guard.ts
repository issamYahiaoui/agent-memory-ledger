import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { McpExecutionContext } from '@nestjs/mcp';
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
    const request = requestOf(context);
    if (request === undefined) {
      throw new UnauthorizedException('A valid API key is required');
    }
    if (request.tenantId !== undefined) {
      // Already authenticated: the MCP endpoint's route, then each tool call on that request.
      return true;
    }
    const header = request.headers.authorization;
    const presented = BEARER.exec(typeof header === 'string' ? header : '')?.[1];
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
