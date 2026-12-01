import { Catch, HttpStatus, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';
import { ConcurrentWriteError, MemoryNotFoundError } from '../application/ports.js';
import {
  InvalidMemoryValueError,
  MemoryDomainError,
  MemoryNotActiveError,
} from '../domain/errors.js';

type KnownError = MemoryDomainError | MemoryNotFoundError | ConcurrentWriteError;

/** Maps typed domain and application errors to HTTP responses at the boundary. */
@Catch(MemoryDomainError, MemoryNotFoundError, ConcurrentWriteError)
export class MemoryErrorFilter implements ExceptionFilter<KnownError> {
  catch(error: KnownError, host: ArgumentsHost): void {
    const status = statusFor(error);
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(status)
      .json({ statusCode: status, error: error.code, message: error.message });
  }
}

function statusFor(error: KnownError): HttpStatus {
  if (error instanceof MemoryNotFoundError) return HttpStatus.NOT_FOUND;
  if (error instanceof InvalidMemoryValueError) return HttpStatus.BAD_REQUEST;
  if (error instanceof ConcurrentWriteError || error instanceof MemoryNotActiveError) {
    return HttpStatus.CONFLICT;
  }
  return HttpStatus.UNPROCESSABLE_ENTITY;
}
