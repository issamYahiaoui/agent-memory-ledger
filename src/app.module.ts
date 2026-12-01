import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { envSchema } from './config/env.js';
import { HealthController } from './health.controller.js';
import { MemoriesModule } from './memories/memories.module.js';
import { SharedModule } from './shared/shared.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema }),
    SharedModule,
    MemoriesModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
