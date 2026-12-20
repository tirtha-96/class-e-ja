import { expect, test, type Page } from '@playwright/test';

// Sunday 2026-12-20, 08:30 in Dhaka.
const NOW = new Date('2026-12-20T02:30:00Z');

async function setUp(page: Page, method: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: method }).click();
}

async function addClass(page: Page, title: string) {
  await page.getByLabel('Subject').fill(title);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
}

async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

test.beforeEach(({ page }) => page.clock.setSystemTime(NOW));

test('first run: Bangla first, then a class and its countdown on Today', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
  await expectNoOverflow(page);

  await setUp(page, 'Enter it myself');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('button', { name: 'Starts' }).click();
  await page.getByRole('group', { name: 'Minute' }).getByRole('button', { name: '30' }).click();
  await expectNoOverflow(page);
  await addClass(page, 'Physics');

  const hero = page.getByTestId('hero');
  await expect(hero).toContainText('Next class · Today');
  await expect(hero).toContainText('Physics');
  await expect(hero).toContainText('9:30 AM – 10:30');
  await expect(hero).toContainText(/Starts in59:\d\d/);
  await expectNoOverflow(page);

  await page.reload();
  await expect(hero).toContainText('Physics');
});

test('a class can be edited, deleted and brought back', async ({ page }) => {
  await setUp(page, 'Enter it myself');
  await addClass(page, 'Physics');
  await page.getByRole('link', { name: 'Week' }).click();
  await page.getByRole('link', { name: /Physics/ }).click();
  await addClass(page, 'Chemistry');
  await page.getByRole('link', { name: /Chemistry/ }).click();
  await page.getByRole('button', { name: 'Delete class' }).click();
  await expect(page.getByText('No classes on this day.')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('link', { name: /Chemistry/ })).toBeVisible();
  await expectNoOverflow(page);
});

test('a class without a subject is not saved', async ({ page }) => {
  await setUp(page, 'Enter it myself');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Enter the subject.')).toBeVisible();
});

test('still opens with no internet after the first visit', async ({ page, context }) => {
  await setUp(page, 'Enter it myself');
  await addClass(page, 'Physics');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.goto('/week');
  await expect(page.getByRole('link', { name: /Physics/ })).toBeVisible();
});
