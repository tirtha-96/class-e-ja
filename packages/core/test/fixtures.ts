import type { ClassSession, Course, EngineOptions, Profile, Routine } from '../src/index';

export const profile: Profile = {
  id: 'p1',
  name: 'CSE 3-1',
  institutionType: 'university',
  weekMode: 'single',
  weekStartsOn: 6,
  weekendDays: [5],
  timezone: 'Asia/Dhaka',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

export const algorithms: Course = {
  id: 'c1',
  profileId: 'p1',
  code: 'CSE 301',
  title: 'অ্যালগরিদম',
  teacher: 'ড. রহমান',
  room: '402',
  color: '#4F46E5',
  alarmEnabled: true,
};

export const physics: Course = {
  id: 'c2',
  profileId: 'p1',
  title: 'Physics',
  color: '#0F766E',
  alarmEnabled: false,
};

export function session(id: string, changes: Partial<ClassSession> = {}): ClassSession {
  return {
    id,
    profileId: 'p1',
    courseId: 'c1',
    weekday: 0,
    start: '09:00',
    end: '10:00',
    weekType: 'both',
    kind: 'lecture',
    ...changes,
  };
}

export function routine(changes: Partial<Routine> = {}): Routine {
  return {
    profile,
    courses: [algorithms, physics],
    sessions: [],
    overrides: [],
    exams: [],
    ...changes,
  };
}

/** Options for a moment written in Dhaka time (+06:00). 2026-12-20 is a Sunday. */
export function at(dhakaTime: string, changes: Partial<EngineOptions> = {}): EngineOptions {
  return { now: new Date(`${dhakaTime}:00+06:00`), deviceZone: 'Asia/Dhaka', ...changes };
}

export function ids(): () => string {
  let n = 0;
  return () => `new${++n}`;
}
