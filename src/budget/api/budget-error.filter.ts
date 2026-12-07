import { Catch, HttpStatus, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import type { Response } from 'express';
import { LlmBudgetSpentError } from '../domain/monthly-budget.js';

/** A spent monthly budget is a temporary refusal of the service, not a client error. */
@Catch(LlmBudgetSpentError)
export class BudgetErrorFilter implements ExceptionFilter<LlmBudgetSpentError> {
  catch(error: LlmBudgetSpentError, host: ArgumentsHost): void {
    host.switchToHttp().getResponse<Response>().status(HttpStatus.SERVICE_UNAVAILABLE).json({
      statusCode: HttpStatus.SERVICE_UNAVAILABLE,
      error: error.code,
      message: error.message,
    });
  }
}
