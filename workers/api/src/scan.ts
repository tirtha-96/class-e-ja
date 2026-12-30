import {
  CLASS_KINDS,
  daysBetween,
  EXAM_KINDS,
  isIsoDate,
  markDisagreements,
  parseTime,
  resolveDittos,
  resolvePeriods,
  subjectKey,
  validate,
  validateExams,
  weekdayOf,
  type DraftEntry,
  type DraftExam,
  type PeriodTime,
  type Weekday,
} from '@class-e-ja/core';
import { ApiError, type Env } from './env';
import { askGemini } from './gemini';
import { scanPrompt, verifyPrompt, type ScanInput } from './prompt';

export interface ScanResult {
  sessions: DraftEntry[];
  exams: DraftExam[];
  courses: { code?: string; title?: string; teacher?: string }[];
  periodLegend?: PeriodTime[];
  confidence: number;
  /** Codes the app translates. */
  warnings: ('low_confidence' | 'checked_twice')[];
}

const MAX_ENTRIES = 600;
const SURE = 0.75;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null;

// The schema asks for the right shape, but a model is still outside input: check everything.
function reader(raw: Json) {
  const text = (key: string) => {
    const value = raw[key];
    return typeof value === 'string' && value.trim() ? value.trim().slice(0, 200) : undefined;
  };
  const integer = (key: string, min: number, max: number) => {
    const value = Number(raw[key] ?? NaN);
    return Number.isInteger(value) && value >= min && value <= max ? value : undefined;
  };
  // A ditto mark is not a time, but it has to survive until it is resolved.
  const time = (key: string) => {
    const value = text(key);
    return value && (parseTime(value) ?? value);
  };
  const date = text('date');
  // The app writes "Room" in front itself.
  const room = text('room')?.replace(/^(?:room|rm|রুম|কক্ষ)(?:\s*(?:no|নং|নম্বর))?[\s.:#-]+/i, '');
  return { text, integer, time, room, date: date && isIsoDate(date) ? date : undefined };
}

const known = <T extends object>(row: { [K in keyof T]: T[K] | undefined }): T =>
  Object.fromEntries(Object.entries(row).filter(([, value]) => value !== undefined)) as T;

/** "05/01" read in December is next January. Models get this wrong around New Year. */
function nearestYear(date: string, day: string): string {
  const year = Number(day.slice(0, 4));
  const distance = (other: string) => Math.abs(daysBetween(day, other));
  return [year - 1, year, year + 1]
    .map((y) => `${y}${date.slice(4)}`)
    .filter(isIsoDate)
    .reduce((best, other) => (distance(other) < distance(best) ? other : best), date);
}

function readExam(raw: Json, index: number, day: string): DraftExam {
  const { text, time, room, date } = reader(raw);
  return known<DraftExam>({
    id: text('id') ?? `x${index + 1}`,
    kind: EXAM_KINDS.find((value) => value === raw.kind),
    title: text('title'),
    code: text('code'),
    date: date && raw.yearGiven !== true ? nearestYear(date, day) : date,
    start: parseTime(time('start') ?? ''),
    end: parseTime(time('end') ?? ''),
    room: room || undefined,
    section: text('section'),
    group: text('group'),
    shift: text('shift'),
  });
}

function readEntry(raw: Json, index: number): DraftEntry {
  const { text, integer, time, room, date } = reader(raw);
  return known<DraftEntry>({
    id: text('id') ?? `e${index + 1}`,
    weekday: integer('weekday', 0, 6) as Weekday | undefined,
    date,
    start: time('start'),
    end: time('end'),
    period: integer('period', 0, 20),
    title: text('title'),
    code: text('code'),
    teacher: text('teacher'),
    room: room || undefined,
    section: text('section'),
    group: text('group'),
    shift: text('shift'),
    weekType: (['both', 'A', 'B'] as const).find((value) => value === raw.weekType),
    kind: CLASS_KINDS.find((value) => value === raw.kind),
  });
}

/** Ids tie issues and edits to rows, so a repeated one gets replaced. */
function withUniqueIds<T extends { id: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  return rows.map((row, i) => {
    const id = seen.has(row.id) ? `${row.id}-${i + 1}` : row.id;
    seen.add(id);
    return { ...row, id };
  });
}

/** A model sometimes returns an exam as a weekly class too. A real class has an end of its own. */
const isExamAgain = (entry: DraftEntry, exams: DraftExam[]) =>
  exams.some(
    ({ title, date, start, end }) =>
      subjectKey(title ?? '') === subjectKey(entry.title ?? '') &&
      date !== undefined &&
      weekdayOf(date) === entry.weekday &&
      start === entry.start &&
      end === entry.end,
  );

interface Reading {
  entries: DraftEntry[];
  exams: DraftExam[];
  periodLegend: PeriodTime[];
  confidence: number;
}

function readAnswer(value: unknown, day: string): Reading {
  const answer = isObject(value) ? value : {};
  const list = (key: string) =>
    Array.isArray(answer[key]) ? (answer[key] as unknown[]).filter(isObject) : [];
  const periodLegend = list('periodLegend').flatMap((row) => {
    const [start, end] = [parseTime(String(row.start)), parseTime(String(row.end))];
    const period = Number(row.period);
    return start && end && Number.isInteger(period) ? [{ period, start, end }] : [];
  });
  const rows = withUniqueIds(list('entries').slice(0, MAX_ENTRIES).map(readEntry));
  const exams = withUniqueIds(
    list('exams')
      .slice(0, MAX_ENTRIES)
      .map((row, i) => readExam(row, i, day)),
  );
  const confidence = Number(answer.confidence);
  return {
    entries: resolvePeriods(resolveDittos(rows), periodLegend).filter(
      (entry) => !isExamAgain(entry, exams),
    ),
    exams,
    periodLegend,
    confidence: confidence >= 0 && confidence <= 1 ? confidence : 0,
  };
}

function needsSecondLook(reading: Reading, day: string): boolean {
  const { entries, exams, periodLegend, confidence } = reading;
  // Weekends are unknown here, and they are only informational anyway.
  const issues = validate(entries, { weekendDays: [], periodLegend });
  // An unknown time or a routine from last month is normal for exams.
  const doubts = validateExams(exams, day).filter(
    ({ key }) => key !== 'missingStart' && key !== 'pastDate',
  );
  return (
    confidence < SURE || doubts.length > 0 || issues.some((issue) => issue.severity !== 'info')
  );
}

/** Combines both readings: fills gaps in the first, and marks whatever they disagree on. */
function combine<T extends DraftEntry | DraftExam>(first: T[], second: T[]): T[] {
  const byId = new Map(second.map((entry) => [entry.id, entry]));
  return markDisagreements(first, second).map((entry) => ({ ...byId.get(entry.id), ...entry }));
}

function listCourses(entries: DraftEntry[]): ScanResult['courses'] {
  const courses = new Map<string, ScanResult['courses'][number]>();
  for (const { code, title, teacher } of entries) {
    const key = (code ?? title ?? '').toLowerCase();
    if (!key || courses.has(key)) continue;
    courses.set(key, {
      ...(code ? { code } : {}),
      ...(title ? { title } : {}),
      ...(teacher ? { teacher } : {}),
    });
  }
  return [...courses.values()];
}

export async function scan(
  env: Env,
  input: ScanInput,
  userKey: string | undefined,
): Promise<{ result: ScanResult; models: string[] }> {
  const { images, day } = input;
  const first = await askGemini(env, scanPrompt(input), images, userKey);
  const models = [first.model];
  const reading = readAnswer(first.value, day);
  if (reading.entries.length === 0 && reading.exams.length === 0) throw new ApiError('no_routine');

  let { entries, exams } = reading;
  const warnings: ScanResult['warnings'] = [];
  if (reading.confidence < SURE) warnings.push('low_confidence');
  // Typed text is never hard to read: what is missing in it stays missing.
  if (images.length > 0 && needsSecondLook(reading, day)) {
    try {
      const second = await askGemini(env, verifyPrompt(entries, exams, day), images, userKey);
      models.push(second.model);
      const again = readAnswer(second.value, day);
      entries = combine(entries, again.entries);
      exams = combine(exams, again.exams);
      warnings.push('checked_twice');
    } catch {
      // The first reading is still useful: the student reviews everything before saving.
    }
  }
  return {
    result: {
      sessions: entries,
      exams,
      courses: listCourses(entries),
      ...(reading.periodLegend.length > 0 ? { periodLegend: reading.periodLegend } : {}),
      confidence: reading.confidence,
      warnings,
    },
    models,
  };
}
