import {
  buildSchedule,
  type EngineOptions,
  type Occurrence,
  type Reminder,
  type Routine,
  type Settings,
} from '@class-e-ja/core';
import type { TFunction } from 'i18next';
import type { Format } from '../lib/format';

/**
 * How far ahead native code knows the schedule. Reminders stop after this many days without opening
 * the app, so it is four weeks instead of one.
 */
export const SNAPSHOT_DAYS = 28;

/** The JSON read by `Snapshot.kt`. Times are local to `zone`; text is ready to show. */
export interface Snapshot {
  zone: string;
  channels: { class: string; firstClass: string; exam: string };
  labels: Record<'next' | 'now' | 'today' | 'free' | 'empty', string>;
  reminders: { kind: string; at: string; until: string; title: string; body: string }[];
  classes: {
    start: string;
    end: string;
    title: string;
    time: string;
    day: string;
    room: string;
    color: string;
  }[];
}

export function createSnapshot(
  routine: Routine,
  settings: Settings,
  options: EngineOptions,
  t: TFunction,
  format: Format,
): Snapshot {
  const schedule = buildSchedule(routine, settings, options, SNAPSHOT_DAYS);
  const details = ({ start, room }: Pick<Occurrence, 'start' | 'room'>) =>
    [format.time(start), room && t('notify.room', { room: format.num(room) })]
      .filter(Boolean)
      .join(' · ');

  const describe = (reminder: Reminder) => {
    if (reminder.kind === 'exam') {
      const { exam } = reminder;
      return {
        until: `${exam.date}T00:00`,
        title: t('notify.exam', { title: exam.title }),
        body: exam.start
          ? details({ start: exam.start, ...(exam.room ? { room: exam.room } : {}) })
          : format.date(exam.date),
      };
    }
    const { occurrence, kind, minutesBefore } = reminder;
    const { title } = occurrence.course;
    return {
      // A first-class alarm is useless once class starts; a reminder still helps latecomers.
      until: `${occurrence.date}T${kind === 'firstClass' ? occurrence.start : occurrence.end}`,
      title: t(`notify.${kind}`, { title, time: format.duration(minutesBefore) }),
      body: details(occurrence),
    };
  };

  return {
    zone: schedule.zone,
    channels: {
      class: t('notify.channel.class'),
      firstClass: t('notify.channel.firstClass'),
      exam: t('notify.channel.exam'),
    },
    labels: {
      next: t('today.next'),
      now: t('today.now'),
      today: t('today.schedule'),
      free: t('today.free'),
      empty: t('today.emptyTitle'),
    },
    reminders: schedule.reminders.map((reminder) => ({
      kind: reminder.kind,
      at: `${reminder.date}T${reminder.time}`,
      ...describe(reminder),
    })),
    classes: schedule.days.flatMap((day) =>
      day.classes.map((c) => ({
        start: `${c.date}T${c.start}`,
        end: `${c.date}T${c.end}`,
        title: c.course.title,
        time: format.range(c.start, c.end),
        day: t(`weekday.long.${day.weekday}`),
        room: format.num(c.room ?? ''),
        color: c.course.color,
      })),
    ),
  };
}
