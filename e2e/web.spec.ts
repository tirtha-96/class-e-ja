import { expect, test } from '@playwright/test';
import { expectNoOverflow } from './helpers';

test('landing page opens in Bangla, switches to English and links to the app', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
  await expectNoOverflow(page);
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your next class, at a glance.');
  await expectNoOverflow(page);
  await expect(page.getByRole('link', { name: 'Use in browser' }).first()).toHaveAttribute(
    'href',
    'https://app.example',
  );
});

test('privacy and terms open in both languages', async ({ page }) => {
  await page.goto('/en/');
  await page.getByRole('link', { name: 'Privacy', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Privacy policy');
  await page.getByRole('link', { name: 'বাংলা' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('প্রাইভেসি নীতি');
  await page.getByRole('link', { name: 'শর্তাবলি' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ব্যবহারের শর্তাবলি');
  await expectNoOverflow(page);
});
