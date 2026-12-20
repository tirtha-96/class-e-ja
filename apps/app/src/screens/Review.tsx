import {
  canSave,
  dateInZone,
  swapWeeks,
  weekTypeOf,
  withAlternatingWeeks,
  zoneOf,
  CLASS_KINDS,
  draftToRoutine,
  fixAmPm,
  isTime,
  validate,
  weekOrder,
  type DraftEntry,
  type Issue,
  type Weekday,
} from '@class-e-ja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router';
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
    <li className="rounded-[20px] border border-line bg-card">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-h-16 w-full items-center gap-3 p-3 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-semibold break-words">
            {entry.title || entry.code || t('review.noTitle')}
          </span>
          <span className="block text-sm text-muted tabular-nums">
            {[time, entry.room && format.num(entry.room), entry.section, repeat]
              .filter(Boolean)
              .join(' · ')}
          </span>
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
        </span>
        <Icon name={open ? 'close' : 'edit'} className="size-5 text-muted" />
      </button>
      {open && (
        <div className="flex flex-col gap-4 border-t border-line p-3">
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

function ReviewForm({ job }: { job: ScanJob & { result: NonNullable<ScanJob['result']> } }) {
  const { t } = useTranslation();
  const format = useFormat();
  const navigate = useNavigate();
  const routine = useRoutine();
  const { profile } = routine;
  const [entries, setEntries] = useState(job.result.sessions);
  const [filter, setFilter] = useState<Filter>(() => initialFilter(entries, profile));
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
  const issues = validate(shown, {
    weekendDays: profile.weekendDays,
    ...(job.result.periodLegend ? { periodLegend: job.result.periodLegend } : {}),
  });
  const count = (severity: Issue['severity']) =>
    issues.filter((issue) => issue.severity === severity).length;
  const [red, amber] = [count('red'), count('amber')];
  const pmIds = new Set(issues.filter((i) => i.key === 'probablyPm').map((i) => i.entryId));
  const saveable = canSave(issues) && shown.length > 0 && !unanswered;

  const fixAllPm = () => {
    const fixed = new Map(
      fixAmPm(entries.filter((entry) => pmIds.has(entry.id))).map((entry) => [entry.id, entry]),
    );
    setEntries(entries.map((entry) => fixed.get(entry.id) ?? entry));
  };

  const save = async (replace: boolean) => {
    const { courses, sessions } = draftToRoutine(shown, profile.id, newId);
    const undo = await apply({
      ...(replace ? { remove: { ...removeProfileChanges(profile.id, false), exams: [] } } : {}),
      put: {
        courses,
        sessions,
        ...(sessions.some((s) => s.weekType !== 'both') ? { profiles: [abProfile] } : {}),
      },
    });
    showToast(t('review.saved'), undo);
    void navigate('/', { replace: true });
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
        const values = splitValues(entries, split);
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
        {t('review.summary', {
          classes: format.num(shown.length),
          red: format.num(red),
          amber: format.num(amber),
        })}
      </p>
      {pmIds.size > 0 && (
        <div className="flex flex-col gap-3 rounded-[20px] bg-amber-tint p-4 text-amber">
          <p>{t('review.pmText', { n: format.num(pmIds.size) })}</p>
          <Button onClick={fixAllPm}>{t('review.pmFix')}</Button>
        </div>
      )}
      {days.map((day) => {
        const rows = shown
          .filter((entry) => entry.weekday === day)
          .sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''));
        if (rows.length === 0) return null;
        return (
          <section key={day ?? 'none'} className="flex flex-col gap-2">
            <h2 className="px-1 font-bold">
              {day === undefined ? t('review.noDay') : t(`weekday.long.${day}`)}
            </h2>
            <ul className="flex flex-col gap-2">
              {rows.map((entry) => (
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
      <div className="flex flex-col gap-2">
        {red > 0 && <p className="text-center text-sm text-red">{t('review.blocked')}</p>}
        {unanswered && <p className="text-center text-sm text-amber">{t('turns.unanswered')}</p>}
        <Button disabled={!saveable} onClick={() => void save(routine.sessions.length > 0)}>
          {t(routine.sessions.length > 0 ? 'review.replace' : 'common.save')}
        </Button>
        {routine.sessions.length > 0 && (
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
