import { COURSE_COLORS, type Course } from '@class-e-ja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router';
import { Icon } from '../components/Icon';
import { Button, Card, Field, Page, Switch } from '../components/ui';
import { removeCourse } from '../data/classes';
import { apply, useRoutine } from '../data/store';
import { useFormat } from '../lib/format';
import { showToast } from '../lib/toast';

function Form({ course }: { course: Course }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const format = useFormat();
  const routine = useRoutine();
  const [form, setForm] = useState({
    title: course.title,
    code: course.code ?? '',
    teacher: course.teacher ?? '',
    room: course.room ?? '',
    color: course.color,
    alarmEnabled: course.alarmEnabled,
  });
  const [submitted, setSubmitted] = useState(false);
  const set = (changes: Partial<typeof form>) => setForm((old) => ({ ...old, ...changes }));
  const missing = !form.title.trim();

  const save = async () => {
    setSubmitted(true);
    if (missing) return;
    const [title, code, teacher, room] = [form.title, form.code, form.teacher, form.room].map((v) =>
      v.trim(),
    ) as [string, string, string, string];
    const next: Course = {
      id: course.id,
      profileId: course.profileId,
      title,
      color: form.color,
      alarmEnabled: form.alarmEnabled,
      ...(code ? { code } : {}),
      ...(teacher ? { teacher } : {}),
      ...(room ? { room } : {}),
    };
    showToast(t('courses.saved'), await apply({ put: { courses: [next] } }));
    void navigate(-1);
  };

  const remove = async () => {
    showToast(t('courses.deleted'), await apply(removeCourse(routine, course.id)));
    void navigate('/courses', { replace: true });
  };

  const count = routine.sessions.filter(({ courseId }) => courseId === course.id).length;

  return (
    <Page title={t('courses.edit')} back="/courses">
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <Field
          label={t('class.title')}
          value={form.title}
          onChange={(event) => set({ title: event.target.value })}
          error={submitted && missing ? t('issue.missingTitle') : undefined}
        />
        <Field
          label={t('class.code')}
          value={form.code}
          onChange={(event) => set({ code: event.target.value })}
        />
        <Field
          label={t('class.teacher')}
          value={form.teacher}
          onChange={(event) => set({ teacher: event.target.value })}
        />
        <Field
          label={t('courses.room')}
          hint={t('courses.roomHint')}
          value={form.room}
          onChange={(event) => set({ room: event.target.value })}
        />
        <div role="group" aria-label={t('courses.color')} className="flex flex-col gap-2">
          <span className="text-sm font-semibold">{t('courses.color')}</span>
          <div className="grid grid-cols-5 gap-2">
            {COURSE_COLORS.map((color, i) => (
              <button
                key={color}
                type="button"
                aria-label={t('courses.colorNumber', { n: format.num(i + 1) })}
                aria-pressed={form.color === color}
                onClick={() => set({ color })}
                className="grid h-12 place-items-center rounded-2xl text-white"
                style={{ background: color }}
              >
                {form.color === color && <Icon name="check" />}
              </button>
            ))}
          </div>
        </div>
        <Card>
          <Switch
            label={t('courses.alarm')}
            checked={form.alarmEnabled}
            onChange={(alarmEnabled) => set({ alarmEnabled })}
          />
        </Card>
        <div className="flex flex-col gap-2">
          <Button type="submit">{t('common.save')}</Button>
          <Button variant="danger" onClick={() => void remove()}>
            <Icon name="trash" />
            {t('courses.delete', { n: format.num(count), count })}
          </Button>
        </div>
      </form>
    </Page>
  );
}

export default function CourseEdit() {
  const { id } = useParams();
  const course = useRoutine().courses.find((row) => row.id === id);
  return course ? <Form key={course.id} course={course} /> : <Navigate to="/courses" replace />;
}
