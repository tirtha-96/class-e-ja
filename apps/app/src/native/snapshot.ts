import {
  buildSchedule,
  type EngineOptions,
  type Exam,
  type NearExam,
  type Occurrence,
  type Reminder,
  type Routine,
  type Settings,
} from '@class-e-ja/core';
import type { TFunction } from 'i18next';
import { profileName } from '../data/profiles';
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
    /** Only when it differs from the zone of the snapshot. */
    zone?: string;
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
    zone?: string;
  }[];
}

/** "Physics: midterm in 3 days", for the screen and for notifications. */
export function examText(t: TFunction, format: Format, { exam, daysLeft }: NearExam): string {
  const when =
    daysLeft === 0
      ? t('exam.today')
      : daysLeft === 1
        ? t('exam.tomorrow')
        : t('exam.inDays', { n: format.num(daysLeft), count: daysLeft });
  return t('notify.exam', { when, kind: t(`examKind.${exam.kind}`), title: exam.title });
}

/**
 * The first routine is the one on the screen. The widget always shows it, even when it is silent;
 * the others are included unless their reminders are off.
 */
export function createSnapshot(
  routines: [Routine, ...Routine[]],
  settings: Settings,
  options: EngineOptions,
  t: TFunction,
  format: Format,
): Snapshot {
  const zone = routines[0].profile.timezone;
  const included = routines.filter(({ profile }, i) => i === 0 || !profile.remindersOff);
  const parts = included.map((routine) => {
    const { profile } = routine;
    const schedule = buildSchedule(routine, settings, options, SNAPSHOT_DAYS);
    const own = profile.timezone === zone ? {} : { zone: profile.timezone };
    return { profile, schedule, own, name: included.length > 1 ? profileName(t, profile) : '' };
  });
  const roomText = (room: string | undefined) =>
    room ? t('notify.room', { room: format.num(room) }) : '';
  const join = (...parts: string[]) => parts.filter(Boolean).join(', ');

  const examPlace = (exam: Exam) =>
    join(exam.start ? format.time(exam.start) : format.date(exam.date), roomText(exam.room));

  const describe = (
    reminder: Reminder,
    profileId: string,
  ): Omit<Snapshot['reminders'][number], 'at'> => {
    if (reminder.kind === 'exams') {
      const [first, ...others] = reminder.exams as [NearExam, ...NearExam[]];
      const { exam, daysLeft } = first;
      const start = daysLeft === 0 ? exam.start : undefined;
      return {
        channel: 'exam',
        // Each reminder of the day replaces the one before it.
        group: `exams-${profileId}`,
        until: `${reminder.date}T${start && start > reminder.time ? start : '23:59'}`,
        title: examText(t, format, first),
        body: [examPlace(exam), ...others.map((other) => examText(t, format, other))].join('\n'),
        mayBeEarly: true,
      };
    }
    if (reminder.kind === 'examSoon') {
      const { exam, minutesBefore } = reminder;
      return {
        channel: 'exam',
        group: `exams-${profileId}`,
        until: `${exam.date}T${exam.start ?? '23:59'}`,
        title: t('notify.examSoon', {
          title: exam.title,
          kind: t(`examKind.${exam.kind}`),
          time: format.duration(minutesBefore),
        }),
        body: examPlace(exam),
        mayBeEarly: true,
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
    zone,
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
    reminders: parts.flatMap(({ profile, schedule, own, name }) =>
      (profile.remindersOff ? [] : schedule.reminders).map((reminder) => {
        const text = describe(reminder, profile.id);
        return {
          at: `${reminder.date}T${reminder.time}`,
          ...text,
          body: join(text.body, name),
          ...own,
        };
      }),
    ),
    classes: parts.flatMap(({ schedule, own }) =>
      schedule.days.flatMap((day) =>
        day.classes.map((c) => ({
          start: `${c.date}T${c.start}`,
          end: `${c.date}T${c.end}`,
          title: c.course.title,
          time: format.range(c.start, c.end),
          from: format.time(c.start),
          day: t(`weekday.long.${day.weekday}`),
          room: roomText(c.room),
          teacher: c.course.teacher ?? '',
          ...own,
        })),
      ),
    ),
  };
}
