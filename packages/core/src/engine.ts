import {
  addDays,
  dateInZone,
  daysBetween,
  instantOf,
  startOfWeek,
  toMinutes,
  weekdayOf,
  zoneOf,
} from './dates';
import type { ClassKind, ClassSession, Course, Exam, Override, Profile } from './types';

/** Everything the engine needs to know about one routine. */
export interface Routine {
  profile: Profile;
  courses: Course[];
  sessions: ClassSession[];
  overrides: Override[];
  exams: Exam[];
}

export interface EngineOptions {
  now: Date;
  deviceZone: string;
  vacationUntil?: string | undefined;
}

export interface Occurrence {
  /** Stable id for one class on one date. */
  key: string;
  sessionId?: string;
  course: Course;
  date: string;
  start: string;
  end: string;
  startAt: Date;
  endAt: Date;
  room?: string;
  kind: ClassKind;
  change?: 'reschedule' | 'extra';
  note?: string;
}

export type TimelineItem =
  | { type: 'class'; occurrence: Occurrence }
  | { type: 'break'; start: string; end: string; minutes: number };

export interface DayPlan {
  date: string;
  weekday: number;
  weekType: 'A' | 'B' | undefined;
  isWeekend: boolean;
  isVacation: boolean;
  classes: Occurrence[];
}

export interface TodayView extends DayPlan {
  timeline: TimelineItem[];
  current: Occurrence | undefined;
  /** The next class to start, today or on a later day. */
  next: Occurrence | undefined;
}

/** Two weeks and a day, so a class held only in Week A or B is always found. */
const SEARCH_DAYS = 15;

/** Week A or B for a date, or undefined when the routine does not alternate. */
export function weekTypeOf(profile: Profile, date: string): 'A' | 'B' | undefined {
  if (profile.weekMode !== 'AB' || !profile.weekAnchorDate) return undefined;
  const days = daysBetween(
    startOfWeek(profile.weekAnchorDate, profile.weekStartsOn),
    startOfWeek(date, profile.weekStartsOn),
  );
  return (days / 7) % 2 === 0 ? 'A' : 'B';
}

export function planDay(routine: Routine, date: string, options: EngineOptions): DayPlan {
  const { profile } = routine;
  const zone = zoneOf(profile, options.deviceZone);
  const weekday = weekdayOf(date);
  const weekType = weekTypeOf(profile, date);
  const isVacation = options.vacationUntil !== undefined && date < options.vacationUntil;
  const plan: DayPlan = {
    date,
    weekday,
    weekType,
    isWeekend: profile.weekendDays.includes(weekday),
    isVacation,
    classes: [],
  };
  if (isVacation) return plan;

  const courses = new Map(routine.courses.map((course) => [course.id, course]));
  const overrides = routine.overrides.filter((override) => override.date === date);

  const add = (
    id: string,
    courseId: string | undefined,
    time: { start: string; end: string },
    details: Pick<Occurrence, 'kind' | 'sessionId' | 'change'>,
    room: string | undefined,
    note: string | undefined,
  ) => {
    const course = courses.get(courseId ?? '');
    if (!course) return;
    const place = room ?? course.room;
    plan.classes.push({
      ...details,
      key: `${id}@${date}`,
      course,
      date,
      start: time.start,
      end: time.end,
      startAt: instantOf(date, time.start, zone),
      endAt: instantOf(date, time.end, zone),
      ...(place ? { room: place } : {}),
      ...(note ? { note } : {}),
    });
  };

  // A cancel without a session cancels all of the day's regular classes.
  const dayCancelled = overrides.some((o) => o.action === 'cancel' && !o.sessionId);
  for (const session of dayCancelled ? [] : routine.sessions) {
    if (session.weekday !== weekday) continue;
    if (weekType && session.weekType !== 'both' && session.weekType !== weekType) continue;
    const changes = overrides.filter((o) => o.sessionId === session.id);
    if (changes.some((o) => o.action === 'cancel')) continue;
    const details = { sessionId: session.id, kind: session.kind };
    const moved = changes.find((o) => o.action === 'reschedule');
    if (moved) {
      const time = { start: moved.start ?? session.start, end: moved.end ?? session.end };
      const change = { ...details, change: 'reschedule' as const };
      add(session.id, session.courseId, time, change, session.room, moved.note);
    } else {
      add(session.id, session.courseId, session, details, session.room, undefined);
    }
  }
  for (const { id, action, courseId, start, end, note } of overrides) {
    if (action !== 'extra' || !start || !end) continue;
    add(id, courseId, { start, end }, { kind: 'other', change: 'extra' }, undefined, note);
  }

  plan.classes.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  return plan;
}

/** Classes in order, with the gaps between them. Overlapping classes never create a gap. */
export function withBreaks(classes: Occurrence[]): TimelineItem[] {
  const items: TimelineItem[] = [];
  let busyUntil = '';
  for (const occurrence of classes) {
    if (busyUntil && occurrence.start > busyUntil) {
      items.push({
        type: 'break',
        start: busyUntil,
        end: occurrence.start,
        minutes: toMinutes(occurrence.start) - toMinutes(busyUntil),
      });
    }
    items.push({ type: 'class', occurrence });
    if (occurrence.end > busyUntil) busyUntil = occurrence.end;
  }
  return items;
}

function todayOf(routine: Routine, options: EngineOptions): string {
  return dateInZone(options.now, zoneOf(routine.profile, options.deviceZone));
}

/** Plans for `count` days, starting today. */
export function upcomingDays(routine: Routine, options: EngineOptions, count: number): DayPlan[] {
  const today = todayOf(routine, options);
  return Array.from({ length: count }, (_, i) => planDay(routine, addDays(today, i), options));
}

export function nextClass(routine: Routine, options: EngineOptions): Occurrence | undefined {
  const today = todayOf(routine, options);
  // During a vacation, start looking on the day classes resume.
  const resumes = options.vacationUntil ?? today;
  const from = resumes > today ? resumes : today;
  for (let i = 0; i < SEARCH_DAYS; i++) {
    const { classes } = planDay(routine, addDays(from, i), options);
    const found = classes.find((occurrence) => occurrence.startAt > options.now);
    if (found) return found;
  }
  return undefined;
}

export function todayView(routine: Routine, options: EngineOptions): TodayView {
  const plan = planDay(routine, todayOf(routine, options), options);
  return {
    ...plan,
    timeline: withBreaks(plan.classes),
    current: plan.classes.find((c) => c.startAt <= options.now && options.now < c.endAt),
    next: nextClass(routine, options),
  };
}

export function sortExams(exams: Exam[]): Exam[] {
  const key = (exam: Exam) => `${exam.date} ${exam.start ?? ''}`;
  return [...exams].sort((a, b) => key(a).localeCompare(key(b)));
}

/** Exams that are today or later, soonest first, with whole calendar days left. */
export function examCountdowns(
  routine: Routine,
  options: EngineOptions,
): { exam: Exam; daysLeft: number }[] {
  const today = todayOf(routine, options);
  return sortExams(routine.exams)
    .filter((exam) => exam.date >= today)
    .map((exam) => ({ exam, daysLeft: daysBetween(today, exam.date) }));
}
