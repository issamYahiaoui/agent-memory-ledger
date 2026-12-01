import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { DrizzleMemoryRepository } from './adapters/drizzle-memory.repository.js';
import { RandomUuidGenerator, SystemClock } from './adapters/system-clock.js';
import { MemoriesController } from './api/memories.controller.js';
import { MemoryErrorFilter } from './api/memory-error.filter.js';
import {
  AddMemory,
  GetMemory,
  GetMemoryHistory,
  ListMemories,
} from './application/memory-use-cases.js';
import { Clock, IdGenerator, MemoryRepository } from './application/ports.js';

/** Bounded context `memories`: the aggregate, its ledger and the read projection. */
@Module({
  controllers: [MemoriesController],
  providers: [
    AddMemory,
    GetMemory,
    ListMemories,
    GetMemoryHistory,
    { provide: MemoryRepository, useClass: DrizzleMemoryRepository },
    { provide: Clock, useClass: SystemClock },
    { provide: IdGenerator, useClass: RandomUuidGenerator },
    { provide: APP_FILTER, useClass: MemoryErrorFilter },
  ],
  exports: [MemoryRepository, Clock, IdGenerator],
})
export class MemoriesModule {}
