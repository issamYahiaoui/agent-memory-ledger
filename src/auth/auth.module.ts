import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import type { Env } from '../config/env.js';
import { MemoriesModule } from '../memories/memories.module.js';
import { CryptoRandomSource, DrizzleApiKeyStore } from './adapters/drizzle-api-key.store.js';
import { ApiKeyGuard } from './api/api-key.guard.js';
import { KeyRateLimitGuard } from './api/key-rate-limit.guard.js';
import { AuthenticateApiKey, IssueApiKey, RegisterApiKey } from './application/auth-use-cases.js';
import { ApiKeyStore, RandomSource } from './application/ports.js';
import { BootstrapApiKey } from './bootstrap-key.js';

/**
 * Bounded context `auth`: one or more API keys per tenant; the key decides the tenant, and each
 * key gets RATE_LIMIT_REQUESTS requests per RATE_LIMIT_WINDOW_SECONDS. The window is kept in
 * process memory, so it is per instance.
 */
@Module({
  imports: [
    MemoriesModule,
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => [
        {
          limit: config.get('RATE_LIMIT_REQUESTS', { infer: true }),
          ttl: config.get('RATE_LIMIT_WINDOW_SECONDS', { infer: true }) * 1000,
        },
      ],
    }),
  ],
  providers: [
    IssueApiKey,
    RegisterApiKey,
    AuthenticateApiKey,
    BootstrapApiKey,
    { provide: ApiKeyStore, useClass: DrizzleApiKeyStore },
    { provide: RandomSource, useClass: CryptoRandomSource },
    // Counted before authentication, so a flood is refused without a database lookup per request.
    { provide: APP_GUARD, useClass: KeyRateLimitGuard },
    { provide: APP_GUARD, useClass: ApiKeyGuard },
  ],
  exports: [IssueApiKey, AuthenticateApiKey],
})
export class AuthModule {}
