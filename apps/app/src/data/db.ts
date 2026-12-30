import type { ClassSession, Course, Exam, Override, Profile, Settings } from '@class-e-ja/core';
import { Dexie, type EntityTable } from 'dexie';
import type { ScanJob } from '../scan/queue';

export interface MetaRow {
  key: string;
  value: unknown;
}

export class AppDb extends Dexie {
  profiles!: EntityTable<Profile, 'id'>;
  courses!: EntityTable<Course, 'id'>;
  sessions!: EntityTable<ClassSession, 'id'>;
  exams!: EntityTable<Exam, 'id'>;
  overrides!: EntityTable<Override, 'id'>;
  scans!: EntityTable<ScanJob, 'id'>;
  /** Single values: settings and consent. */
  meta!: EntityTable<MetaRow, 'key'>;

  constructor(name = 'class-e-ja') {
    super(name);
    this.version(1).stores({
      profiles: 'id',
      courses: 'id, profileId',
      sessions: 'id, profileId',
      exams: 'id, profileId',
      overrides: 'id, profileId',
      meta: 'key',
      scans: 'id',
    });
    // Before this version only the routine on the screen gave reminders. The others stay silent
    // until the student turns them on, so an update never makes a friend's routine ring.
    this.version(2)
      .stores({})
      .upgrade(async (tx) => {
        const settings = (await tx.table<MetaRow>('meta').get('settings'))?.value as
          Settings | undefined;
        const profiles = tx.table<Profile>('profiles');
        const [first] = await profiles.toArray();
        const active = (await profiles.get(settings?.activeProfileId ?? '')) ?? first;
        await profiles.filter(({ id }) => id !== active?.id).modify({ remindersOff: true });
      });
  }
}

export const db = new AppDb();
