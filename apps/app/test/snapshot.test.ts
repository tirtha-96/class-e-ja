import { DEFAULT_SETTINGS, type Routine, type Settings } from '@class-e-ja/core';
import { describe, expect, it } from 'vitest';
import { classChanges } from '../src/data/classes';
import { toForm, toProfile } from '../src/data/profiles';
import i18n from '../src/i18n';
import { createFormat } from '../src/lib/format';
import { createSnapshot } from '../src/native/snapshot';

const profile = toProfile(toForm(), 'My routine');
const empty: Routine = { profile, courses: [], sessions: [], overrides: [], exams: [] };
const { put } = classChanges(
  empty,
  {
    days: [0],
    start: '09:00',
    end: '10:00',
    title: 'Physics',
    code: '',
    teacher: '',
    room: '402',
    kind: 'lecture',
    repeat: 'weekly',
  },
  '2026-12-20',
);
const routine: Routine = {
  ...empty,
  ...(put as Pick<Routine, 'courses' | 'sessions'>),
  exams: [
    {
      id: 'x',
      profileId: profile.id,
      kind: 'final',
      title: 'Chemistry',
      date: '2026-12-24',
      start: '10:00',
    },
  ],
};

function snapshot(language: 'bn' | 'en', settings: Partial<Settings> = {}, others: Routine[] = []) {
  const t = i18n.getFixedT(language);
  return createSnapshot(
    [routine, ...others],
    { ...DEFAULT_SETTINGS, ...settings },
    { now: new Date('2026-12-20T00:00:00Z'), deviceZone: 'Asia/Dhaka' },
    t,
    createFormat(t, language, true),
  );
}

describe('createSnapshot', () => {
  it('reminds before class, then replaces that when class starts', () => {
    const { zone, reminders, classes } = snapshot('en');
    expect(zone).toBe('Asia/Dhaka');
    const [before, start, exam] = reminders;
    expect(before).toMatchObject({
      channel: 'classes',
      at: '2026-12-20T08:50',
      until: '2026-12-20T09:00',
      title: 'Physics in 10 min',
      body: '9:00 AM, Room 402',
    });
    expect(start).toMatchObject({
      channel: 'classes',
      at: '2026-12-20T09:00',
      until: '2026-12-20T10:00',
      title: 'Physics has started',
      body: 'Room 402, until 10:00 AM',
    });
    expect(start?.group).toBe(before?.group);
    expect(exam).toMatchObject({ channel: 'exam', title: 'Tomorrow: Chemistry, Final' });
    expect(classes[0]).toMatchObject({ start: '2026-12-20T09:00', from: '9:00 AM', day: 'Sunday' });
  });

  it('rings before class when asked, but never when it starts', () => {
    const { reminders } = snapshot('en', { reminderStyle: 'alarm' });
    expect(reminders.slice(0, 2).map((r) => r.channel)).toEqual(['alarm', 'classes']);
  });

  it('keeps the first class of the day as its own alarm', () => {
    const { reminders } = snapshot('en', { firstClassAlarm: { enabled: true, minutesBefore: 60 } });
    expect(reminders[0]).toMatchObject({ channel: 'alarm', at: '2026-12-20T08:00' });
    expect(reminders[0]?.group).not.toBe(reminders[1]?.group);
  });

  it('is in Bangla by default and covers four weeks', () => {
    const { reminders, classes } = snapshot('bn');
    expect(reminders[0]?.title).toBe('১০ মিনিট পরে Physics');
    expect(reminders[1]?.title).toBe('Physics ক্লাস শুরু হয়েছে');
    expect(reminders[2]?.title).toBe('আগামীকাল: Chemistry, ফাইনাল');
    expect(classes).toHaveLength(4);
  });

  it('reminds twice a day about an exam, the last time an hour before', () => {
    const { reminders } = snapshot('en', {
      examReminders: { timesPerDay: 2, daysBefore: 1, morning: '08:00', evening: '20:00' },
    });
    const exams = reminders.filter((r) => r.channel === 'exam');
    expect(exams.map(({ at, title }) => [at, title])).toEqual([
      ['2026-12-23T08:00', 'Tomorrow: Chemistry, Final'],
      ['2026-12-23T20:00', 'Tomorrow: Chemistry, Final'],
      ['2026-12-24T08:00', 'Today: Chemistry, Final'],
      ['2026-12-24T09:00', 'In 1 hr: Chemistry, Final'],
    ]);
    // Each one replaces the one before it, and none outlives the start of the exam.
    expect(new Set(exams.map((r) => r.group)).size).toBe(1);
    expect(exams[3]?.until).toBe('2026-12-24T10:00');
  });

  it('includes the other routines, by name, unless they are silent', () => {
    const other = (id: string, changes: object): Routine => ({
      ...routine,
      profile: { ...profile, id, ...changes },
      exams: [],
    });
    const coaching = other('c', { name: 'Coaching', timezone: 'device' });
    const both = snapshot('en', {}, [coaching]);
    expect(both.classes).toHaveLength(8);
    const [own, theirs] = both.reminders.filter((r) => r.at === '2026-12-20T08:50');
    expect(own?.body).toBe('9:00 AM, Room 402, My routine');
    expect(own).not.toHaveProperty('zone');
    expect(theirs).toMatchObject({ body: '9:00 AM, Room 402, Coaching', zone: 'device' });

    const silent = snapshot('en', {}, [other('f', { remindersOff: true })]);
    expect(silent).toEqual(snapshot('en'));
  });

  it('keeps the widget but no reminders when the routine on the screen is silent', () => {
    const t = i18n.getFixedT('en');
    const { reminders, classes } = createSnapshot(
      [{ ...routine, profile: { ...profile, remindersOff: true } }],
      DEFAULT_SETTINGS,
      { now: new Date('2026-12-20T00:00:00Z'), deviceZone: 'Asia/Dhaka' },
      t,
      createFormat(t, 'en', true),
    );
    expect(reminders).toEqual([]);
    expect(classes).toHaveLength(4);
  });
});
