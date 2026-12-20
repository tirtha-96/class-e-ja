import { describe, expect, it } from 'vitest';
import {
  canSave,
  draftToRoutine,
  fixAmPm,
  markDisagreements,
  overlaps,
  resolveDittos,
  resolvePeriods,
  validate,
  type DraftEntry,
} from '../src/index';
import { ids } from './fixtures';

const good: DraftEntry = { id: 'e1', weekday: 0, start: '09:00', end: '10:00', title: 'Math' };
const options = { weekendDays: [5] };

function found(...entries: DraftEntry[]): string[] {
  return validate(entries, options).map((i) => `${i.entryId} ${i.severity} ${i.field} ${i.key}`);
}

describe('validate', () => {
  it('accepts a normal class', () => {
    expect(found(good)).toEqual([]);
    expect(canSave([])).toBe(true);
  });

  it.each<[string, DraftEntry, string[]]>([
    [
      'nothing at all',
      { id: 'e1' },
      [
        'e1 red weekday missingWeekday',
        'e1 red title missingTitle',
        'e1 red start missingStart',
        'e1 red end missingEnd',
      ],
    ],
    ['a wrong date', { ...good, date: '2026-12-21' }, ['e1 red date weekdayDateMismatch']],
    ['a matching date', { ...good, date: '2026-12-20' }, []],
    ['an unreadable date', { ...good, date: 'soon' }, []],
    ['an unreadable time', { ...good, start: '9am' }, ['e1 red start missingStart']],
    ['end before start', { ...good, end: '08:00' }, ['e1 red end endBeforeStart']],
    ['a short class', { ...good, end: '09:15' }, ['e1 amber end tooShort']],
    ['a long class', { ...good, end: '13:30' }, ['e1 amber end tooLong']],
    ['a PM start', { ...good, start: '02:00', end: '03:00' }, ['e1 amber start probablyPm']],
    [
      'a PM end',
      { ...good, start: '12:00', end: '01:00' },
      ['e1 amber end probablyPm', 'e1 red end endBeforeStart'],
    ],
    ['a late class', { ...good, start: '20:30', end: '21:30' }, ['e1 amber end unusualHours']],
    ['a weekend class', { ...good, weekday: 5 }, ['e1 info weekday weekendClass']],
    ['a code without a title', { ...good, title: ' ', code: 'MATH 1' }, []],
    ['disputed fields', { ...good, disputed: ['room'] }, ['e1 amber room disagreement']],
    ['repeated fields', { ...good, repeated: ['title'] }, ['e1 info title dittoFilled']],
  ])('reports %s', (_name, entry, expected) => {
    expect(found(entry)).toEqual(expected);
  });

  it('asks for a code only when other classes have one', () => {
    expect(found({ ...good, code: 'M1' }, { ...good, id: 'e2', weekday: 1 })).toEqual([
      'e2 amber code missingCode',
    ]);
  });

  it('blocks a period number without a legend', () => {
    const entry: DraftEntry = { id: 'e1', weekday: 0, title: 'Math', period: 2 };
    const issues = validate([entry], options);
    expect(issues.map((i) => i.key)).toEqual(['periodWithoutLegend']);
    expect(canSave(issues)).toBe(false);

    const periodLegend = [{ period: 2, start: '09:00', end: '09:45' }];
    const resolved = resolvePeriods([entry, good], periodLegend);
    expect(resolved).toMatchObject([{ start: '09:00', end: '09:45' }, good]);
    expect(validate(resolved.slice(0, 1), { ...options, periodLegend })).toEqual([]);
    // A legend row with an unreadable time leaves the time missing.
    expect(validate([entry], { ...options, periodLegend }).map((i) => i.key)).toEqual([
      'missingStart',
      'missingEnd',
    ]);
  });

  it('reports both sides of an overlap', () => {
    expect(found(good, { ...good, id: 'e2', start: '09:30', end: '10:30' })).toEqual([
      'e1 amber start overlap',
      'e2 amber start overlap',
    ]);
  });
});

describe('overlaps', () => {
  it.each<[string, Partial<DraftEntry>, Partial<DraftEntry>, boolean]>([
    ['same time', {}, {}, true],
    ['back to back', {}, { start: '10:00', end: '11:00' }, false],
    ['another day', {}, { weekday: 1 }, false],
    ['different sections', { section: 'A' }, { section: 'B' }, false],
    ['one section known', { section: 'A' }, {}, true],
    ['different groups', { group: '1' }, { group: '2' }, false],
    ['alternating weeks', { weekType: 'B' }, { weekType: 'A' }, false],
    ['every week and Week A', { weekType: 'both' }, { weekType: 'A' }, true],
  ])('%s', (_name, a, b, expected) => {
    expect(overlaps({ ...good, ...a }, { ...good, ...b })).toBe(expected);
  });

  it('needs complete times and a weekday', () => {
    expect(overlaps({ id: 'x' }, { id: 'y' })).toBe(false);
    for (const missing of ['start', 'end'] as const) {
      const partial = { ...good, [missing]: undefined } as unknown as DraftEntry;
      expect(overlaps(partial, good)).toBe(false);
      expect(overlaps(good, partial)).toBe(false);
    }
  });
});

describe('resolveDittos', () => {
  it('copies the value above, also through several marks', () => {
    const rows = resolveDittos([
      { ...good, teacher: 'Rahman' },
      { ...good, id: 'e2', title: '〃', teacher: 'do' },
      { ...good, id: 'e3', title: '"', teacher: 'Karim' },
    ]);
    expect(rows[1]).toMatchObject({
      title: 'Math',
      teacher: 'Rahman',
      repeated: ['title', 'teacher'],
    });
    expect(rows[2]).toMatchObject({ title: 'Math', teacher: 'Karim', repeated: ['title'] });
    expect(rows[0]).not.toHaveProperty('repeated');
  });

  it('empties a mark with nothing above it', () => {
    expect(resolveDittos([{ ...good, title: '〃' }])[0]?.title).toBe('');
  });
});

describe('markDisagreements', () => {
  it('flags only fields that differ, ignoring case and spaces', () => {
    const other = { ...good, id: 'e2' };
    const second = [{ ...good, title: ' math ', start: '09:30' }];
    expect(markDisagreements([good, other], second)).toEqual([
      { ...good, disputed: ['start'] },
      other,
    ]);
    expect(markDisagreements([good], [good])).toEqual([good]);
  });
});

describe('fixAmPm', () => {
  it('moves early times to the afternoon and leaves the rest', () => {
    expect(
      fixAmPm([
        { ...good, start: '02:00', end: '03:30' },
        { ...good, start: '12:00', end: '01:00' },
        good,
        { id: 'e4' },
      ]),
    ).toMatchObject([
      { start: '14:00', end: '15:30' },
      { start: '12:00', end: '13:00' },
      { start: '09:00', end: '10:00' },
      { id: 'e4' },
    ]);
  });
});

describe('draftToRoutine', () => {
  it('groups classes into courses by code or title', () => {
    const { courses, sessions } = draftToRoutine(
      [
        { ...good, title: 'Algorithms', code: 'CSE 301', teacher: 'Rahman', room: '402' },
        { ...good, title: 'Algo Lab', code: 'cse-301', weekday: 1, kind: 'lab', weekType: 'A' },
        { ...good, title: '', code: 'PHY 1' },
        good,
        { id: 'incomplete', title: 'Nope' },
      ],
      'p1',
      ids(),
    );
    expect(courses.map((c) => [c.code, c.title, c.teacher])).toEqual([
      ['CSE 301', 'Algorithms', 'Rahman'],
      ['PHY 1', 'PHY 1', undefined],
      [undefined, 'Math', undefined],
    ]);
    expect(sessions).toHaveLength(4);
    expect(sessions[0]).toMatchObject({ room: '402', kind: 'lecture', weekType: 'both' });
    expect(sessions[1]).toMatchObject({ courseId: courses[0]?.id, kind: 'lab', weekType: 'A' });
  });
});
