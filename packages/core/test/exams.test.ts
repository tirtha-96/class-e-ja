import { describe, expect, it } from 'vitest';
import {
  adoptRoutine,
  courseOfExam,
  createBackup,
  DEFAULT_SETTINGS,
  draftToExams,
  fixAmPm,
  markDisagreements,
  parseBackup,
  validateExams,
  type DraftExam,
} from '../src/index';
import { algorithms, ids, physics, profile } from './fixtures';

const draft: DraftExam = { id: 'e1', kind: 'midterm', title: 'Physics', date: '2026-12-24' };
const TODAY = '2026-12-20';
const keys = (exams: DraftExam[]) =>
  validateExams(exams, TODAY).map(({ severity, key }) => `${severity} ${key}`);

describe('validateExams', () => {
  it('needs a subject and a date', () => {
    expect(keys([{ id: 'e', start: '10:00' }])).toEqual(['red missingTitle', 'red missingDate']);
    expect(keys([{ ...draft, date: '2026-02-30', start: '10:00' }])).toEqual(['red missingDate']);
    expect(keys([{ id: 'e', code: 'CSE 1', date: '2026-12-24', start: '10:00' }])).toEqual([]);
  });

  it('asks about a date in the past and odd times', () => {
    expect(keys([{ ...draft, date: '2026-12-19' }])).toEqual([
      'amber pastDate',
      'amber missingStart',
    ]);
    expect(keys([{ ...draft, start: '02:00', end: '03:00' }])).toEqual(['amber probablyPm']);
    expect(keys([{ ...draft, start: '11:00', end: '10:00' }])).toEqual(['red endBeforeStart']);
    expect(keys([{ ...draft, start: '11:00', disputed: ['date'] }])).toEqual([
      'amber disagreement',
    ]);
  });
});

describe('draftToExams', () => {
  const courses = [algorithms, physics];
  const save = (drafts: DraftExam[], existing = [] as ReturnType<typeof draftToExams>) =>
    draftToExams(drafts, existing, courses, 'p1', ids());

  it('links an exam to its course by name or code', () => {
    expect(save([{ ...draft, start: '10:00', end: '11:00', room: '5' }])).toEqual([
      {
        id: 'new1',
        profileId: 'p1',
        courseId: 'c2',
        kind: 'midterm',
        title: 'Physics',
        date: '2026-12-24',
        start: '10:00',
        end: '11:00',
        room: '5',
      },
    ]);
    expect(save([{ id: 'e', code: 'cse-301', date: TODAY }])).toMatchObject([
      { courseId: 'c1', title: algorithms.title, kind: 'other' },
    ]);
    expect(save([{ id: 'e', code: 'EEE 1', date: TODAY }])[0]).not.toHaveProperty('courseId');
  });

  it('skips incomplete exams and ones that are already there', () => {
    const first = save([draft]);
    expect(save([draft, { ...draft, title: 'physics ' }], first)).toEqual([]);
    expect(
      save([
        { id: 'e', title: 'Math' },
        { id: 'f', date: TODAY },
      ]),
    ).toEqual([]);
  });

  it('finds the course of a stored exam, even after its id changed', () => {
    expect(courseOfExam({ courseId: 'c1', title: 'x' }, courses)).toBe(algorithms);
    expect(courseOfExam({ courseId: 'gone', title: 'Physics' }, courses)).toBe(physics);
    expect(courseOfExam({ title: 'Art' }, courses)).toBeUndefined();
  });
});

it('compares and corrects exams like classes', () => {
  expect(markDisagreements([draft], [{ ...draft, date: '2026-12-25' }])[0]?.disputed).toEqual([
    'date',
  ]);
  expect(fixAmPm([{ ...draft, start: '02:00' }])[0]?.start).toBe('14:00');
});

describe('files', () => {
  it('reads backups from before exams had a type and reminders of their own', () => {
    const data = {
      profiles: [profile],
      courses: [],
      sessions: [],
      overrides: [],
      exams: [{ id: 'x', profileId: 'p1', title: 'Final', date: '2026-12-24' }],
      settings: { ...DEFAULT_SETTINGS, examReminders: undefined, examEveReminder: true },
    };
    const old = JSON.stringify({ app: 'class-e-ja', type: 'backup', schemaVersion: 1, data });
    const read = parseBackup(old);
    expect(read.exams[0]?.kind).toBe('other');
    expect(read.settings).toEqual(DEFAULT_SETTINGS);
    expect(parseBackup(createBackup(read, new Date()))).toEqual(read);
  });

  it('keeps "silent" a choice of the person who has the routine', () => {
    const shared = { profile: { ...profile, remindersOff: true }, courses: [], sessions: [] };
    expect(adoptRoutine(shared, ids(), new Date()).profile).not.toHaveProperty('remindersOff');
    const mine = { ...profile, remindersOff: true };
    expect(adoptRoutine({ ...shared, profile }, ids(), new Date(), mine).profile.remindersOff).toBe(
      true,
    );
  });
});
