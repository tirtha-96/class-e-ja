import {
  addDays,
  courseOfExam,
  dateInZone,
  zoneOf,
  type Course,
  type NearExam,
} from '@class-e-ja/core';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { apply, useRoutine, useSettings } from '../data/store';
import { useFormat } from '../lib/format';
import { deviceZone } from '../lib/time';
import { TimeField } from './TimeField';
import { Card, Chips } from './ui';

/** A page torn from a calendar: the month on a colored strip, the day below. */
function DateLeaf({ date, color }: { date: string; color: string }) {
  const format = useFormat();
  return (
    <span
      aria-hidden
      className="w-14 shrink-0 overflow-hidden rounded-xl border border-line bg-page text-center"
    >
      <span
        className="block truncate px-1 text-xs leading-5 font-semibold text-white"
        style={{ background: color }}
      >
        {format.month(date)}
      </span>
      <span className="block text-2xl leading-9 font-bold tabular-nums">
        {format.num(Number(date.slice(8)))}
      </span>
    </span>
  );
}

export function ExamRow({
  exam,
  daysLeft,
  courses,
}: NearExam & {
  courses: Course[];
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const color = courseOfExam(exam, courses)?.color ?? '#4F46E5';
  const { start, end, room } = exam;
  const left =
    daysLeft < 0
      ? ''
      : daysLeft === 0
        ? t('exam.today')
        : daysLeft === 1
          ? t('exam.tomorrow')
          : t('exam.daysLeft', { n: format.num(daysLeft), count: daysLeft });
  return (
    <li>
      <Link
        to={`/exam/${exam.id}`}
        className={`flex items-center gap-3 rounded-[20px] border border-line bg-card p-3 transition-transform duration-150 active:scale-[0.985] ${daysLeft < 0 ? 'opacity-60' : ''}`}
      >
        <DateLeaf date={exam.date} color={color} />
        <span className="min-w-0 flex-1">
          <span className="block leading-snug font-semibold break-words">{exam.title}</span>
          <span className="block text-sm text-muted tabular-nums">
            {/* A time is never split over two lines. */}
            {[
              t(`examKind.${exam.kind}`),
              start && (end ? format.range(start, end) : format.time(start)),
              room && t('notify.room', { room: format.num(room) }),
            ]
              .filter((part) => part !== undefined && part !== '')
              .map((part, i, all) => (
                <span key={i} className="mr-1 inline-block">
                  {part}
                  {i < all.length - 1 && ','}
                </span>
              ))}
          </span>
          <span className="sr-only">{format.date(exam.date)}</span>
        </span>
        {left && (
          <span
            className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${daysLeft <= 1 ? 'bg-red-tint text-red' : 'bg-tint text-link'}`}
          >
            {left}
          </span>
        )}
      </Link>
    </li>
  );
}

/** Once or twice a day, from how many days before, and at what time. */
export function ExamReminderSettings() {
  const { t } = useTranslation();
  const format = useFormat();
  const { examReminders } = useSettings();
  const { timesPerDay, daysBefore, morning, evening } = examReminders;
  const set = (changes: Partial<typeof examReminders>) =>
    void apply({ settings: { examReminders: { ...examReminders, ...changes } } });
  return (
    <Card className="flex flex-col gap-5">
      <Chips
        label={t('exam.times')}
        options={([0, 1, 2] as const).map((value) => ({ value, label: t(`exam.perDay.${value}`) }))}
        selected={[timesPerDay]}
        onToggle={(value) => set({ timesPerDay: value })}
      />
      {timesPerDay > 0 && (
        <>
          <Chips
            label={t('exam.from')}
            options={[...new Set([0, 1, 3, 7, daysBefore])]
              .sort((a, b) => a - b)
              .map((value) => ({
                value,
                label:
                  value === 0
                    ? t('exam.sameDay')
                    : t('exam.daysBefore', { n: format.num(value), count: value }),
              }))}
            selected={[daysBefore]}
            onToggle={(value) => set({ daysBefore: value })}
          />
          <div className="flex flex-col gap-2">
            <TimeField
              label={t('exam.morning')}
              value={morning}
              onChange={(value) => set({ morning: value })}
            />
            {daysBefore > 0 && (
              <TimeField
                label={t('exam.evening')}
                value={evening}
                onChange={(value) => set({ evening: value })}
              />
            )}
          </div>
          <p className="text-sm text-muted">
            {daysBefore > 0 && `${t(`exam.explain.before.${timesPerDay}`)} `}
            {t(`exam.explain.day.${timesPerDay}`)}
          </p>
        </>
      )}
    </Card>
  );
}

/** Today in the timezone of the routine on the screen. */
// eslint-disable-next-line react-refresh/only-export-components
export function useToday(): string {
  const { profile } = useRoutine();
  return dateInZone(new Date(), zoneOf(profile, deviceZone()));
}

/** Exams near enough to show on Today. */
// eslint-disable-next-line react-refresh/only-export-components
export const isNear = (date: string, today: string) => date <= addDays(today, 14);
