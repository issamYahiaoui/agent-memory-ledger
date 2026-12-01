// Issues an API key: `pnpm keys:create <tenant-id> [name]`. Prints the key once; only its hash
// is stored.
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { IssueApiKey } from './application/auth-use-cases.js';

const [tenantId, name = 'cli'] = process.argv.slice(2);
if (tenantId === undefined) {
  console.error('usage: pnpm keys:create <tenant-id> [name]');
  process.exit(2);
}
// Only errors on the console, so the key is the only line on stdout.
Logger.overrideLogger(['error']);
const app = await NestFactory.createApplicationContext(AppModule);
try {
  const issued = await app.get(IssueApiKey).execute(tenantId, name);
  console.log(issued.apiKey);
} finally {
  await app.close();
}
