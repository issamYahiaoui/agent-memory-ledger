import { LedgerClient } from '@agent-memory-ledger/client';
import { expect, test } from '@playwright/test';

const subject = `e2e-${Date.now().toString()}`;

test.beforeAll(async () => {
  const ledger = new LedgerClient({
    baseUrl: 'http://localhost:3000',
    apiKey: 'lk_local-development-key-for-compose-only-0000',
  });
  await ledger.ingestConversation(subject, [
    { role: 'user', content: 'I like green tea in the morning.' },
    { role: 'user', content: 'I like green tea in the morning.' },
  ]);
});

test('memories, decision ledger and recall playground', async ({ page }) => {
  await page.goto(`/memories?subject=${subject}`);
  await expect(page.getByRole('heading', { name: `Memories about ${subject}` })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'I like green tea in the morning' })).toBeVisible();

  await page.goto(`/decisions?subject=${subject}`);
  await expect(page.getByText('add', { exact: true })).toBeVisible();
  await expect(page.getByText('reject', { exact: true })).toBeVisible();
  await expect(page.getByText(/duplicate of memory/)).toBeVisible();

  await page.goto('/recall');
  await page.getByLabel('Subject').selectOption(subject);
  await page.getByLabel('Query').fill('green tea');
  await page.getByRole('button', { name: 'Recall' }).click();
  const result = page.locator('[aria-live=polite]');
  await expect(result.getByText('I like green tea in the morning')).toBeVisible();
  await expect(result.getByRole('img', { name: /^score / })).toBeVisible();
});
