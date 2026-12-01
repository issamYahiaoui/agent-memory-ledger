import { Catch, HttpStatus, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';
import {
  ConcurrentWriteError,
  InvalidConfirmationError,
  MemoryNotFoundError,
} from '../application/ports.js';
import {
  InvalidMemoryValueError,
  MemoryDomainError,
  MemoryNotActiveError,
} from '../domain/errors.js';

export type KnownError =
  MemoryDomainError | MemoryNotFoundError | ConcurrentWriteError | InvalidConfirmationError;

/** Maps typed domain and application errors to HTTP responses at the boundary. */
export const KNOWN_ERRORS = [
  MemoryDomainError,
  MemoryNotFoundError,
  ConcurrentWriteError,
  InvalidConfirmationError,
] as const;

@Catch(...KNOWN_ERRORS)
export class MemoryErrorFilter implements ExceptionFilter<KnownError> {
  catch(error: KnownError, host: ArgumentsHost): void {
    // MCP calls map these errors in their own interceptor before any filter sees them.
    const status = statusFor(error);
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(status)
      .json({ statusCode: status, error: error.code, message: error.message });
  }
}

/** The HTTP status for a typed memory error; MCP tool results reuse it for their message. */
export function statusFor(error: KnownError): HttpStatus {
  if (error instanceof MemoryNotFoundError) return HttpStatus.NOT_FOUND;
  if (error instanceof InvalidMemoryValueError) return HttpStatus.BAD_REQUEST;
  if (error instanceof InvalidConfirmationError) return HttpStatus.FORBIDDEN;
  if (error instanceof ConcurrentWriteError || error instanceof MemoryNotActiveError) {
    return HttpStatus.CONFLICT;
  }
  return HttpStatus.UNPROCESSABLE_ENTITY;
}
