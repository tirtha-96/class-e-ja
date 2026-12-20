import { addDays, fromMinutes, instantOf, toMinutes, zoneOf } from './dates';
import {
  examCountdowns,
  upcomingDays,
  type DayPlan,
  type EngineOptions,
  type Occurrence,
  type Routine,
} from './engine';
import type { Exam, Settings } from './types';

/** Exam reminders arrive in the evening, while there is still time to pack a bag. */
export const EXAM_REMINDER_TIME = '20:00';

/** A reminder at a local date and time, in the routine's timezone. */
export type Reminder = { date: string; time: string } & (
  | { kind: 'class' | 'firstClass'; occurrence: Occurrence; minutesBefore: number }
  | { kind: 'exam'; exam: Exam }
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

/** Everything native code needs for the next `dayCount` days. */
export function buildSchedule(
  routine: Routine,
  settings: Settings,
  options: EngineOptions,
  dayCount: number,
): Schedule {
  const days = upcomingDays(routine, options, dayCount);
  const reminders: Reminder[] = [];
  const { reminderMinutesBefore, firstClassAlarm } = settings;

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
    // 0 minutes turns class reminders off.
    for (const occurrence of reminderMinutesBefore > 0 ? classes : []) {
      if (!occurrence.course.alarmEnabled) continue;
      reminders.push({
        kind: 'class',
        occurrence,
        minutesBefore: reminderMinutesBefore,
        ...before(date, occurrence.start, reminderMinutesBefore),
      });
    }
  }

  if (settings.examEveReminder) {
    for (const { exam } of examCountdowns(routine, options)) {
      const date = addDays(exam.date, -1);
      if (options.vacationUntil && date < options.vacationUntil) continue;
      reminders.push({ kind: 'exam', exam, date, time: EXAM_REMINDER_TIME });
    }
  }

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
