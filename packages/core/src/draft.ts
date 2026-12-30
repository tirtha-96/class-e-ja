import { fromMinutes, isTime, toMinutes } from './dates';
import {
  courseColor,
  type ClassKind,
  type ClassSession,
  type Course,
  type Exam,
  type ExamKind,
  type Weekday,
  type WeekType,
} from './types';

export type DraftField =
  'weekday' | 'date' | 'start' | 'end' | 'period' | 'title' | 'code' | 'teacher' | 'room';

/** One class being typed in or read by AI. Anything may still be missing or wrong. */
export interface DraftEntry {
  id: string;
  weekday?: Weekday;
  date?: string;
  start?: string;
  end?: string;
  /** Period number, for timetables that only number their columns. */
  period?: number;
  title?: string;
  code?: string;
  teacher?: string;
  room?: string;
  section?: string;
  group?: string;
  shift?: string;
  weekType?: WeekType;
  kind?: ClassKind;
  /** Fields that two AI passes read differently. */
  disputed?: DraftField[];
  /** Fields filled in from a ditto mark. */
  repeated?: DraftField[];
}

/** One exam being read by AI. Anything may still be missing or wrong. */
export interface DraftExam {
  id: string;
  kind?: ExamKind;
  title?: string;
  code?: string;
  date?: string;
  start?: string;
  end?: string;
  room?: string;
  section?: string;
  group?: string;
  shift?: string;
  /** Fields that two AI passes read differently. */
  disputed?: DraftField[];
}

export interface PeriodTime {
  period: number;
  start: string;
  end: string;
}

const DITTO = /^(?:〃|"|″|”|“|''|,,|„|-?do-?|ditto)\.?$/i;
const DITTO_FIELDS = ['start', 'end', 'title', 'code', 'teacher', 'room'] as const;

/** Replaces ditto marks with the value above. A mark with nothing above it becomes empty. */
export function resolveDittos(entries: DraftEntry[]): DraftEntry[] {
  const above = new Map<DraftField, string>();
  return entries.map((entry) => {
    const result: DraftEntry = { ...entry };
    const repeated: DraftField[] = [];
    for (const field of DITTO_FIELDS) {
      const value = result[field]?.trim();
      if (!value) continue;
      if (!DITTO.test(value)) {
        above.set(field, value);
        continue;
      }
      const previous = above.get(field);
      if (previous === undefined) {
        result[field] = '';
      } else {
        result[field] = previous;
        repeated.push(field);
      }
    }
    return repeated.length > 0 ? { ...result, repeated } : result;
  });
}

/** Fills missing times from the period legend. */
export function resolvePeriods(entries: DraftEntry[], legend: PeriodTime[]): DraftEntry[] {
  return entries.map((entry) => {
    const row = legend.find(({ period }) => period === entry.period);
    return row ? { ...entry, start: entry.start ?? row.start, end: entry.end ?? row.end } : entry;
  });
}

const COMPARED = ['weekday', 'date', 'start', 'end', 'title', 'code', 'room'] as const;

/** Marks fields where a second AI pass disagrees with the first. Entries are matched by id. */
export function markDisagreements<T extends DraftEntry | DraftExam>(first: T[], second: T[]): T[] {
  const normal = (value: unknown) => String(value).trim().toLowerCase();
  return first.map((entry) => {
    const other = second.find(({ id }) => id === entry.id);
    if (!other) return entry;
    const value = (row: T, field: (typeof COMPARED)[number]) => (row as DraftEntry)[field];
    const disputed = COMPARED.filter(
      (field) => normal(value(entry, field)) !== normal(value(other, field)),
    );
    return disputed.length > 0 ? { ...entry, disputed } : entry;
  });
}

/** Classes before 07:00 are nearly always an afternoon time written without PM. */
export function looksLikePm(time: string | undefined): boolean {
  return time !== undefined && isTime(time) && toMinutes(time) < 7 * 60;
}

/** "Fix all similar" for AM/PM mistakes. */
export function fixAmPm<T extends DraftEntry | DraftExam>(entries: T[]): T[] {
  return entries.map((entry) => {
    const result = { ...entry };
    for (const field of ['start', 'end'] as const) {
      const time = result[field];
      if (time && looksLikePm(time)) result[field] = fromMinutes(toMinutes(time) + 12 * 60);
    }
    return result;
  });
}

/** Two names for the same subject: case, spaces and hyphens do not count. */
export const subjectKey = (name: string) => name.toLowerCase().replace(/[\s-]+/g, '');

/** The course an exam belongs to, found by id, code or name. */
export function courseOfExam(
  exam: { courseId?: string; title?: string; code?: string },
  courses: Course[],
): Course | undefined {
  const names = [exam.code, exam.title].flatMap((name) => (name?.trim() ? subjectKey(name) : []));
  return (
    courses.find(({ id }) => id === exam.courseId) ??
    courses.find(({ code, title }) =>
      [code, title].some((name) => name && names.includes(subjectKey(name))),
    )
  );
}

/** Turns reviewed exams into exams to store. Incomplete ones and ones already stored are skipped. */
export function draftToExams(
  drafts: DraftExam[],
  existing: Exam[],
  courses: Course[],
  profileId: string,
  newId: () => string,
): Exam[] {
  const key = (exam: { title: string; date: string; start?: string }) =>
    [subjectKey(exam.title), exam.date, exam.start].join();
  const seen = new Set(existing.map(key));
  const exams: Exam[] = [];
  for (const draft of drafts) {
    const { date, start, end, room, kind } = draft;
    const course = courseOfExam(draft, courses);
    const title = draft.title?.trim() || course?.title || draft.code?.trim();
    if (!date || !title) continue;
    const exam: Exam = {
      id: newId(),
      profileId,
      kind: kind ?? 'other',
      title,
      date,
      ...(course ? { courseId: course.id } : {}),
      ...(start ? { start } : {}),
      ...(end ? { end } : {}),
      ...(room ? { room } : {}),
    };
    if (seen.has(key(exam))) continue;
    seen.add(key(exam));
    exams.push(exam);
  }
  return exams;
}

/** Turns reviewed entries into courses and sessions. Incomplete entries are skipped. */
export function draftToRoutine(
  entries: DraftEntry[],
  profileId: string,
  newId: () => string,
): { courses: Course[]; sessions: ClassSession[] } {
  const courses = new Map<string, Course>();
  const sessions: ClassSession[] = [];
  for (const { weekday, start, end, teacher, room, weekType, kind, ...entry } of entries) {
    const code = entry.code?.trim();
    const title = entry.title?.trim() || code;
    if (weekday === undefined || !start || !end || !title) continue;
    const key = subjectKey(code || title);
    const course = courses.get(key) ?? {
      id: newId(),
      profileId,
      title,
      color: courseColor(courses.size),
      alarmEnabled: true,
      ...(code ? { code } : {}),
      ...(teacher ? { teacher } : {}),
    };
    courses.set(key, course);
    sessions.push({
      id: newId(),
      profileId,
      courseId: course.id,
      weekday,
      start,
      end,
      weekType: weekType ?? 'both',
      kind: kind ?? 'lecture',
      ...(room ? { room } : {}),
    });
  }
  return { courses: [...courses.values()], sessions };
}
