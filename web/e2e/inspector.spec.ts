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

  const memories = page.getByRole('table');
  await page.getByRole('searchbox', { name: 'Filter memories' }).fill('no such memory');
  await expect(memories.locator('tbody tr')).toHaveCount(0);

  await page.goto(`/decisions?subject=${subject}`);
  await expect(page.getByText('add', { exact: true })).toBeVisible();
  await expect(page.getByText('reject', { exact: true })).toBeVisible();
  // The reason line; the same text also sits in the folded event below it.
  await expect(page.getByText(/duplicate of memory/).first()).toBeVisible();
  const added = page.locator('li', { hasText: 'no stored memory' }).first();
  await added.getByText('The recorded event').click();
  await expect(added.getByRole('group', { name: 'JSON' })).toContainText('"add"');

  await page.goto('/recall');
  await page.getByLabel('Subject').selectOption(subject);
  await page.getByLabel('Query').fill('green tea');
  await page.getByRole('button', { name: 'Recall' }).click();
  const result = page.locator('[aria-live=polite]');
  await expect(result.getByText('I like green tea in the morning', { exact: true })).toBeVisible();
  await expect(result.getByRole('img', { name: /^score / })).toBeVisible();
});

test('is dark by default, switches to light and keeps the choice', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/memories');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(10, 10, 10)');
  const header = page.getByRole('banner');
  await expect(header.getByRole('link', { name: 'GitHub' })).toBeVisible();
  await expect(header.getByRole('link', { name: 'All projects' })).toHaveAttribute(
    'href',
    'https://agent-stack.mr-issam-yahiaoui.workers.dev',
  );
  await expect(header.locator('a, button')).toHaveText(['Ledger', 'All projects', 'GitHub', '']);
  // The switch works once React has hydrated the page.
  await page.waitForLoadState('networkidle');
  const toggle = header.getByRole('button', { name: 'Light theme' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/decisions');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});

test('answers an unknown path with the 404 page', async ({ page }) => {
  const response = await page.goto('/no-such-page');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Nothing is stored here.' })).toBeVisible();
});
