import { EXAM_KINDS, fromMinutes, looksLikePm, toMinutes, type Exam } from '@class-e-ja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router';
import { DateField } from '../components/DateField';
import { Icon } from '../components/Icon';
import { TimeField } from '../components/TimeField';
import { useToday } from '../components/exams';
import { Button, Chips, Field, Page } from '../components/ui';
import { examChanges, type ExamForm } from '../data/exams';
import { apply, useRoutine } from '../data/store';
import { showToast } from '../lib/toast';

function Form({ existing }: { existing: Exam | undefined }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const routine = useRoutine();
  const today = useToday();
  const [form, setForm] = useState<ExamForm>(() => ({
    kind: existing?.kind ?? 'classTest',
    title: existing?.title ?? '',
    date: existing?.date ?? '',
    start: existing?.start ?? '',
    end: existing?.end ?? '',
    room: existing?.room ?? '',
  }));
  const [submitted, setSubmitted] = useState(false);
  const set = (changes: Partial<ExamForm>) => setForm((old) => ({ ...old, ...changes }));
  const backwards = Boolean(form.start && form.end && form.end <= form.start);
  const missingTitle = !form.title.trim();

  const save = async () => {
    setSubmitted(true);
    if (missingTitle || !form.date || backwards) return;
    showToast(t('exam.saved'), await apply(examChanges(routine, form, existing)));
    if (existing) void navigate(-1);
    else void navigate('/exams', { replace: true });
  };

  const remove = async (exam: Exam) => {
    showToast(t('exam.deleted'), await apply({ remove: { exams: [exam.id] } }));
    void navigate('/exams', { replace: true });
  };

  return (
    <Page title={t(existing ? 'exam.edit' : 'exam.add')} back="/exams">
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <Chips
          label={t('exam.kind')}
          options={EXAM_KINDS.map((value) => ({ value, label: t(`examKind.${value}`) }))}
          selected={[form.kind]}
          onToggle={(kind) => set({ kind })}
        />
        <Field
          label={t('class.title')}
          placeholder={t('class.titleExample')}
          value={form.title}
          onChange={(event) => set({ title: event.target.value })}
          error={submitted && missingTitle ? t('issue.missingTitle') : undefined}
        />
        {routine.courses.length > 0 && (
          <Chips
            label={t('class.recent')}
            options={routine.courses.map(({ title }) => ({ value: title, label: title }))}
            selected={[form.title]}
            onToggle={(title) => set({ title })}
          />
        )}
        <DateField
          label={t('exam.date')}
          value={form.date}
          today={today}
          weekStartsOn={routine.profile.weekStartsOn}
          error={submitted && !form.date ? t('issue.missingDate') : undefined}
          onChange={(date) => set({ date })}
        />
        <div className="flex flex-col gap-2">
          <TimeField
            optional
            label={t('class.start')}
            value={form.start}
            onChange={(start) => {
              // Moving the start keeps the length, as long as the exam still ends the same day.
              const length =
                form.start && form.end ? toMinutes(form.end) - toMinutes(form.start) : 0;
              const end = start ? toMinutes(start) + length : 0;
              const moved = length > 0 && end < 24 * 60 ? fromMinutes(end) : form.end;
              set({ start, end: start ? moved : '' });
            }}
          />
          {form.start && (
            <TimeField
              optional
              label={t('class.end')}
              value={form.end}
              onChange={(end) => set({ end })}
            />
          )}
          {backwards && <p className="text-sm text-red">{t('issue.endBeforeStart')}</p>}
          {looksLikePm(form.start) && (
            <p className="rounded-xl bg-amber-tint px-3 py-2 text-sm text-amber">
              {t('issue.probablyPm')}
            </p>
          )}
        </div>
        <Field
          label={t('class.room')}
          hint={t('common.optional')}
          value={form.room}
          onChange={(event) => set({ room: event.target.value })}
        />
        <div className="flex flex-col gap-2">
          <Button type="submit">{t('common.save')}</Button>
          {existing && (
            <Button variant="danger" onClick={() => void remove(existing)}>
              <Icon name="trash" />
              {t('exam.delete')}
            </Button>
          )}
        </div>
      </form>
    </Page>
  );
}

export default function ExamEdit() {
  const { id } = useParams();
  const { exams } = useRoutine();
  const existing = exams.find((exam) => exam.id === id);
  if (id && !existing) return <Navigate to="/exams" replace />;
  return <Form key={id} existing={existing} />;
}
