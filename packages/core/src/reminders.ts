import { addDays, daysBetween, fromMinutes, instantOf, toMinutes, zoneOf } from './dates';
import {
  sortExams,
  upcomingDays,
  type DayPlan,
  type EngineOptions,
  type Occurrence,
  type Routine,
} from './engine';
import type { Exam, Settings } from './types';

/** On the day itself, the second reminder comes this long before the first exam. */
export const EXAM_SOON_MINUTES = 60;

export interface NearExam {
  exam: Exam;
  daysLeft: number;
}

/** A reminder at a local date and time, in the routine's timezone. */
export type Reminder = { date: string; time: string } & (
  | { kind: 'class' | 'firstClass'; occurrence: Occurrence; minutesBefore: number }
  /** The class starts now. `next` is the class after it on the same day. */
  | { kind: 'start'; occurrence: Occurrence; next: Occurrence | undefined }
  /** Everything coming up, soonest first, in one message. Never empty. */
  | { kind: 'exams'; exams: NearExam[] }
  | { kind: 'examSoon'; exam: Exam; minutesBefore: number }
);

export interface Schedule {
  /** "device" follows the phone, so native code recalculates it when the zone changes. */
  zone: string;
  days: DayPlan[];
  reminders: Reminder[];
}

function before(date: string, time: string, minutes: number): { date: string; time: string } {
  const total = toMinutes(time) - minutes;
  return total >= 0
    ? { date, time: fromMinutes(total) }
    : { date: addDays(date, -1), time: fromMinutes(total + 24 * 60) };
}

/**
 * One or two reminders a day while an exam is near. On the exam day the first comes in the morning,
 * and the second an hour before the exam.
 */
function examReminders(
  routine: Routine,
  { timesPerDay, daysBefore, morning, evening }: Settings['examReminders'],
  dates: string[],
): Reminder[] {
  if (timesPerDay === 0) return [];
  const sorted = sortExams(routine.exams);
  return dates.flatMap((date): Reminder[] => {
    const near = sorted
      .map((exam) => ({ exam, daysLeft: daysBetween(date, exam.date) }))
      .filter(({ daysLeft }) => daysLeft >= 0 && daysLeft <= daysBefore);
    const later = near.filter(({ daysLeft }) => daysLeft > 0);
    if (near.length === 0) return [];
    if (near.length === later.length) {
      const times = timesPerDay === 2 ? [morning, evening] : [evening];
      return times.map((time) => ({ kind: 'exams', exams: near, date, time }));
    }
    const first = near.find(({ exam, daysLeft }) => daysLeft === 0 && exam.start)?.exam;
    const soon =
      first?.start && fromMinutes(Math.max(0, toMinutes(first.start) - EXAM_SOON_MINUTES));
    // An early exam moves the morning reminder forward, or it would come too late.
    const time = soon && soon < morning ? soon : morning;
    const list: Reminder[] = [{ kind: 'exams', exams: near, date, time }];
    if (timesPerDay === 2) {
      if (first && soon && soon > time) {
        const minutesBefore = EXAM_SOON_MINUTES;
        list.push({ kind: 'examSoon', exam: first, minutesBefore, date, time: soon });
      } else if (later.length > 0) {
        list.push({ kind: 'exams', exams: later, date, time: evening });
      }
    }
    return list;
  });
}

/** Everything native code needs for the next `dayCount` days. */
export function buildSchedule(
  routine: Routine,
  settings: Settings,
  options: EngineOptions,
  dayCount: number,
): Schedule {
  const days = upcomingDays(routine, options, dayCount);
  const reminders: Reminder[] = [];
  const { reminderMinutesBefore, startNotification, firstClassAlarm } = settings;

  for (const { date, classes } of days) {
    const [first] = classes;
    if (first && firstClassAlarm.enabled) {
      const { minutesBefore } = firstClassAlarm;
      reminders.push({
        kind: 'firstClass',
        occurrence: first,
        minutesBefore,
        ...before(date, first.start, minutesBefore),
      });
    }
    for (const occurrence of classes) {
      if (!occurrence.course.alarmEnabled) continue;
      if (reminderMinutesBefore > 0) {
        reminders.push({
          kind: 'class',
          occurrence,
          minutesBefore: reminderMinutesBefore,
          ...before(date, occurrence.start, reminderMinutesBefore),
        });
      }
      if (startNotification) {
        const next = classes.find((other) => other.start > occurrence.start);
        reminders.push({ kind: 'start', occurrence, next, date, time: occurrence.start });
      }
    }
  }

  const awake = days.filter((day) => !day.isVacation).map((day) => day.date);
  reminders.push(...examReminders(routine, settings.examReminders, awake));

  const zone = routine.profile.timezone;
  const now = options.now.getTime();
  const at = ({ date, time }: Reminder) =>
    instantOf(date, time, zoneOf(routine.profile, options.deviceZone)).getTime();
  return {
    zone,
    days,
    reminders: reminders.filter((r) => at(r) > now).sort((a, b) => at(a) - at(b)),
  };
}
