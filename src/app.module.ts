import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { envSchema } from './config/env.js';
import { ExtractionModule } from './extraction/extraction.module.js';
import { HealthController } from './health.controller.js';
import { MemoriesModule } from './memories/memories.module.js';
import { PolicyModule } from './policy/policy.module.js';
import { SharedModule } from './shared/shared.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema }),
    SharedModule,
    MemoriesModule,
    PolicyModule,
    ExtractionModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
