import type { ClassSession, Course, Exam, Override, Profile } from '@class-e-ja/core';
import { Dexie, type EntityTable } from 'dexie';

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
    });
  }
}

export const db = new AppDb();
