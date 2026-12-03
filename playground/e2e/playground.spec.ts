import { expect, test } from '@playwright/test';

test('opens with the default example decided and recalled', async ({ page }) => {
  const started = Date.now();
  await page.goto('/');
  const results = page.getByTestId('recall-results');
  await expect(results).toContainText('3 results', { timeout: 30_000 });
  test.info().annotations.push({ type: 'ready', description: `${Date.now() - started} ms` });
  await expect(results.locator('li').first()).toContainText('I like green tea in the morning');
  await expect(results.getByRole('img').first()).toHaveAttribute('aria-label', /^score 0\.\d{3}/);
  const decisions = page.getByTestId('decisions');
  await expect(decisions.locator(':scope > li')).toHaveCount(4);
  await expect(decisions).toContainText('duplicate of memory');
  await expect(page.getByTestId('memories').locator('tbody tr')).toHaveCount(3);
});

test('remembers an edited conversation, recalls it and forgets it', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('recall-results')).toBeVisible({ timeout: 30_000 });

  await page.getByLabel('Conversation').fill('I always ride my bike to work.');
  await page.getByRole('button', { name: 'Remember' }).click();
  const decisions = page.getByTestId('decisions');
  await expect(decisions.locator(':scope > li').first()).toContainText(
    'I always ride my bike to work',
  );
  await expect(decisions.locator(':scope > li').first()).toContainText('add');

  await page.getByLabel('Query').fill('how does ada get to work?');
  await page.getByLabel('Query').press('Enter');
  const results = page.getByTestId('recall-results');
  await expect(results).toContainText('how does ada get to work?');
  await expect(results.locator('li').first()).toContainText('I always ride my bike to work');

  await page.getByRole('button', { name: 'Forget "I always ride my bike to work"' }).click();
  await page.getByRole('button', { name: 'Confirm forget' }).click();
  await expect(page.getByTestId('memories')).toContainText('content erased');
  await expect(results).not.toContainText('I always ride my bike to work');
});

test('explains invalid input instead of failing', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('recall-results')).toBeVisible({ timeout: 30_000 });
  await page.getByLabel('Conversation').fill('   ');
  await page.getByRole('button', { name: 'Remember' }).click();
  await expect(page.getByRole('alert')).toContainText('Write at least one thing the user says');
});

test('switches to a preset by keyboard', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('recall-results')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'A fact that changes' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('decisions')).toContainText('contradiction', { timeout: 30_000 });
});

test('is dark by default and remembers the switch to light', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const html = page.locator('html');
  await expect(html).not.toHaveAttribute('data-theme', 'light');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(10, 10, 10)');
  const toggle = page.getByRole('button', { name: 'Light theme' });
  await expect(toggle).toHaveText('');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(html).toHaveAttribute('data-theme', 'light');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'light');
});

test('has the site header and no horizontal scroll', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('recall-results')).toBeVisible({ timeout: 30_000 });
  const header = page.getByRole('banner');
  await expect(header.getByRole('link', { name: 'Ledger' })).toBeVisible();
  await expect(header.getByRole('link', { name: 'GitHub' })).toBeVisible();
  await expect(header.getByRole('link', { name: 'All projects' })).toHaveAttribute(
    'href',
    'https://agent-stack.mr-issam-yahiaoui.workers.dev',
  );
  // The name, then "All projects", then GitHub, then the theme switch last.
  await expect(header.locator('a, button')).toHaveText(['Ledger', 'All projects', 'GitHub', '']);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

// The local preview server falls back to index.html; Cloudflare serves 404.html for unknown paths,
// which the deploy smoke test checks against the live site.
test('has a 404 page in the same design', async ({ page }) => {
  await page.goto('/404.html');
  await expect(page.getByRole('heading', { name: 'Nothing is stored here.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open the playground' })).toHaveAttribute(
    'href',
    '/',
  );
  await page.getByRole('button', { name: 'Light theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('shows records in the shared blocks: a sortable table, a JSON tree and a diff', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByTestId('recall-results')).toBeVisible({ timeout: 30_000 });

  const memories = page.getByTestId('memories');
  await memories.getByRole('button', { name: 'Content' }).click();
  await expect(memories.locator('th', { hasText: 'Content' })).toHaveAttribute(
    'aria-sort',
    'ascending',
  );
  const first = memories.locator('tbody tr').first();
  await expect(first).toContainText('I am allergic to peanuts');

  const decision = page.getByTestId('decisions').locator(':scope > li').last();
  await decision.getByText('The recorded event').click();
  const tree = decision.getByRole('group', { name: 'JSON' });
  await expect(tree).toContainText('"add"');
  await expect(decision.locator('figcaption').getByRole('button', { name: 'Copy' })).toBeVisible();

  // An update shows the statement it replaced as a removed line and the new one as an added line.
  await page.getByRole('button', { name: 'Refine and complement' }).click();
  const update = page.getByTestId('decisions').locator(':scope > li', { hasText: 'update' });
  await expect(update.locator('.t-del')).toHaveText('- I drink coffee every morning', {
    timeout: 30_000,
  });
  await expect(update.locator('.t-add')).toHaveText('+ I drink coffee every morning with oat milk');
});
