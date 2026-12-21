import { expect, test } from '@playwright/test';
import { nativeCalls, pretendAndroid } from './android';
import { addClass, expectNoOverflow, setUp } from './helpers';

test.use({ serviceWorkers: 'block' });
test.beforeEach(({ page }) => page.clock.setSystemTime(new Date('2026-12-20T02:30:00Z')));

test('asks for permission right after the first class, with a choice of alarm', async ({
  page,
}) => {
  await pretendAndroid(page);
  await setUp(page, 'Enter it myself');
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByLabel('Subject').fill('Physics');
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  const sheet = page.getByRole('dialog', { name: 'Want a heads-up before class?' });
  await expect(sheet).toBeVisible();
  await expectNoOverflow(page);
  await sheet.getByRole('button', { name: 'Alarm' }).click();
  await sheet.getByRole('button', { name: 'Turn on notifications' }).click();
  const exact = page.getByRole('dialog', { name: 'One more step' });
  await exact.getByRole('button', { name: 'Open settings' }).click();
  expect(await nativeCalls(page, 'openExactAlarmSettings')).toHaveLength(1);

  await expect
    .poll(async () => {
      const last = (await nativeCalls(page, 'setSnapshot')).at(-1) as { snapshot: string };
      const { reminders } = JSON.parse(last.snapshot) as { reminders: { channel: string }[] };
      return reminders.slice(0, 2).map((reminder) => reminder.channel);
    })
    .toEqual(['alarm', 'classes']);
});

test('"not now" is respected, and the banner still leads to the settings', async ({ page }) => {
  await pretendAndroid(page, 'xiaomi');
  await setUp(page, 'Enter it myself');
  await page.getByLabel('Subject').fill('Physics');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Not now' }).click();
  await page.reload();
  await expect(page.getByTestId('hero')).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden();

  await page.getByRole('link', { name: 'Turn on notifications to get reminders' }).click();
  await expect(page.getByText(/Turn on Autostart/)).toBeVisible();
  await page.getByRole('button', { name: 'Turn on', exact: true }).click();
  await expect(page.getByText('Notifications are on')).toBeVisible();
  await page.getByRole('button', { name: 'Alarm' }).first().click();
  expect(await nativeCalls(page, 'sendTest')).toMatchObject([{ alarm: true }]);
  await expectNoOverflow(page);
});

test('the web version never asks', async ({ page }) => {
  await setUp(page, 'Enter it myself');
  await addClass(page, 'Physics');
  await expect(page.getByTestId('hero')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
