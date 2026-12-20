import {
  addDays,
  daysBetween,
  todayView,
  weekdayOf,
  type Occurrence,
  type TimelineItem,
} from '@class-e-ja/core';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon } from '../components/Icon';
import { Button, Card, Empty, IconLink, LinkButton, Page } from '../components/ui';
import { useRoutine, useSettings } from '../data/store';
import { useFormat } from '../lib/format';
import { dismissInstall, install, useInstall } from '../lib/install';
import { useEngineOptions, useNow } from '../lib/time';
import { useNativeStatus } from '../native/sync';
import { canScan } from '../scan/api';

/** Whole minutes left, rounded up so "1 minute" never turns into "0 minutes" early. */
const minutesUntil = (target: Date, now: Date) =>
  Math.max(0, Math.ceil((target.getTime() - now.getTime()) / 60_000));

function Countdown({ target }: { target: Date }) {
  const { t } = useTranslation();
  const format = useFormat();
  const now = useNow(1000);
  const seconds = Math.max(0, Math.ceil((target.getTime() - now.getTime()) / 1000));
  if (seconds >= 3600) return <>{format.duration(minutesUntil(target, now))}</>;
  const rest = String(seconds % 60).padStart(2, '0');
  return (
    <span aria-label={t('today.minutesLeft', { time: format.duration(minutesUntil(target, now)) })}>
      {format.num(`${Math.floor(seconds / 60)}:${rest}`)}
    </span>
  );
}

function Hero({
  occurrence,
  isCurrent,
  today,
}: {
  occurrence: Occurrence;
  isCurrent: boolean;
  today: string;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const { course, date, start, end, room, startAt, endAt } = occurrence;
  const days = daysBetween(today, date);
  const dayLabel =
    days === 0
      ? t('today.today')
      : date === addDays(today, 1)
        ? t('today.tomorrow')
        : t('today.onDay', { day: t(`weekday.long.${weekdayOf(date)}`), date: format.date(date) });
  return (
    <section
      data-testid="hero"
      className="rounded-[20px] bg-accent p-5 text-white shadow-lg shadow-indigo-900/20"
    >
      <p className="text-sm font-semibold text-indigo-100">
        {isCurrent ? t('today.now') : t('today.next')} · {dayLabel}
      </p>
      <h2 className="mt-1 text-2xl font-bold break-words">{course.title}</h2>
      <p className="mt-1 text-indigo-100 tabular-nums">{format.range(start, end)}</p>
      {room && (
        <p className="mt-1 flex items-center gap-1 text-indigo-100">
          <Icon name="pin" className="size-5" />
          {format.num(room)}
        </p>
      )}
      {(isCurrent || days === 0) && (
        <p className="mt-4 border-t border-indigo-400 pt-4">
          <span className="block text-sm text-indigo-100">
            {isCurrent ? t('today.endsIn') : t('today.startsIn')}
          </span>
          <span className="text-4xl font-bold tabular-nums">
            <Countdown target={isCurrent ? endAt : startAt} />
          </span>
        </p>
      )}
    </section>
  );
}

function TimelineRow({ item, now }: { item: TimelineItem; now: Date }) {
  const { t } = useTranslation();
  const format = useFormat();
  if (item.type === 'break') {
    return (
      <li className="flex items-center gap-2 py-1 pl-4 text-sm text-muted">
        <Icon name="coffee" className="size-5" />
        {t('today.break', { time: format.duration(item.minutes) })}
      </li>
    );
  }
  const { course, start, end, room, kind, sessionId, endAt } = item.occurrence;
  const done = endAt <= now;
  const body = (
    <>
      <span
        aria-hidden
        className="w-1.5 shrink-0 self-stretch rounded-full"
        style={{ background: course.color }}
      />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold break-words">{course.title}</span>
        <span className="block text-sm text-muted tabular-nums">{format.range(start, end)}</span>
        <span className="block text-sm text-muted">
          {[kind === 'lecture' ? '' : t(`kind.${kind}`), room && format.num(room), course.teacher]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </span>
      {done && <Icon name="check" className="size-5 text-muted" />}
    </>
  );
  const className =
    'flex min-h-16 items-center gap-3 rounded-[20px] border border-line bg-card p-3';
  return (
    <li>
      {sessionId ? (
        <Link to={`/class/${sessionId}`} className={className}>
          {body}
        </Link>
      ) : (
        <div className={className}>{body}</div>
      )}
    </li>
  );
}

/** A gentle nudge while Android would block or delay reminders. */
function ReminderBanner() {
  const { t } = useTranslation();
  const status = useNativeStatus((state) => state.status);
  const { reminderMinutesBefore, firstClassAlarm } = useSettings();
  const wanted = reminderMinutesBefore > 0 || firstClassAlarm.enabled;
  if (!status || !wanted || (status.notifications && status.exactAlarms)) return null;
  return (
    <Link
      to="/reminders"
      className="flex min-h-12 items-center gap-3 rounded-2xl bg-amber-tint px-4 py-2 text-amber"
    >
      <Icon name="bell" className="size-5" />
      <span className="flex-1">
        {t(status.notifications ? 'reminders.bannerLate' : 'reminders.bannerOff')}
      </span>
      <Icon name="next" className="size-5" />
    </Link>
  );
}

function InstallCard() {
  const { t } = useTranslation();
  const event = useInstall((state) => state.event);
  if (!event) return null;
  return (
    <Card className="flex flex-col gap-3">
      <p className="font-medium">{t('install.text')}</p>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={dismissInstall}>
          {t('install.later')}
        </Button>
        <Button className="flex-1" onClick={() => void install(event)}>
          <Icon name="download" />
          {t('install.button')}
        </Button>
      </div>
    </Card>
  );
}

export function Today() {
  const { t } = useTranslation();
  const format = useFormat();
  const routine = useRoutine();
  const options = useEngineOptions();
  const view = todayView(routine, options);
  const hero = view.current ?? view.next;

  return (
    <Page
      title={t(`weekday.long.${view.weekday}`)}
      action={<IconLink to="/class/new" icon="plus" label={t('class.add')} />}
    >
      <p className="-mt-3 text-muted">
        {format.date(view.date)} · {routine.profile.name}
      </p>
      {routine.sessions.length === 0 ? (
        <Empty icon="courses" title={t('today.emptyTitle')} text={t('today.emptyText')}>
          {canScan && (
            <LinkButton to="/scan">
              <Icon name="scan" />
              {t('settings.scan')}
            </LinkButton>
          )}
          <LinkButton to="/class/new" variant={canScan ? 'secondary' : 'primary'}>
            <Icon name="plus" />
            {t('class.add')}
          </LinkButton>
        </Empty>
      ) : (
        <>
          <ReminderBanner />
          {hero && <Hero occurrence={hero} isCurrent={Boolean(view.current)} today={view.date} />}
          {view.current && view.next?.date === view.date && (
            <p className="px-1 text-muted">
              {t('today.then', {
                title: view.next.course.title,
                time: format.time(view.next.start),
              })}
            </p>
          )}
          <h2 className="mt-2 text-lg font-bold">{t('today.schedule')}</h2>
          {view.timeline.length > 0 ? (
            <ol className="flex flex-col gap-2">
              {view.timeline.map((item) => (
                <TimelineRow
                  key={item.type === 'class' ? item.occurrence.key : `break-${item.start}`}
                  item={item}
                  now={options.now}
                />
              ))}
            </ol>
          ) : (
            <Card className="flex items-center gap-3 text-muted">
              <Icon name="sun" />
              {view.isVacation
                ? t('today.vacation')
                : view.isWeekend
                  ? t('today.weekend')
                  : t('today.free')}
            </Card>
          )}
          <InstallCard />
        </>
      )}
    </Page>
  );
}
