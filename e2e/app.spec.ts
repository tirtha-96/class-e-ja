import { expect, test } from '@playwright/test';

test('opens in Bangla, switches to English and fits a 360px screen', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Class-e Ja!' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'bn');

  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByText('Your class routine, always with you.')).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test('still opens with no internet after the first visit', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Class-e Ja!' })).toBeVisible();
});
