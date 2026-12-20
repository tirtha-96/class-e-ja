import { isIsoDate, isTime, toMinutes, weekdayOf } from './dates';
import { looksLikePm, type DraftEntry, type DraftField, type PeriodTime } from './draft';

/** red blocks saving, amber asks for a look, info only explains. */
export type Severity = 'red' | 'amber' | 'info';

export type IssueKey =
  | 'missingWeekday'
  | 'weekdayDateMismatch'
  | 'missingStart'
  | 'missingEnd'
  | 'missingTitle'
  | 'endBeforeStart'
  | 'periodWithoutLegend'
  | 'probablyPm'
  | 'unusualHours'
  | 'overlap'
  | 'tooShort'
  | 'tooLong'
  | 'missingCode'
  | 'disagreement'
  | 'weekendClass'
  | 'dittoFilled';

export interface Issue {
  severity: Severity;
  field: DraftField;
  /** Translation key, under `issue.` in the app. */
  key: IssueKey;
  entryId: string;
}

export interface ValidateOptions {
  weekendDays: number[];
  periodLegend?: PeriodTime[];
}

const DAY_END = 21 * 60;
const MIN_LENGTH = 20;
const MAX_LENGTH = 4 * 60;

const minutesOf = (time: string | undefined) =>
  time !== undefined && isTime(time) ? toMinutes(time) : undefined;

export function validate(entries: DraftEntry[], options: ValidateOptions): Issue[] {
  const issues: Issue[] = [];
  const periods = new Set(options.periodLegend?.map((row) => row.period));
  const someHaveCode = entries.some((entry) => entry.code?.trim());

  for (const entry of entries) {
    const report = (severity: Severity, field: DraftField, key: IssueKey) =>
      issues.push({ severity, field, key, entryId: entry.id });
    const { weekday, date, period } = entry;
    const start = minutesOf(entry.start);
    const end = minutesOf(entry.end);
    const code = entry.code?.trim();

    if (weekday === undefined) {
      report('red', 'weekday', 'missingWeekday');
    } else {
      if (date && isIsoDate(date) && weekdayOf(date) !== weekday) {
        report('red', 'date', 'weekdayDateMismatch');
      }
      if (options.weekendDays.includes(weekday)) report('info', 'weekday', 'weekendClass');
    }

    if (!entry.title?.trim() && !code) report('red', 'title', 'missingTitle');

    if (start === undefined && period !== undefined && !periods.has(period)) {
      report('red', 'period', 'periodWithoutLegend');
    } else {
      if (start === undefined) report('red', 'start', 'missingStart');
      if (end === undefined) report('red', 'end', 'missingEnd');
    }

    // Anything before 07:00 is reported as a probable AM/PM mistake, so only late hours are left.
    if (looksLikePm(entry.start)) report('amber', 'start', 'probablyPm');
    else if (looksLikePm(entry.end)) report('amber', 'end', 'probablyPm');
    else if (end !== undefined && end > DAY_END) report('amber', 'end', 'unusualHours');

    if (start !== undefined && end !== undefined) {
      const length = end - start;
      if (length <= 0) report('red', 'end', 'endBeforeStart');
      else if (length < MIN_LENGTH) report('amber', 'end', 'tooShort');
      else if (length > MAX_LENGTH) report('amber', 'end', 'tooLong');
    }

    if (entries.some((other) => other !== entry && overlaps(entry, other))) {
      report('amber', 'start', 'overlap');
    }
    if (someHaveCode && !code) report('amber', 'code', 'missingCode');
    entry.disputed?.forEach((field) => report('amber', field, 'disagreement'));
    entry.repeated?.forEach((field) => report('info', field, 'dittoFilled'));
  }
  return issues;
}

/** True when two entries need the same student at the same time. */
export function overlaps(a: DraftEntry, b: DraftEntry): boolean {
  if (a.weekday === undefined || a.weekday !== b.weekday) return false;
  if (!a.start || !a.end || !b.start || !b.end) return false;
  // Master routines list many sections; two different sections never clash.
  for (const field of ['section', 'group', 'shift'] as const) {
    if (a[field] && b[field] && a[field] !== b[field]) return false;
  }
  if ([a.weekType, b.weekType].sort().join() === 'A,B') return false;
  return a.start < b.end && b.start < a.end;
}

export function canSave(issues: Issue[]): boolean {
  return issues.every((issue) => issue.severity !== 'red');
}
