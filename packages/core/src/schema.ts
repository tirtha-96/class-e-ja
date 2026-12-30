import { isIsoDate, isTime } from './dates';
import {
  CLASS_KINDS,
  DEFAULT_SETTINGS,
  EXAM_KINDS,
  INSTITUTION_TYPES,
  type ClassSession,
  type Course,
  type Exam,
  type ExamReminders,
  type Override,
  type Profile,
  type Settings,
} from './types';

export type DataErrorCode =
  'invalid_data' | 'newer_version' | 'bad_checksum' | 'wrong_file' | 'too_large';

/** Thrown for data that cannot be read. The app translates `code`. */
export class DataError extends Error {
  readonly code: DataErrorCode;

  constructor(code: DataErrorCode) {
    super(code);
    this.name = 'DataError';
    this.code = code;
  }
}

// Small parsers for data from outside: links, files and backups.
// They keep only known fields, so nothing unexpected is ever stored.
export type Parser<T> = (value: unknown) => T;

function check<T>(ok: (value: unknown) => boolean): Parser<T> {
  return (value) => {
    if (!ok(value)) throw new DataError('invalid_data');
    return value as T;
  };
}

const MAX_TEXT = 200;
const MAX_ITEMS = 2000;

const matching = (ok: (value: string) => boolean) =>
  check<string>((v) => typeof v === 'string' && v.length <= MAX_TEXT && ok(v));
const text = matching(() => true);
const id = matching((v) => v !== '');
const date = matching(isIsoDate);
const time = matching(isTime);
const color = matching((v) => /^#[0-9a-f]{6}$/i.test(v));
const bool = check<boolean>((v) => typeof v === 'boolean');
const minutes = check<number>((v) => Number.isInteger(v) && Number(v) >= 0 && Number(v) <= 1440);
const oneOf = <T>(values: readonly T[]) => check<T>((v) => values.includes(v as T));

export function list<T>(parse: Parser<T>): Parser<T[]> {
  return (value) => {
    if (!Array.isArray(value) || value.length > MAX_ITEMS) throw new DataError('invalid_data');
    return value.map(parse);
  };
}

function optional<T>(parse: Parser<T>): Parser<T | undefined> {
  return (value) => (value === undefined || value === null ? undefined : parse(value));
}

/** For fields added later: older files do not have them. */
function withDefault<T>(parse: Parser<T>, fallback: T): Parser<T> {
  return (value) => (value === undefined ? fallback : parse(value));
}

export function object<T extends object>(shape: {
  [K in keyof Required<T>]: Parser<T[K] | (undefined extends T[K] ? undefined : never)>;
}): Parser<T> {
  return (value) => {
    if (typeof value !== 'object' || value === null) throw new DataError('invalid_data');
    const result: Record<string, unknown> = {};
    for (const [key, parse] of Object.entries<Parser<unknown>>(shape)) {
      const parsed = parse((value as Record<string, unknown>)[key]);
      if (parsed !== undefined) result[key] = parsed;
    }
    return result as T;
  };
}

const weekday = oneOf([0, 1, 2, 3, 4, 5, 6] as const);

export const parseProfile = object<Profile>({
  id,
  name: text,
  institutionType: oneOf(INSTITUTION_TYPES),
  institutionName: optional(text),
  section: optional(text),
  group: optional(text),
  shift: optional(text),
  weekMode: oneOf(['single', 'AB'] as const),
  weekAnchorDate: optional(date),
  weekStartsOn: oneOf([6, 0, 1] as const),
  weekendDays: list<number>(weekday),
  timezone: oneOf(['Asia/Dhaka', 'device'] as const),
  remindersOff: optional(bool),
  createdAt: text,
  updatedAt: text,
});

export const parseCourse = object<Course>({
  id,
  profileId: id,
  code: optional(text),
  title: text,
  teacher: optional(text),
  room: optional(text),
  color,
  alarmEnabled: bool,
});

const sessionShape = object<ClassSession>({
  id,
  profileId: id,
  courseId: id,
  weekday,
  start: time,
  end: time,
  room: optional(text),
  weekType: oneOf(['both', 'A', 'B'] as const),
  kind: oneOf(CLASS_KINDS),
});

export const parseSession: Parser<ClassSession> = (value) => {
  const session = sessionShape(value);
  if (session.end <= session.start) throw new DataError('invalid_data');
  return session;
};

export const parseExam = object<Exam>({
  id,
  profileId: id,
  courseId: optional(id),
  kind: withDefault(oneOf(EXAM_KINDS), 'other'),
  title: text,
  date,
  start: optional(time),
  end: optional(time),
  room: optional(text),
});

export const parseOverride = object<Override>({
  id,
  profileId: id,
  date,
  action: oneOf(['cancel', 'reschedule', 'extra'] as const),
  sessionId: optional(id),
  start: optional(time),
  end: optional(time),
  courseId: optional(id),
  note: optional(text),
});

export const parseSettings = object<Settings>({
  language: oneOf(['bn', 'en'] as const),
  banglaNumerals: bool,
  theme: oneOf(['system', 'light', 'dark'] as const),
  reminderMinutesBefore: minutes,
  reminderStyle: withDefault(oneOf(['notify', 'alarm'] as const), DEFAULT_SETTINGS.reminderStyle),
  startNotification: withDefault(bool, DEFAULT_SETTINGS.startNotification),
  firstClassAlarm: object<Settings['firstClassAlarm']>({ enabled: bool, minutesBefore: minutes }),
  examReminders: withDefault(
    object<ExamReminders>({
      timesPerDay: oneOf([0, 1, 2] as const),
      daysBefore: check<number>((v) => Number.isInteger(v) && Number(v) >= 0 && Number(v) <= 30),
      morning: time,
      evening: time,
    }),
    DEFAULT_SETTINGS.examReminders,
  ),
  vacationUntil: optional(date),
  activeProfileId: optional(id),
});
