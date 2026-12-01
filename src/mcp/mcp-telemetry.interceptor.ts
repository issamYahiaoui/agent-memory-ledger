import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { McpExecutionContext } from '@nestjs/mcp';
import { from, lastValueFrom, type Observable } from 'rxjs';
import { traceTool } from '../telemetry/metrics.js';

/** Wraps every MCP tool call in an `execute_tool {name}` span with its duration and errors. */
@Injectable()
export class McpTelemetryInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType<string>() !== 'mcp') return next.handle();
    const mcp = McpExecutionContext.create(context);
    const name = mcp.getName();
    if (mcp.getKind() !== 'tool' || name === undefined) return next.handle();
    return from(traceTool(name, () => lastValueFrom(next.handle())));
  }
}
