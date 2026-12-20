import {
  courseColor,
  type ClassKind,
  type ClassSession,
  type Course,
  type Routine,
  type Weekday,
} from '@class-e-ja/core';
import { newId, type Changes } from './store';

export interface ClassForm {
  days: Weekday[];
  start: string;
  end: string;
  title: string;
  code: string;
  teacher: string;
  room: string;
  kind: ClassKind;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function findCourse(routine: Routine, title: string): Course | undefined {
  return routine.courses.find((course) => same(course.title, title));
}

/** Writes for a new class on one or more days, or for an edit of `existing`. */
export function classChanges(routine: Routine, form: ClassForm, existing?: ClassSession): Changes {
  const profileId = routine.profile.id;
  const [code, teacher, room] = [form.code.trim(), form.teacher.trim(), form.room.trim()];
  // A new name on a course that only this class uses is a rename, not another course.
  const onlyClass = routine.sessions.filter((s) => s.courseId === existing?.courseId).length === 1;
  const renamed = onlyClass ? routine.courses.find((c) => c.id === existing?.courseId) : undefined;
  const known = findCourse(routine, form.title) ?? renamed;
  const course: Course = {
    id: known?.id ?? newId(),
    profileId,
    title: form.title.trim(),
    color: known?.color ?? courseColor(routine.courses.length),
    alarmEnabled: known?.alarmEnabled ?? true,
    ...(known?.room ? { room: known.room } : {}),
    ...(code ? { code } : {}),
    ...(teacher ? { teacher } : {}),
  };
  const sessions = form.days.map((weekday, i): ClassSession => ({
    id: i === 0 && existing ? existing.id : newId(),
    profileId,
    courseId: course.id,
    weekday,
    start: form.start,
    end: form.end,
    weekType: existing?.weekType ?? 'both',
    kind: form.kind,
    ...(room ? { room } : {}),
  }));
  return { put: { courses: [course], sessions } };
}

export function removeCourse(routine: Routine, courseId: string): Changes {
  return {
    remove: {
      courses: [courseId],
      sessions: routine.sessions.filter((s) => s.courseId === courseId).map((s) => s.id),
    },
  };
}
