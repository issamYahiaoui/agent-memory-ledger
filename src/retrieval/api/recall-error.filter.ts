import { Catch, HttpStatus, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';
import { InvalidRecallSettingsError } from '../domain/scoring.js';

/** Weights that cannot rank anything (all zero) are a client error. */
@Catch(InvalidRecallSettingsError)
export class RecallErrorFilter implements ExceptionFilter<InvalidRecallSettingsError> {
  catch(error: InvalidRecallSettingsError, host: ArgumentsHost): void {
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(HttpStatus.BAD_REQUEST)
      .json({ statusCode: HttpStatus.BAD_REQUEST, error: error.code, message: error.message });
  }
}
