import {
  canSave,
  dateInZone,
  swapWeeks,
  weekTypeOf,
  withAlternatingWeeks,
  zoneOf,
  CLASS_KINDS,
  draftToExams,
  EXAM_KINDS,
  validateExams,
  draftToRoutine,
  fixAmPm,
  isTime,
  validate,
  weekOrder,
  type DraftEntry,
  type DraftExam,
  type Issue,
  type Weekday,
} from '@class-e-ja/core';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router';
import { DateField } from '../components/DateField';
import { Icon } from '../components/Icon';
import { TimeField } from '../components/TimeField';
import { Button, Card, Chips, Field, Page } from '../components/ui';
import { apply, newId, removeProfileChanges, useRoutine } from '../data/store';
import { useFormat } from '../lib/format';
import { deviceZone } from '../lib/time';
import { showToast } from '../lib/toast';
import { removeScan, useScans, type ScanJob } from '../scan/queue';
import {
  applyFilter,
  assignTurns,
  turnsOf,
  editEntry,
  initialFilter,
  SPLITS,
  splitValues,
  type Filter,
} from '../scan/review';

const badge = {
  red: 'bg-red-tint text-red',
  amber: 'bg-amber-tint text-amber',
  info: 'bg-tint text-link',
};

function Issues({ issues }: { issues: Issue[] }) {
  const { t } = useTranslation();
  return (
    <span className="mt-1 flex flex-col items-start gap-1">
      {issues.map((issue) => (
        <span
          key={`${issue.field}-${issue.key}`}
          className={`rounded-lg px-2 py-0.5 text-sm ${badge[issue.severity]}`}
        >
          {issue.key === 'disagreement' || issue.key === 'dittoFilled'
            ? `${t(`field.${issue.field}`)}: ${t(`issue.${issue.key}`)}`
            : t(`issue.${issue.key}`)}
        </span>
      ))}
    </span>
  );
}

interface ReviewRowProps {
  title: string | undefined;
  details: (string | undefined)[];
  issues: Issue[];
  open: boolean;
  onToggle: () => void;
  onRemove: () => void;
  /** The fields, shown while the row is open. */
  children: ReactNode;
}

function ReviewRow({ title, details, issues, open, onToggle, onRemove, children }: ReviewRowProps) {
  const { t } = useTranslation();
  return (
    <li className="rounded-[20px] border border-line bg-card">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-h-16 w-full items-center gap-3 p-3 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-semibold break-words">{title || t('review.noTitle')}</span>
          <span className="block text-sm text-muted tabular-nums">
            {details.filter(Boolean).join(', ')}
          </span>
          <Issues issues={issues} />
        </span>
        <Icon name={open ? 'close' : 'edit'} className="size-5 text-muted" />
      </button>
      {open && (
        <div className="flex flex-col gap-4 border-t border-line p-3">
          {children}
          <div className="flex gap-2">
            <Button variant="danger" onClick={onRemove}>
              <Icon name="trash" />
              {t('review.remove')}
            </Button>
            <Button className="flex-1" onClick={onToggle}>
              {t('common.ok')}
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

interface ExamRowProps {
  exam: DraftExam;
  today: string;
  issues: Issue[];
  open: boolean;
  onToggle: () => void;
  onChange: (changes: Partial<DraftExam>) => void;
  onRemove: () => void;
}

function ExamRow({ exam, today, issues, open, onToggle, onChange, onRemove }: ExamRowProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const { profile } = useRoutine();
  const { start = '', end = '', date = '' } = exam;
  const text = (field: 'title' | 'room') => (
    <Field
      label={t(`class.${field}`)}
      value={exam[field] ?? ''}
      onChange={(event) => onChange({ [field]: event.target.value })}
    />
  );
  return (
    <ReviewRow
      title={exam.title || exam.code}
      details={[
        t(`examKind.${exam.kind ?? 'other'}`),
        date && format.date(date),
        start && format.time(start),
        exam.room && format.num(exam.room),
        exam.section,
      ]}
      issues={issues}
      open={open}
      onToggle={onToggle}
      onRemove={onRemove}
    >
      {text('title')}
      <Chips
        label={t('exam.kind')}
        options={EXAM_KINDS.map((value) => ({ value, label: t(`examKind.${value}`) }))}
        selected={[exam.kind ?? 'other']}
        onToggle={(kind) => onChange({ kind })}
      />
      <DateField
        label={t('exam.date')}
        value={date}
        today={today}
        weekStartsOn={profile.weekStartsOn}
        onChange={(value) => onChange({ date: value })}
      />
      <TimeField
        optional
        label={t('class.start')}
        value={start}
        onChange={(value) => onChange({ start: value })}
      />
      <TimeField
        optional
        label={t('class.end')}
        value={end}
        onChange={(value) => onChange({ end: value })}
      />
      {text('room')}
    </ReviewRow>
  );
}

interface RowProps {
  entry: DraftEntry;
  /** "Every 2 weeks" text, or empty. */
  repeat: string;
  issues: Issue[];
  open: boolean;
  onToggle: () => void;
  onChange: (changes: Partial<DraftEntry>) => void;
  onRemove: () => void;
}

function EntryRow({ entry, repeat, issues, open, onToggle, onChange, onRemove }: RowProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const { profile } = useRoutine();
  const { start = '', end = '' } = entry;
  const time =
    isTime(start) && isTime(end)
      ? format.range(start, end)
      : entry.period !== undefined
        ? t('review.period', { n: format.num(entry.period) })
        : t('review.noTime');
  const text = (field: 'title' | 'code' | 'teacher' | 'room') => (
    <Field
      key={field}
      label={t(`class.${field}`)}
      value={entry[field] ?? ''}
      onChange={(event) => onChange({ [field]: event.target.value })}
    />
  );
  return (
    <ReviewRow
      title={entry.title || entry.code}
      details={[time, entry.room && format.num(entry.room), entry.section, repeat]}
      issues={issues}
      open={open}
      onToggle={onToggle}
      onRemove={onRemove}
    >
      {text('title')}
      <Chips
        label={t('class.day')}
        options={weekOrder(profile.weekStartsOn).map((value) => ({
          value,
          label: t(`weekday.short.${value}`),
        }))}
        selected={entry.weekday === undefined ? [] : [entry.weekday]}
        // A printed date that no longer fits the chosen day is dropped.
        onToggle={(weekday) => onChange({ weekday, date: '' })}
      />
      <TimeField
        label={t('class.start')}
        value={start}
        onChange={(value) => onChange({ start: value })}
      />
      <TimeField
        label={t('class.end')}
        value={end}
        onChange={(value) => onChange({ end: value })}
      />
      {text('room')}
      {text('code')}
      {text('teacher')}
      <Chips
        label={t('class.kind')}
        options={CLASS_KINDS.map((value) => ({ value, label: t(`kind.${value}`) }))}
        selected={[entry.kind ?? 'lecture']}
        onToggle={(kind) => onChange({ kind })}
      />
    </ReviewRow>
  );
}

function ReviewForm({ job }: { job: ScanJob & { result: NonNullable<ScanJob['result']> } }) {
  const { t } = useTranslation();
  const format = useFormat();
  const navigate = useNavigate();
  const routine = useRoutine();
  const { profile } = routine;
  const [entries, setEntries] = useState(job.result.sessions);
  const [exams, setExams] = useState(job.result.exams ?? []);
  const rows = [...entries, ...exams];
  const [filter, setFilter] = useState<Filter>(() => initialFilter(rows, profile));
  const [openId, setOpenId] = useState<string>();
  const [turn, setTurn] = useState<'first' | 'second' | 'weekly'>();
  const [weekNow, setWeekNow] = useState<'A' | 'B'>();

  const today = dateInZone(new Date(), zoneOf(profile, deviceZone()));
  const filtered = applyFilter(entries, filter);
  // "B1/B2" classes take turns. One question about the first of them settles all.
  const { group = '' } = filter;
  const shared = group ? filtered.filter(turnsOf) : [];
  const [example] = shared;
  // Week A/B printed on the routine itself: ask which of them it is now, unless that is known.
  const printedWeeks =
    weekTypeOf(profile, today) === undefined &&
    filtered.some((e) => !shared.includes(e) && (e.weekType === 'A' || e.weekType === 'B'));
  const started = withAlternatingWeeks(profile, today);
  const abProfile = printedWeeks && weekNow === 'B' ? swapWeeks(started) : started;
  const shown =
    turn === 'first' || turn === 'second'
      ? assignTurns(filtered, group, turn === 'first', abProfile, today)
      : filtered;
  const unanswered = (example && !turn) || (printedWeeks && !weekNow);
  const shownExams = applyFilter(exams, filter);
  const issues = [
    ...validate(shown, {
      weekendDays: profile.weekendDays,
      ...(job.result.periodLegend ? { periodLegend: job.result.periodLegend } : {}),
    }),
    ...validateExams(shownExams, today),
  ];
  const count = (severity: Issue['severity']) =>
    issues.filter((issue) => issue.severity === severity).length;
  const [red, amber] = [count('red'), count('amber')];
  const pmIds = new Set(issues.filter((i) => i.key === 'probablyPm').map((i) => i.entryId));
  const saveable = canSave(issues) && shown.length + shownExams.length > 0 && !unanswered;

  // An exam routine is added; it never replaces the classes.
  const canReplace = shown.length > 0 && routine.sessions.length > 0;

  const fixAllPm = () => {
    setEntries(entries.flatMap((entry) => (pmIds.has(entry.id) ? fixAmPm([entry]) : entry)));
    setExams(exams.flatMap((exam) => (pmIds.has(exam.id) ? fixAmPm([exam]) : exam)));
  };

  const save = async (replace: boolean) => {
    const { courses, sessions } = draftToRoutine(shown, profile.id, newId);
    const undo = await apply({
      ...(replace ? { remove: { ...removeProfileChanges(profile.id, false), exams: [] } } : {}),
      put: {
        courses,
        sessions,
        exams: draftToExams(
          shownExams,
          routine.exams,
          [...courses, ...(replace ? [] : routine.courses)],
          profile.id,
          newId,
        ),
        ...(sessions.some((s) => s.weekType !== 'both') ? { profiles: [abProfile] } : {}),
      },
    });
    showToast(t('review.saved'), undo);
    void navigate(sessions.length > 0 ? '/' : '/exams', { replace: true });
    await removeScan(job.id);
  };

  const days: (Weekday | undefined)[] = [undefined, ...weekOrder(profile.weekStartsOn)];
  return (
    <Page title={t('review.title')} back="/scan">
      <p className="text-muted">{t('review.text')}</p>
      {job.result.warnings.includes('low_confidence') && (
        <p className="rounded-xl bg-amber-tint p-4 text-amber">{t('review.lowConfidence')}</p>
      )}
      {SPLITS.map((split) => {
        const values = splitValues(rows, split);
        if (values.length === 0) return null;
        return (
          <Card key={split}>
            <Chips
              label={t(`review.which.${split}`)}
              options={[
                ...values.map((value) => ({ value, label: value })),
                { value: '', label: t('review.all') },
              ]}
              selected={[filter[split] ?? '']}
              onToggle={(value) => setFilter({ ...filter, [split]: value })}
            />
          </Card>
        );
      })}
      {example && (
        <Card className="flex flex-col gap-3">
          <p>{t('turns.text', { groups: example.group })}</p>
          <Chips
            label={t('turns.question', {
              title: example.title || example.code,
              day: example.weekday === undefined ? '' : t(`weekday.long.${example.weekday}`),
            })}
            options={[
              ...(['first', 'second'] as const).map((value, i) => ({
                value,
                label: turnsOf(example)?.[i] ?? '',
              })),
              { value: 'weekly' as const, label: t('turns.weekly') },
            ]}
            selected={turn ? [turn] : []}
            onToggle={setTurn}
          />
          <p className="text-sm text-muted">{t('turns.hint')}</p>
        </Card>
      )}
      {printedWeeks && (
        <Card>
          <Chips
            label={t('turns.weekNow')}
            options={(['A', 'B'] as const).map((value) => ({
              value,
              label: t('turns.week', { week: value }),
            }))}
            selected={weekNow ? [weekNow] : []}
            onToggle={setWeekNow}
          />
        </Card>
      )}
      <p role="status" className="px-1 font-medium">
        {[
          shown.length > 0 &&
            t('review.classes', { n: format.num(shown.length), count: shown.length }),
          shownExams.length > 0 &&
            t('review.exams', { n: format.num(shownExams.length), count: shownExams.length }),
          red > 0 && t('review.toFix', { n: format.num(red) }),
          amber > 0 && t('review.toCheck', { n: format.num(amber) }),
        ]
          .filter(Boolean)
          .join(', ')}
      </p>
      {pmIds.size > 0 && (
        <div className="flex flex-col gap-3 rounded-[20px] bg-amber-tint p-4 text-amber">
          <p>{t('review.pmText', { n: format.num(pmIds.size) })}</p>
          <Button onClick={fixAllPm}>{t('review.pmFix')}</Button>
        </div>
      )}
      {days.map((day) => {
        const list = shown
          .filter((entry) => entry.weekday === day)
          .sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''));
        if (list.length === 0) return null;
        return (
          <section key={day ?? 'none'} className="flex flex-col gap-2">
            <h2 className="px-1 font-bold">
              {day === undefined ? t('review.noDay') : t(`weekday.long.${day}`)}
            </h2>
            <ul className="flex flex-col gap-2">
              {list.map((entry) => (
                <EntryRow
                  key={entry.id}
                  entry={entry}
                  repeat={
                    entry.weekType === 'A' || entry.weekType === 'B'
                      ? t(
                          entry.weekType === weekTypeOf(abProfile, today)
                            ? 'repeat.badgeThis'
                            : 'repeat.badgeNext',
                        )
                      : ''
                  }
                  issues={issues.filter((issue) => issue.entryId === entry.id)}
                  open={openId === entry.id}
                  onToggle={() => setOpenId(openId === entry.id ? undefined : entry.id)}
                  onChange={(changes) => setEntries(editEntry(entries, entry.id, changes))}
                  onRemove={() => setEntries(entries.filter(({ id }) => id !== entry.id))}
                />
              ))}
            </ul>
          </section>
        );
      })}
      {shownExams.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="px-1 font-bold">{t('nav.exams')}</h2>
          <ul className="flex flex-col gap-2">
            {[...shownExams]
              .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
              .map((exam) => (
                <ExamRow
                  key={exam.id}
                  exam={exam}
                  today={today}
                  issues={issues.filter((issue) => issue.entryId === exam.id)}
                  open={openId === exam.id}
                  onToggle={() => setOpenId(openId === exam.id ? undefined : exam.id)}
                  onChange={(changes) =>
                    setExams(
                      exams.map((other) =>
                        other.id === exam.id
                          ? {
                              ...other,
                              ...changes,
                              disputed:
                                other.disputed?.filter((field) => !(field in changes)) ?? [],
                            }
                          : other,
                      ),
                    )
                  }
                  onRemove={() => setExams(exams.filter(({ id }) => id !== exam.id))}
                />
              ))}
          </ul>
        </section>
      )}
      <div className="flex flex-col gap-2">
        {red > 0 && <p className="text-center text-sm text-red">{t('review.blocked')}</p>}
        {unanswered && <p className="text-center text-sm text-amber">{t('turns.unanswered')}</p>}
        <Button disabled={!saveable} onClick={() => void save(canReplace)}>
          {t(canReplace ? 'review.replace' : 'common.save')}
        </Button>
        {canReplace && (
          <Button variant="secondary" disabled={!saveable} onClick={() => void save(false)}>
            {t('review.add')}
          </Button>
        )}
      </div>
    </Page>
  );
}

export default function Review() {
  const { id } = useParams();
  // Read once: saving deletes the scan, and that must not redirect away from Today.
  const [job] = useState(() => useScans.getState().jobs.find((row) => row.id === id));
  if (!job?.result) return <Navigate to="/scan" replace />;
  return <ReviewForm key={job.id} job={{ ...job, result: job.result }} />;
}
