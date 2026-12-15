import { randomBytes } from 'node:crypto';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import type { Env } from '../config/env.js';
import { DrizzleMemoryRepository } from './adapters/drizzle-memory.repository.js';
import { CountersignForgetConfirmation } from './adapters/countersign/countersign-forget.confirmation.js';
import { CountersignKeyRing } from './adapters/countersign/key-ring.js';
import {
  DrizzleSpentTokenStore,
  SpentTokenStore,
} from './adapters/countersign/spent-token.store.js';
import { HmacForgetConfirmation } from './adapters/hmac-forget.confirmation.js';
import { RandomUuidGenerator, SystemClock } from './adapters/system-clock.js';
import { MemoriesController } from './api/memories.controller.js';
import { MemoryErrorFilter } from './api/memory-error.filter.js';
import { SubjectsController } from './api/subjects.controller.js';
import {
  AddMemory,
  GetMemory,
  GetMemoryHistory,
  ListMemories,
  ListSubjects,
} from './application/memory-use-cases.js';
import { ForgetMemory } from './application/forget-memory.js';
import { Clock, ForgetConfirmation, IdGenerator, MemoryRepository } from './application/ports.js';

/** Bounded context `memories`: the aggregate, its ledger and the read projection. */
@Module({
  controllers: [MemoriesController, SubjectsController],
  providers: [
    AddMemory,
    GetMemory,
    ListMemories,
    GetMemoryHistory,
    ListSubjects,
    ForgetMemory,
    {
      provide: ForgetConfirmation,
      inject: [ConfigService, SpentTokenStore],
      useFactory: (config: ConfigService<Env, true>, spent: SpentTokenStore) => {
        const keys = config.get('COUNTERSIGN_KEYS', { infer: true });
        if (config.get('FORGET_CONFIRMATION', { infer: true }) === 'countersign' && keys) {
          return new CountersignForgetConfirmation(CountersignKeyRing.fromJson(keys), spent);
        }
        const secret = config.get('FORGET_CONFIRMATION_SECRET', { infer: true });
        return new HmacForgetConfirmation(
          secret === undefined ? randomBytes(32) : Buffer.from(secret, 'utf8'),
        );
      },
    },
    { provide: SpentTokenStore, useClass: DrizzleSpentTokenStore },
    { provide: MemoryRepository, useClass: DrizzleMemoryRepository },
    { provide: Clock, useClass: SystemClock },
    { provide: IdGenerator, useClass: RandomUuidGenerator },
    { provide: APP_FILTER, useClass: MemoryErrorFilter },
  ],
  exports: [MemoryRepository, Clock, IdGenerator, AddMemory, GetMemory, ForgetMemory],
})
export class MemoriesModule {}
