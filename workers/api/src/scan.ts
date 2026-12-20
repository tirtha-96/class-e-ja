import {
  CLASS_KINDS,
  isIsoDate,
  markDisagreements,
  parseTime,
  resolveDittos,
  resolvePeriods,
  validate,
  type DraftEntry,
  type InstitutionType,
  type PeriodTime,
} from '@class-e-ja/core';
import { ApiError, type Env } from './env';
import { askGemini, type Image } from './gemini';
import { scanPrompt, verifyPrompt } from './prompt';

export interface ScanResult {
  sessions: DraftEntry[];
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
function readEntry(raw: Json, index: number): DraftEntry {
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
  const entry = {
    id: text('id') ?? `e${index + 1}`,
    weekday: integer('weekday', 0, 6),
    date: date && isIsoDate(date) ? date : undefined,
    start: time('start'),
    end: time('end'),
    period: integer('period', 0, 20),
    title: text('title'),
    code: text('code'),
    teacher: text('teacher'),
    room: text('room'),
    section: text('section'),
    group: text('group'),
    shift: text('shift'),
    weekType: (['both', 'A', 'B'] as const).find((value) => value === raw.weekType),
    kind: CLASS_KINDS.find((value) => value === raw.kind),
  };
  return Object.fromEntries(
    Object.entries(entry).filter(([, value]) => value !== undefined),
  ) as unknown as DraftEntry;
}

interface Reading {
  entries: DraftEntry[];
  periodLegend: PeriodTime[];
  confidence: number;
}

function readAnswer(value: unknown): Reading {
  const answer = isObject(value) ? value : {};
  const list = (key: string) =>
    Array.isArray(answer[key]) ? (answer[key] as unknown[]).filter(isObject) : [];
  const periodLegend = list('periodLegend').flatMap((row) => {
    const [start, end] = [parseTime(String(row.start)), parseTime(String(row.end))];
    const period = Number(row.period);
    return start && end && Number.isInteger(period) ? [{ period, start, end }] : [];
  });
  const seen = new Set<string>();
  const rows = list('entries')
    .slice(0, MAX_ENTRIES)
    .map((raw, i) => {
      const entry = readEntry(raw, i);
      // Ids tie issues and edits to rows, so a repeated one gets replaced.
      const id = seen.has(entry.id) ? `${entry.id}-${i + 1}` : entry.id;
      seen.add(id);
      return { ...entry, id };
    });
  const confidence = Number(answer.confidence);
  return {
    entries: resolvePeriods(resolveDittos(rows), periodLegend),
    periodLegend,
    confidence: confidence >= 0 && confidence <= 1 ? confidence : 0,
  };
}

function needsSecondLook({ entries, periodLegend, confidence }: Reading): boolean {
  // Weekends are unknown here, and they are only informational anyway.
  const issues = validate(entries, { weekendDays: [], periodLegend });
  return confidence < SURE || issues.some((issue) => issue.severity !== 'info');
}

/** Combines both readings: fills gaps in the first, and marks whatever they disagree on. */
function combine(first: DraftEntry[], second: DraftEntry[]): DraftEntry[] {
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
  images: Image[],
  institutionType: InstitutionType,
  hints: string,
  userKey: string | undefined,
): Promise<{ result: ScanResult; models: string[] }> {
  const first = await askGemini(env, scanPrompt(institutionType, hints), images, userKey);
  const models = [first.model];
  const reading = readAnswer(first.value);
  if (reading.entries.length === 0) throw new ApiError('no_routine');

  let { entries } = reading;
  const warnings: ScanResult['warnings'] = [];
  if (reading.confidence < SURE) warnings.push('low_confidence');
  if (needsSecondLook(reading)) {
    try {
      const second = await askGemini(env, verifyPrompt(entries), images, userKey);
      models.push(second.model);
      entries = combine(entries, readAnswer(second.value).entries);
      warnings.push('checked_twice');
    } catch {
      // The first reading is still useful: the student reviews everything before saving.
    }
  }
  return {
    result: {
      sessions: entries,
      courses: listCourses(entries),
      ...(reading.periodLegend.length > 0 ? { periodLegend: reading.periodLegend } : {}),
      confidence: reading.confidence,
      warnings,
    },
    models,
  };
}
