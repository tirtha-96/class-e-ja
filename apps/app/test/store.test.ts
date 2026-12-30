import 'fake-indexeddb/auto';
import { DEFAULT_SETTINGS, type ClassSession, type Exam } from '@class-e-ja/core';
import { Dexie } from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { classChanges, removeCourse, type ClassForm } from '../src/data/classes';
import { AppDb } from '../src/data/db';
import { examChanges, type ExamForm } from '../src/data/exams';
import { freeName, profileName, toForm, toProfile } from '../src/data/profiles';
import {
  activeProfile,
  apply,
  deleteAllData,
  getData,
  load,
  removeProfileChanges,
  restore,
  routineOf,
} from '../src/data/store';
import i18n from '../src/i18n';

const profile = toProfile({ ...toForm(), section: ' B ' }, 'My routine');
const TODAY = '2026-12-20';
const form: ClassForm = {
  days: [0, 2],
  start: '09:00',
  end: '10:00',
  title: 'Physics',
  code: 'PHY 1',
  teacher: '',
  room: '402',
  kind: 'lecture',
  repeat: 'weekly',
};
const routine = () => routineOf(getData(), profile);

beforeEach(async () => {
  await deleteAllData();
  await apply({ put: { profiles: [profile] }, settings: { activeProfileId: profile.id } });
});

describe('profiles', () => {
  it('uses Bangladesh defaults and trims text', () => {
    expect(profile).toMatchObject({ name: 'My routine', section: 'B', weekendDays: [5] });
    expect(profile).not.toHaveProperty('group');
  });

  it('shows a name nobody typed in the language of the app', () => {
    const [bn, en] = [i18n.getFixedT('bn'), i18n.getFixedT('en')];
    expect(profileName(bn, profile)).toBe('আমার রুটিন');
    expect(profileName(en, { name: 'আমার রুটিন ২' })).toBe('My routine 2');
    expect(profileName(bn, { name: 'My coaching' })).toBe('My coaching');
  });

  it('gives a second routine without a name its own number', () => {
    const t = i18n.getFixedT('bn');
    const second = { ...profile, name: freeName(t, [profile]) };
    expect(second.name).toBe('আমার রুটিন ২');
    expect(freeName(t, [profile, second])).toBe('আমার রুটিন ৩');
    expect(freeName(t, [second])).toBe('আমার রুটিন');
  });

  it('keeps a silent routine silent when its details change', () => {
    const silent = { ...profile, remindersOff: true };
    expect(toProfile(toForm(silent), 'x', silent).remindersOff).toBe(true);
  });

  it('keeps routines from before version 2 as silent as they were', async () => {
    const old = new Dexie('old-version');
    old.version(1).stores({
      profiles: 'id',
      courses: 'id, profileId',
      sessions: 'id, profileId',
      exams: 'id, profileId',
      overrides: 'id, profileId',
      meta: 'key',
      scans: 'id',
    });
    const other = { ...profile, id: 'a-friend' };
    await old.table('profiles').bulkAdd([other, profile]);
    await old.table('meta').add({ key: 'settings', value: { activeProfileId: profile.id } });
    old.close();
    const updated = new AppDb('old-version');
    expect(await updated.profiles.get(profile.id)).toEqual(profile);
    expect(await updated.profiles.get(other.id)).toEqual({ ...other, remindersOff: true });
    updated.close();
  });
});

describe('apply', () => {
  it('survives a restart', async () => {
    await apply(classChanges(routine(), form, TODAY));
    const before = getData();
    await load();
    expect(getData()).toEqual(before);
    expect(activeProfile(getData())?.id).toBe(profile.id);
  });

  it('undoes added, changed and deleted rows and settings', async () => {
    await apply(classChanges(routine(), form, TODAY));
    const before = getData();
    const [first, second] = before.sessions as [ClassSession, ClassSession];
    const undo = await apply({
      put: {
        sessions: [
          { ...first, room: 'X' },
          { ...first, id: 'new' },
        ],
      },
      remove: { sessions: [second.id] },
      settings: { vacationUntil: '2027-01-01', theme: 'dark' },
    });
    expect(getData().settings.vacationUntil).toBe('2027-01-01');
    expect(getData().sessions.map((s) => s.id)).toEqual([first.id, 'new']);
    await apply(undo);
    expect(getData()).toEqual(before);
    await load();
    expect(getData().settings).toEqual(before.settings);
  });
});

describe('classes', () => {
  it('adds one session per day and reuses a course with the same name', async () => {
    await apply(classChanges(routine(), form, TODAY));
    await apply(classChanges(routine(), { ...form, title: ' physics ', days: [3] }, TODAY));
    expect(getData().courses).toHaveLength(1);
    expect(getData().sessions.map((s) => s.weekday)).toEqual([0, 2, 3]);
  });

  it('renames a course used by one class, but splits a shared one', async () => {
    await apply(classChanges(routine(), { ...form, days: [0] }, TODAY));
    const existing = () => getData().sessions[0] as ClassSession;
    await apply(
      classChanges(routine(), { ...form, days: [0], title: 'Physics 1' }, TODAY, existing()),
    );
    expect(getData().courses.map((c) => c.title)).toEqual(['Physics 1']);

    await apply(classChanges(routine(), { ...form, days: [1], title: 'Physics 1' }, TODAY));
    await apply(classChanges(routine(), { ...form, days: [0], title: 'Math' }, TODAY, existing()));
    expect(getData().courses.map((c) => c.title)).toEqual(['Physics 1', 'Math']);
    expect(getData().sessions).toHaveLength(2);
  });

  it('turns on alternating weeks for a class every two weeks', async () => {
    await apply(classChanges(routine(), { ...form, repeat: 'nextWeek' }, TODAY));
    expect(getData().profiles[0]).toMatchObject({ weekMode: 'AB', weekAnchorDate: TODAY });
    expect(getData().sessions.map((s) => s.weekType)).toEqual(['B', 'B']);
  });

  it('deletes a course together with its classes', async () => {
    await apply(classChanges(routine(), form, TODAY));
    await apply(removeCourse(routine(), getData().courses[0]?.id ?? ''));
    expect(getData()).toMatchObject({ courses: [], sessions: [] });
  });
});

describe('exams', () => {
  const exam: ExamForm = {
    kind: 'midterm',
    title: ' physics ',
    date: '2026-12-24',
    start: '',
    end: '11:00',
    room: '',
  };

  it('links an exam to its course, and leaves out what is empty', async () => {
    await apply(classChanges(routine(), form, TODAY));
    await apply(examChanges(routine(), exam));
    const [saved] = getData().exams as [Exam];
    expect(saved).toEqual({
      id: saved.id,
      profileId: profile.id,
      kind: 'midterm',
      title: 'physics',
      date: '2026-12-24',
      courseId: getData().courses[0]?.id,
    });
    await apply(examChanges(routine(), { ...exam, title: 'Art', start: '10:00' }, saved));
    expect(getData().exams).toHaveLength(1);
    expect(getData().exams[0]).toMatchObject({ id: saved.id, start: '10:00', end: '11:00' });
    expect(getData().exams[0]).not.toHaveProperty('courseId');
  });
});

describe('whole data sets', () => {
  it('removes one profile without touching another', async () => {
    const other = { ...profile, id: 'other' };
    await apply(classChanges(routine(), form, TODAY));
    await apply({ put: { profiles: [other] } });
    await apply(classChanges(routineOf(getData(), other), form, TODAY));
    await apply({ remove: removeProfileChanges(profile.id, true) });
    expect(getData().profiles).toEqual([other]);
    expect(getData().sessions.every((s) => s.profileId === 'other')).toBe(true);
  });

  it('restores a backup exactly, dropping newer rows and settings', async () => {
    await apply(classChanges(routine(), form, TODAY));
    const backup = getData();
    await apply(classChanges(routine(), { ...form, title: 'Later' }, TODAY));
    await apply({ settings: { vacationUntil: '2027-01-01' } });
    await restore(backup);
    await load();
    expect(getData().settings).toEqual(backup.settings);
    expect(getData().courses).toEqual(backup.courses);
    expect(getData().sessions).toHaveLength(2);
  });

  it('deletes everything', async () => {
    await deleteAllData();
    await load();
    expect(getData()).toMatchObject({ profiles: [], settings: DEFAULT_SETTINGS });
  });
});
