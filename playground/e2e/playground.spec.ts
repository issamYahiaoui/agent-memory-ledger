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
  await expect(page.getByTestId('memories').locator('li')).toHaveCount(3);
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
