export const INSTITUTION_TYPES = [
  'school',
  'college',
  'university',
  'madrasa',
  'polytechnic',
  'medical',
  'coaching',
  'other',
] as const;
export type InstitutionType = (typeof INSTITUTION_TYPES)[number];

export const CLASS_KINDS = ['lecture', 'lab', 'tutorial', 'other'] as const;
export type ClassKind = (typeof CLASS_KINDS)[number];

export const EXAM_KINDS = [
  'quiz',
  'classTest',
  'midterm',
  'final',
  'practical',
  'viva',
  'assignment',
  'other',
] as const;
export type ExamKind = (typeof EXAM_KINDS)[number];

/** 0 = Sunday … 6 = Saturday, like `Date.getDay()`. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type WeekType = 'both' | 'A' | 'B';

export interface Profile {
  id: string;
  name: string;
  institutionType: InstitutionType;
  institutionName?: string;
  section?: string;
  group?: string;
  shift?: string;
  weekMode: 'single' | 'AB';
  /** ISO date that falls in a "Week A". */
  weekAnchorDate?: string;
  weekStartsOn: 6 | 0 | 1;
  weekendDays: number[];
  timezone: 'Asia/Dhaka' | 'device';
  /** This routine stays silent. All others remind, whichever one is on the screen. */
  remindersOff?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Course {
  id: string;
  profileId: string;
  code?: string;
  title: string;
  teacher?: string;
  room?: string;
  color: string;
  alarmEnabled: boolean;
}

export interface ClassSession {
  id: string;
  profileId: string;
  courseId: string;
  weekday: Weekday;
  /** HH:mm, 24-hour. */
  start: string;
  end: string;
  room?: string;
  weekType: WeekType;
  kind: ClassKind;
}

export interface Exam {
  id: string;
  profileId: string;
  courseId?: string;
  kind: ExamKind;
  title: string;
  date: string;
  start?: string;
  end?: string;
  room?: string;
}

export interface Override {
  id: string;
  profileId: string;
  date: string;
  action: 'cancel' | 'reschedule' | 'extra';
  sessionId?: string;
  start?: string;
  end?: string;
  courseId?: string;
  note?: string;
}

export interface ExamReminders {
  /** 0 turns them off. */
  timesPerDay: 0 | 1 | 2;
  /** How many days before the exam they start. 0 is only the day itself. */
  daysBefore: number;
  morning: string;
  evening: string;
}

export interface Settings {
  language: 'bn' | 'en';
  banglaNumerals: boolean;
  theme: 'system' | 'light' | 'dark';
  /** 0 turns the reminder before class off. */
  reminderMinutesBefore: number;
  /** What the reminder before class does. The one at the start is always a notification. */
  reminderStyle: 'notify' | 'alarm';
  startNotification: boolean;
  firstClassAlarm: { enabled: boolean; minutesBefore: number };
  examReminders: ExamReminders;
  /** Classes resume on this ISO date. */
  vacationUntil?: string;
  activeProfileId?: string;
}

export const DEFAULT_SETTINGS: Settings = {
  language: 'bn',
  banglaNumerals: true,
  theme: 'system',
  reminderMinutesBefore: 10,
  reminderStyle: 'notify',
  startNotification: true,
  firstClassAlarm: { enabled: false, minutesBefore: 60 },
  examReminders: { timesPerDay: 1, daysBefore: 1, morning: '08:00', evening: '20:00' },
};

/** Dark enough for white text on top (WCAG AA). */
export const COURSE_COLORS = [
  '#4F46E5',
  '#0F766E',
  '#B45309',
  '#BE185D',
  '#1D4ED8',
  '#15803D',
  '#7E22CE',
  '#B91C1C',
  '#0E7490',
  '#4D7C0F',
] as const;

export function courseColor(index: number): string {
  return COURSE_COLORS[index % COURSE_COLORS.length] as string;
}
