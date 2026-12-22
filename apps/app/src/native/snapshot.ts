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

type Channel = 'classes' | 'alarm' | 'exam';

/** The JSON read by `Snapshot.kt`. Times are local to `zone`; text is ready to show. */
export interface Snapshot {
  zone: string;
  channels: Record<Channel, string>;
  labels: Record<'now' | 'next' | 'then' | 'empty' | 'stop', string>;
  reminders: {
    channel: Channel;
    /** One class keeps one notification: "has started" replaces "in 10 minutes". */
    group: string;
    at: string;
    until: string;
    title: string;
    body: string;
    /** Without the exact-alarm permission, a little early is better than too late. */
    mayBeEarly?: boolean;
  }[];
  classes: {
    start: string;
    end: string;
    title: string;
    time: string;
    from: string;
    day: string;
    room: string;
    teacher: string;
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
  const roomText = (room: string | undefined) =>
    room ? t('notify.room', { room: format.num(room) }) : '';
  const join = (...parts: string[]) => parts.filter(Boolean).join(', ');

  const describe = (reminder: Reminder): Omit<Snapshot['reminders'][number], 'at'> => {
    if (reminder.kind === 'exam') {
      const { exam } = reminder;
      return {
        channel: 'exam',
        group: `exam-${exam.id}`,
        until: `${exam.date}T00:00`,
        title: t('notify.exam', { title: exam.title }),
        body: join(
          exam.start ? format.time(exam.start) : format.date(exam.date),
          roomText(exam.room),
        ),
      };
    }
    const { occurrence, kind } = reminder;
    const { date, start, end, room, key, course }: Occurrence = occurrence;
    if (kind === 'start') {
      const { next } = reminder;
      return {
        channel: 'classes',
        group: key,
        until: `${date}T${end}`,
        title: t('notify.start', { title: course.title }),
        body: join(
          roomText(room),
          t('notify.until', { time: format.time(end) }),
          next ? t('notify.then', { title: next.course.title, time: format.time(next.start) }) : '',
        ),
      };
    }
    const isAlarm = kind === 'firstClass' || settings.reminderStyle === 'alarm';
    return {
      channel: isAlarm ? 'alarm' : 'classes',
      group: kind === 'firstClass' ? `first-${key}` : key,
      // Once class has started, "in 10 minutes" is wrong.
      until: `${date}T${start}`,
      title: t(`notify.${kind}`, {
        title: course.title,
        time: format.duration(reminder.minutesBefore),
      }),
      body: join(format.time(start), roomText(room)),
      mayBeEarly: true,
    };
  };

  return {
    zone: schedule.zone,
    channels: {
      classes: t('notify.channel.classes'),
      alarm: t('notify.channel.alarm'),
      exam: t('notify.channel.exam'),
    },
    labels: {
      now: t('today.now'),
      next: t('today.next'),
      then: t('today.thenLabel'),
      empty: t('today.emptyTitle'),
      stop: t('notify.stop'),
    },
    reminders: schedule.reminders.map((reminder) => ({
      at: `${reminder.date}T${reminder.time}`,
      ...describe(reminder),
    })),
    classes: schedule.days.flatMap((day) =>
      day.classes.map((c) => ({
        start: `${c.date}T${c.start}`,
        end: `${c.date}T${c.end}`,
        title: c.course.title,
        time: format.range(c.start, c.end),
        from: format.time(c.start),
        day: t(`weekday.long.${day.weekday}`),
        room: roomText(c.room),
        teacher: c.course.teacher ?? '',
      })),
    ),
  };
}
