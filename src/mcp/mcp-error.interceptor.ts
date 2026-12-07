import {
  HttpException,
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { catchError, type Observable } from 'rxjs';
import { LlmBudgetSpentError } from '../budget/domain/monthly-budget.js';
import { KNOWN_ERRORS, statusFor, type KnownError } from '../memories/api/memory-error.filter.js';
import { InvalidRecallSettingsError } from '../retrieval/domain/scoring.js';

/**
 * Typed domain errors become `HttpException`s on MCP calls, so the tool result the model reads
 * carries the real message instead of "Internal server error".
 */
@Injectable()
export class McpErrorInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      catchError((error: unknown) => {
        if (context.getType<string>() !== 'mcp') throw error;
        if (KNOWN_ERRORS.some((type) => error instanceof type)) {
          const known = error as KnownError;
          throw new HttpException(known.message, statusFor(known), { cause: error });
        }
        if (error instanceof InvalidRecallSettingsError) {
          throw new HttpException(error.message, 400, { cause: error });
        }
        if (error instanceof LlmBudgetSpentError) {
          throw new HttpException(error.message, 503, { cause: error });
        }
        throw error;
      }),
    );
  }
}
