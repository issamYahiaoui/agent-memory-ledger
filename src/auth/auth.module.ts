import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { MemoriesModule } from '../memories/memories.module.js';
import { CryptoRandomSource, DrizzleApiKeyStore } from './adapters/drizzle-api-key.store.js';
import { ApiKeyGuard } from './api/api-key.guard.js';
import { AuthenticateApiKey, IssueApiKey, RegisterApiKey } from './application/auth-use-cases.js';
import { ApiKeyStore, RandomSource } from './application/ports.js';
import { BootstrapApiKey } from './bootstrap-key.js';

/** Bounded context `auth`: one or more API keys per tenant; the key decides the tenant. */
@Module({
  imports: [MemoriesModule],
  providers: [
    IssueApiKey,
    RegisterApiKey,
    AuthenticateApiKey,
    BootstrapApiKey,
    { provide: ApiKeyStore, useClass: DrizzleApiKeyStore },
    { provide: RandomSource, useClass: CryptoRandomSource },
    { provide: APP_GUARD, useClass: ApiKeyGuard },
  ],
  exports: [IssueApiKey, AuthenticateApiKey],
})
export class AuthModule {}
