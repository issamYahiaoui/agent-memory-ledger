import { Injectable, type ExecutionContext } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { hashApiKey, MalformedApiKeyError } from '../domain/api-key.js';

const BEARER = /^Bearer\s+(\S+)$/i;

/**
 * Global rate limit per API key: every request made with one key, on every route, counts against
 * the same window. A request without a well-formed key is counted against its client address.
 * MCP tool calls are not counted again: the HTTP request that carries them already was.
 */
@Injectable()
export class KeyRateLimitGuard extends ThrottlerGuard {
  protected override shouldSkip(context: ExecutionContext): Promise<boolean> {
    return Promise.resolve(context.getType<string>() !== 'http');
  }

  protected override getTracker(req: Record<string, unknown>): Promise<string> {
    return Promise.resolve(rateLimitTracker(req));
  }

  protected override generateKey(_: ExecutionContext, tracker: string, name: string): string {
    // The default key includes the route; one window across all routes is what a key gets.
    return `${name}:${tracker}`;
  }
}

/** `key:<sha256 of the key>` for a well-formed bearer key, else `ip:<address>`. */
export function rateLimitTracker(req: Record<string, unknown>): string {
  const headers = req['headers'] as Record<string, unknown> | undefined;
  const header = headers?.['authorization'];
  const presented = BEARER.exec(typeof header === 'string' ? header : '')?.[1];
  if (presented !== undefined) {
    try {
      return `key:${hashApiKey(presented)}`;
    } catch (error) {
      if (!(error instanceof MalformedApiKeyError)) throw error;
    }
  }
  const ip = req['ip'];
  return `ip:${typeof ip === 'string' ? ip : 'unknown'}`;
}
