import {
  CLASS_KINDS,
  dateInZone,
  fromMinutes,
  overlaps,
  toMinutes,
  validate,
  weekdayOf,
  weekOrder,
  weekTypeFor,
  withAlternatingWeeks,
  zoneOf,
  type ClassSession,
  type Routine,
  type Weekday,
  type WeekType,
} from '@class-e-ja/core';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { Icon } from '../components/Icon';
import { TimeField } from '../components/TimeField';
import { Button, Chips, Field, Page } from '../components/ui';
import { classChanges, findCourse, type ClassForm } from '../data/classes';
import { apply, useRoutine } from '../data/store';
import { deviceZone } from '../lib/time';
import { showToast } from '../lib/toast';

/** Starts after the day's last class, with the same length, because classes follow each other. */
function followingTimes(sessions: ClassSession[], day: Weekday): Pick<ClassForm, 'start' | 'end'> {
  const last = sessions
    .filter((session) => session.weekday === day)
    .sort((a, b) => b.end.localeCompare(a.end))[0];
  if (!last) return { start: '09:00', end: '10:00' };
  const length = toMinutes(last.end) - toMinutes(last.start);
  const end = toMinutes(last.end) + length;
  return end < 24 * 60
    ? { start: last.end, end: fromMinutes(end) }
    : { start: '09:00', end: '10:00' };
}

function initialForm(
  routine: Routine,
  existing: ClassSession | undefined,
  day: Weekday,
  today: string,
): ClassForm {
  const thisWeek = weekTypeFor(withAlternatingWeeks(routine.profile, today), today, true);
  const course = routine.courses.find(({ id }) => id === existing?.courseId);
  return {
    days: [existing?.weekday ?? day],
    ...(existing ?? followingTimes(routine.sessions, day)),
    title: course?.title ?? '',
    code: course?.code ?? '',
    teacher: course?.teacher ?? '',
    room: existing?.room ?? '',
    kind: existing?.kind ?? 'lecture',
    repeat:
      (existing?.weekType ?? 'both') === 'both'
        ? 'weekly'
        : existing?.weekType === thisWeek
          ? 'thisWeek'
          : 'nextWeek',
  };
}

interface FormProps {
  existing: ClassSession | undefined;
  day: Weekday;
  today: string;
}

function Form({ existing, day, today }: FormProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const routine = useRoutine();
  const [form, setForm] = useState(() => initialForm(routine, existing, day, today));
  const [submitted, setSubmitted] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const set = (changes: Partial<ClassForm>) => setForm((old) => ({ ...old, ...changes }));

  const alternates = form.repeat !== 'weekly';
  const weekType: WeekType = alternates
    ? weekTypeFor(withAlternatingWeeks(routine.profile, today), today, form.repeat === 'thisWeek')
    : 'both';
  const entries = form.days.map((weekday) => ({
    weekType,
    id: String(weekday),
    weekday,
    start: form.start,
    end: form.end,
    title: form.title,
  }));
  const issues = validate(entries, { weekendDays: routine.profile.weekendDays });
  const keys = new Set(issues.map((issue) => issue.key));
  const clash = routine.sessions.find(
    (session) => session.id !== existing?.id && entries.some((entry) => overlaps(entry, session)),
  );
  const clashTitle = routine.courses.find(({ id }) => id === clash?.courseId)?.title;
  const blocked = form.days.length === 0 || issues.some((issue) => issue.severity === 'red');
  const hints = (['probablyPm', 'unusualHours', 'tooShort', 'tooLong'] as const).filter((key) =>
    keys.has(key),
  );

  const pickCourse = (title: string) => {
    const course = findCourse(routine, title);
    set({ title, code: course?.code ?? '', teacher: course?.teacher ?? '' });
  };

  const save = async (another: boolean) => {
    setSubmitted(true);
    if (blocked) return;
    const saving = apply(classChanges(routine, form, today, existing));
    // Clear the form before waiting, so nothing typed meanwhile is lost.
    if (another) {
      const length = toMinutes(form.end) - toMinutes(form.start);
      const end = toMinutes(form.end) + length;
      setSubmitted(false);
      set({
        title: '',
        code: '',
        teacher: '',
        room: '',
        kind: 'lecture',
        repeat: 'weekly',
        ...(end < 24 * 60 ? { start: form.end, end: fromMinutes(end) } : {}),
      });
      titleRef.current?.focus();
    }
    showToast(t('class.saved'), await saving);
    if (!another) {
      void (existing ? navigate(-1) : navigate('/', { replace: true }));
    }
  };

  const remove = async (session: ClassSession) => {
    const undo = await apply({ remove: { sessions: [session.id] } });
    showToast(t('class.deleted'), undo);
    void navigate('/week', { replace: true });
  };

  return (
    <Page title={t(existing ? 'class.edit' : 'class.add')} back="/">
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void save(false);
        }}
      >
        <Field
          ref={titleRef}
          label={t('class.title')}
          placeholder={t('class.titleExample')}
          value={form.title}
          onChange={(event) => set({ title: event.target.value })}
          error={submitted && keys.has('missingTitle') ? t('issue.missingTitle') : undefined}
        />
        {routine.courses.length > 0 && (
          <Chips
            label={t('class.recent')}
            options={routine.courses.map(({ title }) => ({ value: title, label: title }))}
            selected={[form.title]}
            onToggle={pickCourse}
          />
        )}
        <Chips
          label={t(existing ? 'class.day' : 'class.days')}
          options={weekOrder(routine.profile.weekStartsOn).map((value) => ({
            value,
            label: t(`weekday.short.${value}`),
          }))}
          selected={form.days}
          onToggle={(value) =>
            set({
              days: existing
                ? [value]
                : form.days.includes(value)
                  ? form.days.filter((d) => d !== value)
                  : [...form.days, value],
            })
          }
        />
        {submitted && form.days.length === 0 && (
          <p className="-mt-3 text-sm text-red">{t('issue.missingWeekday')}</p>
        )}
        <Chips
          label={t('repeat.label')}
          options={[
            { value: 'weekly', label: t('repeat.weekly') },
            { value: 'alternate', label: t('repeat.alternate') },
          ]}
          selected={[alternates ? 'alternate' : 'weekly']}
          onToggle={(value) =>
            set({
              repeat: value === 'weekly' ? 'weekly' : alternates ? form.repeat : 'thisWeek',
            })
          }
        />
        {alternates && (
          <Chips
            label={t('repeat.when')}
            options={(['thisWeek', 'nextWeek'] as const).map((value) => ({
              value,
              label: t(`repeat.${value}`),
            }))}
            selected={[form.repeat]}
            onToggle={(repeat) => set({ repeat })}
          />
        )}
        <div className="flex flex-col gap-2">
          <TimeField
            label={t('class.start')}
            value={form.start}
            onChange={(start) => {
              // Moving the start keeps the length, as long as the class still ends the same day.
              const end = toMinutes(form.end) + toMinutes(start) - toMinutes(form.start);
              const fits = end > toMinutes(start) && end < 24 * 60;
              set({ start, ...(fits ? { end: fromMinutes(end) } : {}) });
            }}
          />
          <TimeField label={t('class.end')} value={form.end} onChange={(end) => set({ end })} />
          {keys.has('endBeforeStart') && (
            <p className="text-sm text-red">{t('issue.endBeforeStart')}</p>
          )}
          {[
            ...hints.map((key) => t(`issue.${key}`)),
            ...(clashTitle ? [t('class.clash', { title: clashTitle })] : []),
          ].map((text) => (
            <p key={text} className="rounded-xl bg-amber-tint px-3 py-2 text-sm text-amber">
              {text}
            </p>
          ))}
        </div>
        <Field
          label={t('class.room')}
          value={form.room}
          onChange={(event) => set({ room: event.target.value })}
        />
        <details className="group" open={Boolean(existing)}>
          <summary className="flex min-h-12 items-center gap-2 font-semibold text-link">
            {t('class.more')}
          </summary>
          <div className="flex flex-col gap-5 pt-2">
            <Field
              label={t('class.code')}
              placeholder={t('class.codeExample')}
              value={form.code}
              onChange={(event) => set({ code: event.target.value })}
            />
            <Field
              label={t('class.teacher')}
              value={form.teacher}
              onChange={(event) => set({ teacher: event.target.value })}
            />
            <Chips
              label={t('class.kind')}
              options={CLASS_KINDS.map((value) => ({ value, label: t(`kind.${value}`) }))}
              selected={[form.kind]}
              onToggle={(kind) => set({ kind })}
            />
          </div>
        </details>
        <div className="flex flex-col gap-2">
          <Button type="submit">{t('common.save')}</Button>
          {existing ? (
            <Button variant="danger" onClick={() => void remove(existing)}>
              <Icon name="trash" />
              {t('class.delete')}
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => void save(true)}>
              <Icon name="plus" />
              {t('class.saveAndAdd')}
            </Button>
          )}
        </div>
      </form>
    </Page>
  );
}

export default function ClassEdit() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { profile, sessions } = useRoutine();
  const existing = sessions.find((session) => session.id === id);
  if (id && !existing) return <Navigate to="/week" replace />;
  const today = dateInZone(new Date(), zoneOf(profile, deviceZone()));
  const asked = params.get('day');
  const day =
    asked !== null && /^[0-6]$/.test(asked) ? (Number(asked) as Weekday) : weekdayOf(today);
  return <Form key={id} existing={existing} day={day} today={today} />;
}
