import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module.js';
import { envSchema } from './config/env.js';
import { ExtractionModule } from './extraction/extraction.module.js';
import { HealthController } from './health.controller.js';
import { LedgerMcpModule } from './mcp/mcp.module.js';
import { MemoriesModule } from './memories/memories.module.js';
import { PolicyModule } from './policy/policy.module.js';
import { RetrievalModule } from './retrieval/retrieval.module.js';
import { LlmModule } from './shared/llm/llm.module.js';
import { SharedModule } from './shared/shared.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema }),
    SharedModule,
    LlmModule,
    AuthModule,
    MemoriesModule,
    PolicyModule,
    ExtractionModule,
    RetrievalModule,
    LedgerMcpModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
