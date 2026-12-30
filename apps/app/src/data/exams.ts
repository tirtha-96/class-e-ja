import { courseOfExam, type Exam, type ExamKind, type Routine } from '@class-e-ja/core';
import { newId, type Changes } from './store';

export interface ExamForm {
  kind: ExamKind;
  title: string;
  date: string;
  start: string;
  end: string;
  room: string;
}

/** The write for a new exam, or for an edit of `existing`. */
export function examChanges(routine: Routine, form: ExamForm, existing?: Exam): Changes {
  const title = form.title.trim();
  const room = form.room.trim();
  const course = courseOfExam({ title }, routine.courses);
  const exam: Exam = {
    id: existing?.id ?? newId(),
    profileId: routine.profile.id,
    kind: form.kind,
    title,
    date: form.date,
    ...(course ? { courseId: course.id } : {}),
    ...(form.start ? { start: form.start } : {}),
    ...(form.start && form.end ? { end: form.end } : {}),
    ...(room ? { room } : {}),
  };
  return { put: { exams: [exam] } };
}
