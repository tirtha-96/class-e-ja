import { daysBetween, sortExams } from '@class-e-ja/core';
import { useTranslation } from 'react-i18next';
import { Icon } from '../components/Icon';
import { ExamReminderSettings, ExamRow, useToday } from '../components/exams';
import { Empty, IconLink, LinkButton, Page } from '../components/ui';
import { useRoutine } from '../data/store';
import { canScan } from '../scan/api';

export default function Exams() {
  const { t } = useTranslation();
  const { exams, courses } = useRoutine();
  const today = useToday();
  const rows = sortExams(exams).map((exam) => ({ exam, daysLeft: daysBetween(today, exam.date) }));
  const upcoming = rows.filter(({ daysLeft }) => daysLeft >= 0);
  const past = rows.filter(({ daysLeft }) => daysLeft < 0).reverse();
  const list = (items: typeof rows) => (
    <ul className="flex flex-col gap-2">
      {items.map((row) => (
        <ExamRow key={row.exam.id} {...row} courses={courses} />
      ))}
    </ul>
  );
  return (
    <Page
      title={t('nav.exams')}
      action={<IconLink to="/exam/new" icon="plus" label={t('exam.add')} />}
    >
      {upcoming.length > 0 ? (
        list(upcoming)
      ) : (
        <Empty icon="exam" title={t('exam.emptyTitle')} text={t('exam.emptyText')}>
          <LinkButton to="/exam/new" className="w-full">
            <Icon name="plus" />
            {t('exam.add')}
          </LinkButton>
          {canScan && (
            <LinkButton to="/scan" variant="secondary" className="w-full">
              <Icon name="scan" />
              {t('exam.scan')}
            </LinkButton>
          )}
        </Empty>
      )}
      {past.length > 0 && (
        <details>
          <summary className="flex min-h-12 items-center font-semibold text-link">
            {t('exam.past')}
          </summary>
          {list(past)}
        </details>
      )}
      {upcoming.length > 0 && (
        <>
          <h2 className="mt-2 px-1 text-xl font-bold">{t('exam.reminders')}</h2>
          <ExamReminderSettings />
        </>
      )}
    </Page>
  );
}
