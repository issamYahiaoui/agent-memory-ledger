import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import type { Env } from '../config/env.js';
import { MemoriesModule } from '../memories/memories.module.js';
import { CryptoRandomSource, DrizzleApiKeyStore } from './adapters/drizzle-api-key.store.js';
import { AdminKeysController } from './api/admin-keys.controller.js';
import { ApiKeyGuard } from './api/api-key.guard.js';
import { KeyRateLimitGuard } from './api/key-rate-limit.guard.js';
import {
  AuthenticateAdmin,
  AuthenticateApiKey,
  IssueApiKey,
  ListApiKeys,
  RegisterApiKey,
  RevokeApiKey,
} from './application/auth-use-cases.js';
import { ApiKeyStore, RandomSource } from './application/ports.js';
import { BootstrapApiKey } from './bootstrap-key.js';
import { hashApiKey } from './domain/api-key.js';

/**
 * Bounded context `auth`: one or more API keys per tenant; the key decides the tenant, and each
 * key gets RATE_LIMIT_REQUESTS requests per RATE_LIMIT_WINDOW_SECONDS. The window is kept in
 * process memory, so it is per instance. `ADMIN_API_KEY` opens the key management routes.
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
  controllers: [AdminKeysController],
  providers: [
    IssueApiKey,
    RegisterApiKey,
    AuthenticateApiKey,
    ListApiKeys,
    RevokeApiKey,
    {
      provide: AuthenticateAdmin,
      inject: [ApiKeyStore, ConfigService],
      useFactory: (keys: ApiKeyStore, config: ConfigService<Env, true>) => {
        const adminKey = config.get('ADMIN_API_KEY', { infer: true });
        return new AuthenticateAdmin(keys, adminKey === undefined ? null : hashApiKey(adminKey));
      },
    },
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
