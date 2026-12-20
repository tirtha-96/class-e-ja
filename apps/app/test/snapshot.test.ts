import { DEFAULT_SETTINGS, type Routine } from '@class-e-ja/core';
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
  exams: [{ id: 'x', profileId: profile.id, title: 'Final', date: '2026-12-24', start: '10:00' }],
};

function snapshot(language: 'bn' | 'en') {
  const t = i18n.getFixedT(language);
  return createSnapshot(
    routine,
    { ...DEFAULT_SETTINGS, firstClassAlarm: { enabled: true, minutesBefore: 60 } },
    { now: new Date('2026-12-20T00:00:00Z'), deviceZone: 'Asia/Dhaka' },
    t,
    createFormat(t, language, true),
  );
}

describe('createSnapshot', () => {
  it('writes local times and ready-made text', () => {
    const { zone, reminders, classes } = snapshot('en');
    expect(zone).toBe('Asia/Dhaka');
    expect(reminders.slice(0, 3)).toEqual([
      {
        kind: 'firstClass',
        at: '2026-12-20T08:00',
        until: '2026-12-20T09:00',
        title: 'First class: Physics in 1 hr',
        body: '9:00 AM · Room 402',
      },
      {
        kind: 'class',
        at: '2026-12-20T08:50',
        until: '2026-12-20T10:00',
        title: 'Physics in 10 min',
        body: '9:00 AM · Room 402',
      },
      {
        kind: 'exam',
        at: '2026-12-23T20:00',
        until: '2026-12-24T00:00',
        title: 'Exam tomorrow: Final',
        body: '10:00 AM',
      },
    ]);
    expect(classes[0]).toMatchObject({ start: '2026-12-20T09:00', day: 'Sunday', room: '402' });
  });

  it('is in Bangla by default and covers four weeks', () => {
    const { reminders, classes } = snapshot('bn');
    expect(reminders[1]?.title).toBe('১০ মিনিট পরে Physics');
    expect(classes).toHaveLength(4);
  });
});
