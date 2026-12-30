import { SCHEMA_VERSION } from './constants';
import {
  DataError,
  list,
  object,
  parseCourse,
  parseExam,
  parseOverride,
  parseProfile,
  parseSession,
  parseSettings,
} from './schema';
import type { ClassSession, Course, Exam, Override, Profile, Settings } from './types';

/** What one student shares with another: a routine without personal overrides or exams. */
export interface SharedRoutine {
  profile: Profile;
  courses: Course[];
  sessions: ClassSession[];
}

export interface AppData {
  profiles: Profile[];
  courses: Course[];
  sessions: ClassSession[];
  exams: Exam[];
  overrides: Override[];
  settings: Settings;
}

type Versioned = Record<string, unknown>;

/** `migrations[n]` upgrades data from version n to n + 1. Add one whenever SCHEMA_VERSION rises. */
export type Migrations = Record<number, (data: Versioned) => Versioned>;
const MIGRATIONS: Migrations = {};

export function migrate(
  data: Versioned,
  target = SCHEMA_VERSION,
  migrations = MIGRATIONS,
): Versioned {
  const version = data.schemaVersion;
  if (!Number.isInteger(version) || Number(version) < 1) throw new DataError('invalid_data');
  if (Number(version) > target) throw new DataError('newer_version');
  let result = data;
  for (let from = Number(version); from < target; from++) {
    const upgrade = migrations[from];
    if (!upgrade) throw new DataError('invalid_data');
    result = { ...upgrade(result), schemaVersion: from + 1 };
  }
  return result;
}

const routineShape = object<SharedRoutine>({
  profile: parseProfile,
  courses: list(parseCourse),
  sessions: list(parseSession),
});

export function parseRoutine(value: unknown): SharedRoutine {
  const routine = routineShape(value);
  const courseIds = new Set(routine.courses.map((course) => course.id));
  if (routine.sessions.some((session) => !courseIds.has(session.courseId))) {
    throw new DataError('invalid_data');
  }
  return routine;
}

const parseAppData = object<AppData>({
  profiles: list(parseProfile),
  courses: list(parseCourse),
  sessions: list(parseSession),
  exams: list(parseExam),
  overrides: list(parseOverride),
  settings: parseSettings,
});

function readFile(text: string, type: 'routine' | 'backup'): Versioned {
  let file: Versioned | null;
  try {
    file = JSON.parse(text) as Versioned | null;
  } catch {
    throw new DataError('wrong_file');
  }
  if (file?.app !== 'class-e-ja' || file.type !== type) throw new DataError('wrong_file');
  return migrate(file);
}

function writeFile(type: 'routine' | 'backup', content: object): string {
  const file = { app: 'class-e-ja', type, schemaVersion: SCHEMA_VERSION, ...content };
  return JSON.stringify(file, null, 2);
}

export function exportRoutine(routine: SharedRoutine): string {
  return writeFile('routine', { routine: parseRoutine(routine) });
}

export function importRoutineFile(text: string): SharedRoutine {
  return parseRoutine(readFile(text, 'routine').routine);
}

/** Full backup. Only known fields are written, so a stored API key can never leak into it. */
export function createBackup(data: AppData, now: Date): string {
  return writeFile('backup', { exportedAt: now.toISOString(), data: parseAppData(data) });
}

export function parseBackup(text: string): AppData {
  return parseAppData(readFile(text, 'backup').data);
}

/**
 * Gives an incoming routine fresh ids, so it can never overwrite stored data by accident.
 * Pass `replace` to put it into an existing profile; the caller removes the old classes.
 */
export function adoptRoutine(
  routine: SharedRoutine,
  newId: () => string,
  now: Date,
  replace?: Profile,
): SharedRoutine {
  const stamp = now.toISOString();
  const {
    id: profileId,
    name,
    createdAt,
  } = replace ?? {
    id: newId(),
    name: routine.profile.name,
    createdAt: stamp,
  };
  const courseIds = new Map(routine.courses.map((course) => [course.id, newId()]));
  // Whether a routine is silent is a choice of the person who has it, not of the sender.
  const { remindersOff: _theirs, ...shared } = routine.profile;
  return {
    profile: {
      ...shared,
      id: profileId,
      name,
      createdAt,
      updatedAt: stamp,
      ...(replace?.remindersOff ? { remindersOff: true } : {}),
    },
    courses: routine.courses.map((course) => ({
      ...course,
      id: courseIds.get(course.id) as string,
      profileId,
    })),
    sessions: routine.sessions.map((session) => ({
      ...session,
      id: newId(),
      profileId,
      courseId: courseIds.get(session.courseId) as string,
    })),
  };
}
