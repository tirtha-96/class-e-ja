import {
  DEFAULT_SETTINGS,
  type AppData,
  type Profile,
  type Routine,
  type Settings,
} from '@class-e-ja/core';
import { useMemo } from 'react';
import { create } from 'zustand';
import { db } from './db';

export const TABLES = ['profiles', 'courses', 'sessions', 'exams', 'overrides'] as const;
type TableName = (typeof TABLES)[number];
type Row<T extends TableName> = AppData[T][number];

/** A set of writes. `undefined` in `settings` clears an optional setting. */
export interface Changes {
  put?: { [T in TableName]?: AppData[T] };
  remove?: { [T in TableName]?: string[] };
  settings?: { [K in keyof Settings]?: Settings[K] | undefined };
}

export interface AppState {
  ready: boolean;
  /** Set when the browser refuses storage, for example in some private modes. */
  failed: boolean;
  data: AppData;
}

const emptyData = (): AppData => ({
  profiles: [],
  courses: [],
  sessions: [],
  exams: [],
  overrides: [],
  settings: DEFAULT_SETTINGS,
});

export const useApp = create<AppState>(() => ({ ready: false, failed: false, data: emptyData() }));

export const getData = () => useApp.getState().data;

export async function load(): Promise<void> {
  try {
    const [profiles, courses, sessions, exams, overrides, settings] = await Promise.all([
      db.profiles.toArray(),
      db.courses.toArray(),
      db.sessions.toArray(),
      db.exams.toArray(),
      db.overrides.toArray(),
      db.meta.get('settings'),
    ]);
    const stored = (settings?.value ?? {}) as Partial<Settings>;
    useApp.setState({
      ready: true,
      failed: false,
      data: {
        profiles,
        courses,
        sessions,
        exams,
        overrides,
        settings: { ...DEFAULT_SETTINGS, ...stored },
      },
    });
  } catch {
    useApp.setState({ ready: true, failed: true });
  }
}

/** Saves changes in one transaction and returns the changes that undo them. */
export async function apply(changes: Changes): Promise<Changes> {
  const before = getData();
  const next: AppData = { ...before };
  const undo: Required<Changes> = { put: {}, remove: {}, settings: {} };

  const update = <T extends TableName>(table: T) => {
    const put = (changes.put?.[table] ?? []) as Row<T>[];
    const removed = changes.remove?.[table] ?? [];
    if (put.length === 0 && removed.length === 0) return;
    const rows = new Map((before[table] as Row<T>[]).map((row) => [row.id, row]));
    const touched = [...put.map((row) => row.id), ...removed];
    const old = touched.flatMap((id) => rows.get(id) ?? []);
    Object.assign(undo.put, { [table]: old });
    Object.assign(undo.remove, {
      [table]: put.filter((row) => !rows.has(row.id)).map((row) => row.id),
    });
    for (const id of removed) rows.delete(id);
    for (const row of put) rows.set(row.id, row);
    Object.assign(next, { [table]: [...rows.values()] });
  };
  TABLES.forEach(update);

  if (changes.settings) {
    const merged = { ...before.settings, ...changes.settings };
    next.settings = Object.fromEntries(
      Object.entries(merged).filter(([, value]) => value !== undefined),
    ) as unknown as Settings;
    undo.settings = Object.fromEntries(
      Object.keys(changes.settings).map((key) => [key, before.settings[key as keyof Settings]]),
    );
  }

  await db.transaction('rw', [...TABLES.map((name) => db[name]), db.meta], async () => {
    for (const name of TABLES) {
      const table = db.table(name);
      const removed = changes.remove?.[name];
      const put = changes.put?.[name];
      if (removed?.length) await table.bulkDelete(removed);
      if (put?.length) await table.bulkPut(put);
    }
    if (changes.settings) await db.meta.put({ key: 'settings', value: next.settings });
  });
  useApp.setState({ data: next });
  return undo;
}

/** Changes that remove a profile's classes, and the profile itself when `withProfile` is set. */
export function removeProfileChanges(
  profileId: string,
  withProfile: boolean,
): NonNullable<Changes['remove']> {
  const data = getData();
  const own = (rows: { id: string; profileId: string }[]) =>
    rows.filter((row) => row.profileId === profileId).map((row) => row.id);
  return {
    courses: own(data.courses),
    sessions: own(data.sessions),
    exams: own(data.exams),
    overrides: own(data.overrides),
    ...(withProfile ? { profiles: [profileId] } : {}),
  };
}

/** Replaces everything with a backup. */
export async function restore(data: AppData): Promise<void> {
  const { settings, ...put } = data;
  const current = getData();
  const cleared = Object.fromEntries(
    Object.keys(current.settings).map((key) => [key, undefined]),
  ) as NonNullable<Changes['settings']>;
  const remove = Object.fromEntries(
    TABLES.map((table) => {
      const kept = new Set(put[table].map((row) => row.id));
      return [table, current[table].map((row) => row.id).filter((id) => !kept.has(id))];
    }),
  );
  await apply({ put, remove, settings: { ...cleared, ...settings } });
}

/** Deletes every stored byte, including the scan queue and consent. */
export async function deleteAllData(): Promise<void> {
  await Promise.all(db.tables.map((table) => table.clear()));
  useApp.setState({ data: emptyData() });
}

export function activeProfile(data: AppData): Profile | undefined {
  return data.profiles.find((p) => p.id === data.settings.activeProfileId) ?? data.profiles[0];
}

export function routineOf(data: AppData, profile: Profile): Routine {
  const own = <T extends { profileId: string }>(rows: T[]) =>
    rows.filter((row) => row.profileId === profile.id);
  return {
    profile,
    courses: own(data.courses),
    sessions: own(data.sessions),
    overrides: own(data.overrides),
    exams: own(data.exams),
  };
}

/** The active routine. Only use it on screens that `App` shows once a profile exists. */
export function useRoutine(): Routine {
  const data = useApp((state) => state.data);
  return useMemo(() => {
    const profile = activeProfile(data);
    if (!profile) throw new Error('No profile');
    return routineOf(data, profile);
  }, [data]);
}

export const useSettings = () => useApp((state) => state.data.settings);

let idCount = 0;

/** Ids sort by creation time, so rows keep their order when the database is read again. */
export function newId(): string {
  const time = Date.now().toString(36).padStart(9, '0');
  const count = (idCount++ % 36 ** 4).toString(36).padStart(4, '0');
  return `${time}-${count}-${crypto.randomUUID().slice(0, 8)}`;
}
