import { expect, test } from '@playwright/test';
import { addClass, expectNoOverflow, setUp } from './helpers';

test.use({ serviceWorkers: 'block' });

// Sunday 2026-12-20, 08:00 in Dhaka.
const NOW = new Date('2026-12-20T02:00:00Z');
const WEEK = 7 * 24 * 60 * 60 * 1000;
const later = (weeks: number) => new Date(NOW.getTime() + weeks * WEEK);

test.beforeEach(({ page }) => page.clock.setSystemTime(NOW));

test('section B, lab group B2: a B1/B2 lab comes every second week', async ({ page }) => {
  const entry = { weekday: 0, start: '09:00', end: '10:00', title: 'Physics', section: 'B' };
  const lab = { ...entry, title: 'Circuit Lab', start: '11:00', end: '13:00', group: 'B1/B2' };
  const sessions = [
    { ...entry, id: 'e1' },
    { ...entry, id: 'e2', section: 'A', title: 'Other section' },
    { ...lab, id: 'e3' },
  ];
  await page.route('**/scan-server/v1/scan', (route) =>
    route.fulfill({ json: { sessions, confidence: 1, warnings: [], cacheHit: false } }),
  );
  await setUp(page, 'Scan my routine');
  const picture = await page.evaluate(() => document.createElement('canvas').toDataURL());
  await page.getByLabel(/Pick a photo or PDF/).setInputFiles({
    name: 'r.png',
    mimeType: 'image/png',
    buffer: Buffer.from(picture.split(',')[1] ?? '', 'base64'),
  });
  await page.getByRole('button', { name: 'Start scan' }).click();
  await page.getByRole('button', { name: 'I understand, scan it' }).click();

  const section = page.getByRole('group', { name: 'Which section are you in?' });
  await section.getByRole('button', { name: 'B', exact: true }).click();
  const group = page.getByRole('group', { name: 'Which group are you in?' });
  await group.getByRole('button', { name: 'B2' }).click();
  const save = page.getByRole('button', { name: 'Save', exact: true });
  await expect(save).toBeDisabled();
  const turn = page.getByRole('group', { name: /Whose turn is it this week/ });
  await turn.getByRole('button', { name: 'B1' }).click();
  await expect(page.getByText(/Every 2 weeks · next week/)).toBeVisible();
  await expectNoOverflow(page);
  await save.click();

  const labRow = page.getByRole('listitem').filter({ hasText: 'Circuit Lab' });
  await expect(page.getByRole('listitem').filter({ hasText: 'Physics' })).toBeVisible();
  for (const [week, visible] of [
    [0, false],
    [1, true],
    [2, false],
    [3, true],
  ] as const) {
    await page.clock.setSystemTime(later(week));
    await page.goto('/');
    await expect(page.getByTestId('hero')).toBeVisible();
    await expect(labRow).toHaveCount(visible ? 1 : 0);
  }

  // A holiday moved the order: after a swap, B2 has the lab this week instead.
  await page.clock.setSystemTime(NOW);
  await page.goto('/week');
  await page.getByRole('button', { name: 'Swap weeks' }).click();
  await page.getByRole('link', { name: 'Today' }).click();
  await expect(labRow).toHaveCount(1);
});

test('a class every two weeks can be entered by hand', async ({ page }) => {
  await setUp(page, 'Enter it myself');
  await page.getByRole('button', { name: 'Every 2 weeks' }).click();
  await page.getByRole('button', { name: 'Next week' }).click();
  await addClass(page, 'Lab');
  await expect(page.getByTestId('hero')).toContainText('27 December');
});
