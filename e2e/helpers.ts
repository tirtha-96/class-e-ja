import { expect, type Page } from '@playwright/test';

/** First-time setup in English, ending with the chosen way to add a routine. */
export async function setUp(page: Page, method: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: method }).click();
}

export async function addClass(page: Page, title: string) {
  await page.getByLabel('Subject').fill(title);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Class saved')).toBeVisible();
}

export async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}
