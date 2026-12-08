import { Catch, HttpStatus, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';
import { ApiKeyNotFoundError } from '../application/ports.js';

/** Maps a revoke of an unknown key id to 404, in the API's error shape. */
@Catch(ApiKeyNotFoundError)
export class AuthErrorFilter implements ExceptionFilter<ApiKeyNotFoundError> {
  catch(error: ApiKeyNotFoundError, host: ArgumentsHost): void {
    const status = HttpStatus.NOT_FOUND;
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(status)
      .json({ statusCode: status, error: error.code, message: error.message });
  }
}
