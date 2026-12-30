import { expect, test, type Page } from '@playwright/test';
import { expectNoOverflow, setUp } from './helpers';

// Playwright cannot answer requests that pass through a service worker.
test.use({ serviceWorkers: 'block' });

const entry = { weekday: 0, start: '09:00', end: '10:00', title: 'Physics', section: 'A' };
const result = {
  sessions: [
    { ...entry, id: 'e1' },
    { ...entry, id: 'e2', title: 'Math', start: '02:00', end: '03:00' },
    { ...entry, id: 'e3', title: 'English', start: '03:00', end: '04:00', disputed: ['room'] },
    { ...entry, id: 'e4', title: 'Chemistry', weekday: 1, start: undefined },
    { ...entry, id: 'e5', title: 'Biology', section: 'B' },
  ],
  courses: [],
  confidence: 0.9,
  warnings: [],
  cacheHit: false,
};

/** A picture made in the browser, as large as a phone photo. */
async function photo(page: Page): Promise<Buffer> {
  const url = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width: 3000, height: 2000 });
    canvas.getContext('2d')?.fillRect(0, 0, 1000, 1000);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(url.split(',')[1] ?? '', 'base64');
}

async function pickPhoto(page: Page) {
  await page
    .getByLabel(/Pick a photo or PDF/)
    .setInputFiles({ name: 'routine.png', mimeType: 'image/png', buffer: await photo(page) });
}

test('scan, choose a section, fix the problems and save', async ({ page }) => {
  let sent: Buffer = Buffer.alloc(0);
  await page.route('**/scan-server/v1/scan', async (route) => {
    sent = route.request().postDataBuffer() ?? sent;
    await route.fulfill({ json: result });
  });
  await setUp(page, 'Scan my routine');
  await pickPhoto(page);
  await page.getByRole('button', { name: 'Start scan' }).click();

  // Nothing is sent before the privacy notice is accepted.
  await expect(page.getByText(/human reviewers may see it/)).toBeVisible();
  expect(sent).toHaveLength(0);
  await page.getByRole('button', { name: 'I understand, send it' }).click();

  await expect(page.getByRole('heading', { name: 'Check your routine' })).toBeVisible();
  expect(sent.includes('image/jpeg')).toBe(true);
  expect(sent.length).toBeLessThan(500_000);
  await page.getByRole('button', { name: 'A', exact: true }).click();
  await expect(page.getByText('Biology')).toBeHidden();

  const save = page.getByRole('button', { name: 'Save', exact: true });
  await expect(save).toBeDisabled();
  await page.getByRole('button', { name: 'Change them all to PM' }).click();
  await expect(page.getByText('2:00 PM – 3:00')).toBeVisible();

  await page.getByRole('button', { name: /Chemistry/ }).click();
  await page.getByRole('button', { name: /Starts/ }).click();
  await expectNoOverflow(page);
  await expect(save).toBeEnabled();
  await save.click();
  await page.getByRole('link', { name: 'Courses' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(4);
});

test('a scan made offline is sent when the connection returns', async ({ page, context }) => {
  await page.route('**/scan-server/v1/scan', (route) => route.fulfill({ json: result }));
  await setUp(page, 'Scan my routine');
  await pickPhoto(page);
  await page.getByRole('button', { name: 'Start scan' }).waitFor();
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Start scan' }).click();
  await page.getByRole('button', { name: 'I understand, send it' }).click();
  await expect(page.getByText('Waiting for internet')).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole('heading', { name: 'Check your routine' })).toBeVisible();
});

test('errors are explained in words', async ({ page }) => {
  await page.route('**/scan-server/v1/scan', (route) =>
    route.fulfill({ status: 422, json: { error: 'no_routine' } }),
  );
  await setUp(page, 'Scan my routine');
  await pickPhoto(page);
  await page.getByRole('button', { name: 'Start scan' }).click();
  await page.getByRole('button', { name: 'I understand, send it' }).click();
  await expect(page.getByText(/We found no routine in the picture/)).toBeVisible();
});

test('typed text becomes a class routine and an exam routine', async ({ page }) => {
  let sent = '';
  await page.route('**/scan-server/v1/scan', async (route) => {
    sent = route.request().postData() ?? '';
    const exam = { id: 'x1', kind: 'midterm', title: 'Chemistry', date: '2027-01-12' };
    await route.fulfill({
      json: { ...result, sessions: result.sessions.slice(0, 1), exams: [exam] },
    });
  });
  await page.clock.setSystemTime(new Date('2026-12-20T02:30:00Z'));
  await setUp(page, 'Paste or type my routine');
  await page
    .getByLabel('Your routine')
    .fill('Sunday 9 to 10 Physics. Chemistry midterm 12 January');
  await expectNoOverflow(page);
  await page.getByRole('button', { name: 'Read my routine' }).click();
  await page.getByRole('button', { name: 'I understand, send it' }).click();

  await expect(page.getByRole('heading', { name: 'Check your routine' })).toBeVisible();
  expect(sent).toContain('Chemistry midterm 12 January');
  await expect(page.getByText('1 class, 1 exam')).toBeVisible();
  await page.getByRole('button', { name: /Chemistry/ }).click();
  await page.getByRole('button', { name: 'Final' }).click();
  await expectNoOverflow(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByTestId('hero')).toContainText('Physics');
  await page.getByRole('link', { name: 'Exams' }).click();
  await expect(page.getByRole('link', { name: /Chemistry/ })).toContainText('Final');
});

test('a PDF is turned into pictures, and a long one is refused', async ({ page }) => {
  const pdf = (pages: number) => {
    const ids = Array.from({ length: pages }, (_, i) => i + 3);
    return Buffer.from(
      `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Count ${pages}/Kids[${ids.map((id) => `${id} 0 R`).join(' ')}]>>endobj
${ids.map((id) => `${id} 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj`).join('\n')}
trailer<</Root 1 0 R>>
%%EOF`,
    );
  };
  await setUp(page, 'Scan my routine');
  const pick = page.getByLabel(/Pick a photo or PDF/);
  await pick.setInputFiles({ name: 'r.pdf', mimeType: 'application/pdf', buffer: pdf(5) });
  await expect(page.getByRole('alert')).toContainText('up to 4 pages');
  await pick.setInputFiles({ name: 'r.pdf', mimeType: 'application/pdf', buffer: pdf(2) });
  await expect(page.getByRole('button', { name: 'Remove page' })).toHaveCount(2);
});
