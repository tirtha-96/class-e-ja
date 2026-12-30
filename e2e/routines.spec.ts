import { expect, test, type Page } from '@playwright/test';
import { nativeCalls, pretendAndroid } from './android';
import { addClass, expectNoOverflow, setUp } from './helpers';

test.use({ serviceWorkers: 'block' });
// Sunday 2026-12-20, 08:30 in Dhaka.
test.beforeEach(({ page }) => page.clock.setSystemTime(new Date('2026-12-20T02:30:00Z')));

async function addExam(page: Page, title: string, kind: string) {
  await page.goto('/exam/new');
  await page.getByRole('button', { name: kind }).click();
  await page.getByLabel('Subject').fill(title);
  await page.getByRole('button', { name: /^Date/ }).click();
  await page.getByRole('button', { name: '22 December' }).click();
  await page.getByRole('button', { name: /^Starts/ }).click();
  await expectNoOverflow(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Exam saved')).toBeVisible();
}

async function examReminders(page: Page): Promise<string[]> {
  const last = (await nativeCalls(page, 'setSnapshot')).at(-1) as { snapshot: string };
  const { reminders } = JSON.parse(last.snapshot) as {
    reminders: { channel: string; at: string }[];
  };
  return reminders.filter(({ channel }) => channel === 'exam').map(({ at }) => at);
}

test('an exam reminds once a day, or twice when the student wants that', async ({ page }) => {
  await pretendAndroid(page);
  await setUp(page, 'Do this later');
  await addExam(page, 'Physics', 'Class test');
  await page.getByRole('dialog').getByRole('button', { name: 'Not now' }).click();
  await expect(page.getByRole('link', { name: /Physics/ })).toContainText('2 days left');
  await expect.poll(() => examReminders(page)).toEqual(['2026-12-21T20:00', '2026-12-22T08:00']);

  await page.getByRole('button', { name: 'Twice a day' }).click();
  await page.getByRole('button', { name: '3 days before' }).click();
  await expect
    .poll(() => examReminders(page))
    .toEqual([
      '2026-12-20T20:00',
      '2026-12-21T08:00',
      '2026-12-21T20:00',
      '2026-12-22T08:00',
      // The exam starts at 9, so the last reminder is no hour before it but the morning one.
    ]);
  await expectNoOverflow(page);

  await page.getByRole('link', { name: 'Today' }).click();
  await expect(page.getByRole('link', { name: /Physics/ })).toContainText('Class test');
});

test('a second routine stands next to the first, and both are on Today', async ({ page }) => {
  await setUp(page, 'Enter it myself');
  await addClass(page, 'Physics');
  await page.getByRole('button', { name: 'What do you want to add?' }).click();
  await expectNoOverflow(page);
  await page.getByRole('button', { name: /Another routine/ }).click();
  await page.getByLabel('Routine name').fill('Coaching');
  await expectNoOverflow(page);
  await page.getByRole('button', { name: 'Enter it myself' }).click();
  await addClass(page, 'Higher Math');

  await expect(page.getByTestId('hero')).toContainText('Higher Math');
  await expect(page.getByRole('heading', { name: 'My routine' })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Physics' })).toBeVisible();

  await page.getByRole('button', { name: /Coaching, Switch routine/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'My routine' }).click();
  await expect(page.getByTestId('hero')).toContainText('Physics');
  await expectNoOverflow(page);

  await page.goto('/routines');
  await page.getByRole('link', { name: 'Edit Coaching' }).click();
  await page.getByText('Reminders for this routine').click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('1 class, reminders off')).toBeVisible();
  await page.getByRole('link', { name: 'Edit Coaching' }).click();
  await page.getByRole('button', { name: 'Delete routine' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(2);
});

test('the whole week fits on the screen', async ({ page }) => {
  await setUp(page, 'Enter it myself');
  for (const day of ['Mon', 'Tue', 'Wed', 'Thu', 'Sat']) {
    await page.getByRole('button', { name: day }).click();
  }
  await addClass(page, 'Physics');
  await page.getByRole('link', { name: 'Week' }).click();
  await page.getByRole('button', { name: 'Whole week' }).click();
  await expect(page.getByRole('link', { name: /Physics/ })).toHaveCount(6);
  await expectNoOverflow(page);
  await page.reload();
  await expect(page.getByRole('link', { name: /Physics/ })).toHaveCount(6);
});

/** Everything a student can read or hear on the page. */
const pageText = (page: Page) =>
  page.evaluate(() => {
    const spoken = [...document.querySelectorAll('[aria-label], [placeholder], [alt]')].map(
      (node) =>
        ['aria-label', 'placeholder', 'alt']
          .map((name) => node.getAttribute(name) ?? '')
          .join('\n'),
    );
    return [document.body.innerText, ...spoken]
      .join('\n')
      .split('\n')
      .filter((line) => !/^(English|বাংলা)$/.test(line.trim()))
      .map((line) => line.replace(/Class-e Ja!?/g, ''));
  });

const SCREENS = [
  '/',
  '/week',
  '/exams',
  '/exam/new',
  '/class/new',
  '/courses',
  '/scan',
  '/scan?text',
  '/share',
  '/i',
  '/settings',
  '/reminders',
  '/routines',
  '/routines/new',
  '/data',
  '/privacy',
  '/update',
];

for (const [language, name, foreign] of [
  ['bn', 'বাংলা', /[a-z]/i],
  ['en', 'English', /[\u0980-\u09ff]/],
] as const) {
  test(`every screen is only in the chosen language: ${language}`, async ({ page }) => {
    await pretendAndroid(page, 'xiaomi');
    await page.addInitScript(() => localStorage.setItem('alerts-later', '1'));
    await setUp(page, 'Enter it myself');
    await page.getByLabel('Subject').fill('১০১');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByTestId('hero')).toBeVisible();
    await page.goto('/settings');
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', language);
    // A course name is the student's own text. This one is a number that fits both languages.
    const wrong: Record<string, string[]> = {};
    for (const path of SCREENS) {
      await page.goto(path);
      await expect(page.getByRole('heading').first()).toBeVisible();
      const lines = (await pageText(page)).filter(
        (line) => foreign.test(line) && !'১০১'.includes(line.trim()),
      );
      if (lines.length > 0) wrong[path] = lines;
      await expectNoOverflow(page);
    }
    expect(wrong).toEqual({});
  });
}
