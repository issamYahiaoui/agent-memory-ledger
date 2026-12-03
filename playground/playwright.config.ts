import { defineConfig, devices } from '@playwright/test';

// Against the built site (`pnpm build`), or a deployed one with PLAYGROUND_URL.
const deployed = process.env['PLAYGROUND_URL'];

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  forbidOnly: process.env['CI'] !== undefined,
  retries: process.env['CI'] !== undefined ? 1 : 0,
  use: { baseURL: deployed ?? 'http://localhost:3003' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  ...(deployed === undefined && {
    webServer: { command: 'pnpm preview', url: 'http://localhost:3003', reuseExistingServer: true },
  }),
});
