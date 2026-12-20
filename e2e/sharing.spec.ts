import { expect, test, type Page } from '@playwright/test';
import { addClass, setUp } from './helpers';

async function routineLink(page: Page): Promise<string> {
  await page.goto('/share');
  await page.getByRole('button', { name: 'Share link' }).click();
  await expect(page.getByText('Link copied')).toBeVisible();
  return page.evaluate(() => navigator.clipboard.readText());
}

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

test('a shared link opens for a new user and never sends the routine to a server', async ({
  page,
  browser,
}) => {
  await setUp(page, 'Enter it myself');
  await addClass(page, 'Physics');
  const link = await routineLink(page);

  const friend = await browser.newPage({ viewport: { width: 360, height: 740 } });
  const requests: string[] = [];
  friend.on('request', (request) => requests.push(request.url()));
  await friend.goto(link);
  await expect(friend.getByText('Physics')).toBeVisible();
  await friend.getByRole('button', { name: 'এই রুটিন ব্যবহার করো' }).click();
  await expect(friend.getByTestId('hero')).toContainText('Physics');
  const payload = new URL(link).hash.slice(1);
  expect(requests.filter((url) => url.includes(payload))).toEqual([]);
  await friend.close();
});

test('replacing a routine can be undone, and a cut link is explained', async ({ page }) => {
  await setUp(page, 'Enter it myself');
  await addClass(page, 'Physics');
  const link = await routineLink(page);
  await page.goto('/class/new');
  await addClass(page, 'Chemistry');

  await page.goto(link);
  await page.getByRole('button', { name: /^Replace/ }).click();
  await page.getByRole('link', { name: 'Courses' }).click();
  await expect(page.getByText('Chemistry')).toBeHidden();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('Chemistry')).toBeVisible();

  await page.goto(link.slice(0, -5));
  await expect(page.getByRole('alert')).toContainText('The link is incomplete');
});

test('a picture of the QR code can be imported', async ({ page }) => {
  await setUp(page, 'Enter it myself');
  await addClass(page, 'Physics');
  await page.goto('/share');
  const source = await page.getByAltText('QR code with your routine').getAttribute('src');
  const buffer = Buffer.from(source?.split(',')[1] ?? '', 'base64');
  await page.goto('/i');
  await page
    .getByLabel('Pick a picture of a QR code')
    .setInputFiles({ name: 'qr.png', mimeType: 'image/png', buffer });
  await expect(page.getByText('Courses: 1, classes per week: 1')).toBeVisible();
});

test('a backup brings everything back after deleting all data', async ({ page }) => {
  await setUp(page, 'Enter it myself');
  await addClass(page, 'Physics');
  await page.goto('/data');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Save a backup/ }).click();
  const path = await (await download).path();

  await page.getByRole('button', { name: 'Delete all data' }).click();
  await page.getByRole('button', { name: 'Yes, delete everything' }).click();
  await expect(page).toHaveURL(/welcome/);

  await setUp(page, 'Do this later');
  await page.goto('/data');
  await page.getByLabel(/Restore a backup/).setInputFiles(path);
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(page.getByTestId('hero')).toContainText('Physics');
});
