import { readFileSync } from 'node:fs';
import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { McpModule } from '@nestjs/mcp';
import { MemoriesModule } from '../memories/memories.module.js';
import { PolicyModule } from '../policy/policy.module.js';
import { RetrievalModule } from '../retrieval/retrieval.module.js';
import { LedgerTools } from './ledger.tools.js';
import { McpErrorInterceptor } from './mcp-error.interceptor.js';
import { McpTelemetryInterceptor } from './mcp-telemetry.interceptor.js';

const { version } = JSON.parse(
  readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
) as { version: string };

export const MCP_INSTRUCTIONS = `Ledger is a long-term memory with an audit trail.
Call recall before answering questions about a user; call remember for durable facts the user states.
Every write is decided by a policy and recorded with a reason; every recall result explains its score.
forget is destructive and takes two calls: the first returns a confirmation token.`;

/**
 * Bounded context `mcp`: `remember`, `recall` and `forget` over Streamable HTTP at `/mcp`, behind
 * the same API key guard as the HTTP API.
 */
@Module({
  imports: [
    McpModule.forRoot({
      name: 'agent-memory-ledger',
      title: 'Ledger',
      version,
      instructions: MCP_INSTRUCTIONS,
    }),
    MemoriesModule,
    PolicyModule,
    RetrievalModule,
  ],
  providers: [
    LedgerTools,
    // Registered in this order, the telemetry interceptor wraps the error mapping and sees the
    // error the client gets.
    { provide: APP_INTERCEPTOR, useClass: McpTelemetryInterceptor },
    { provide: APP_INTERCEPTOR, useClass: McpErrorInterceptor },
  ],
})
export class LedgerMcpModule {}
