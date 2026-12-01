import { defineConfig, devices } from '@playwright/test';

/**
 * The inspector's end-to-end happy path. Starts the API (built at the repo root, migrated
 * database from DATABASE_URL) and the built inspector, both on the bootstrap key.
 */
const apiKey = 'lk_local-development-key-for-compose-only-0000';

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  use: { baseURL: 'http://localhost:3001', ...devices['Desktop Chrome'] },
  webServer: [
    {
      command: 'node dist/main.js',
      cwd: '..',
      url: 'http://localhost:3000/health',
      env: { BOOTSTRAP_API_KEY: apiKey, PORT: '3000' },
      reuseExistingServer: !process.env['CI'],
    },
    {
      command: 'node .next/standalone/web/server.js',
      url: 'http://localhost:3001/memories',
      env: { LEDGER_API_URL: 'http://localhost:3000', LEDGER_API_KEY: apiKey, PORT: '3001' },
      reuseExistingServer: !process.env['CI'],
    },
  ],
});
