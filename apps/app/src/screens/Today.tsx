import {
  addDays,
  daysBetween,
  fromMinutes,
  toMinutes,
  todayView,
  weekdayOf,
  type Occurrence,
  type TimelineItem,
} from '@class-e-ja/core';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { DayRail, RailBreak, RailClass } from '../components/DayRail';
import { Icon } from '../components/Icon';
import { Button, Card, Empty, IconLink, LinkButton, Page } from '../components/ui';
import { useRoutine, useSettings } from '../data/store';
import { useHeaderColor } from '../lib/bars';
import { useFormat } from '../lib/format';
import { dismissInstall, install, useInstall } from '../lib/install';
import { useEngineOptions } from '../lib/time';
import { useNativeStatus } from '../native/sync';
import { useUpdate } from '../native/update';
import { canScan } from '../scan/api';

/** When the phone will speak up for a class, or undefined when it will not. */
function useAlertText(occurrence: Occurrence | undefined): string | undefined {
  const { t } = useTranslation();
  const format = useFormat();
  const status = useNativeStatus((state) => state.status);
  const { reminderMinutesBefore, reminderStyle } = useSettings();
  if (!occurrence?.course.alarmEnabled || !status?.notifications) return undefined;
  const at = toMinutes(occurrence.start) - reminderMinutesBefore;
  if (reminderMinutesBefore === 0 || at < 0) return undefined;
  return t(reminderStyle === 'alarm' ? 'today.alarmAt' : 'today.notifyAt', {
    time: format.time(fromMinutes(at)),
  });
}

interface HeroProps {
  shown: Occurrence;
  isCurrent: boolean;
  next: Occurrence | undefined;
  today: string;
  profileName: string;
}

/** The top of the screen takes the color of the class that matters now. */
function Hero({ shown, isCurrent, next, today, profileName }: HeroProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const { course, date, start, end, room } = shown;
  const alert = useAlertText(isCurrent ? next : shown);
  useHeaderColor(course.color);
  const days = daysBetween(today, date);
  const when =
    days === 0
      ? t('today.today')
      : date === addDays(today, 1)
        ? t('today.tomorrow')
        : t('today.onDay', { day: t(`weekday.long.${weekdayOf(date)}`), date: format.date(date) });
  return (
    <header
      className="rounded-b-[2rem] bg-linear-to-b from-white/10 to-black/15 text-white transition-colors duration-500"
      style={{ backgroundColor: course.color }}
    >
      <div className="mx-auto max-w-xl px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-6">
        <div className="flex items-start">
          <div className="min-w-0 flex-1 pt-2">
            <h1 className="text-lg leading-tight font-bold">
              {t(`weekday.long.${weekdayOf(today)}`)}, {format.date(today)}
            </h1>
            <p className="truncate text-sm">{profileName}</p>
          </div>
          <Link
            to="/class/new"
            aria-label={t('class.add')}
            className="-mr-2 grid size-12 shrink-0 place-items-center rounded-full bg-white/15 transition-transform duration-150 active:scale-95"
          >
            <Icon name="plus" />
          </Link>
        </div>
        <section data-testid="hero" className="mt-8">
          <p className="font-medium">
            {isCurrent ? t('today.now') : t('today.nextWhen', { when })}
          </p>
          <h2 className="mt-1 text-[2.125rem] leading-[1.15] font-bold break-words">
            {course.title}
          </h2>
          <p className="mt-3 text-xl font-semibold tabular-nums">{format.range(start, end)}</p>
          {(room || course.teacher) && (
            <p className="mt-1">
              {[room && t('notify.room', { room: format.num(room) }), course.teacher]
                .filter(Boolean)
                .join(', ')}
            </p>
          )}
        </section>
        {isCurrent && next?.date === today && (
          <p className="mt-5 border-t border-white/25 pt-4">
            {t('today.then', { title: next.course.title, time: format.time(next.start) })}
          </p>
        )}
        {alert && (
          <p className="mt-3 flex items-center gap-2 text-sm">
            <Icon name="bell" className="size-5" />
            {alert}
          </p>
        )}
      </div>
    </header>
  );
}

function Timeline({ items, now }: { items: TimelineItem[]; now: Date }) {
  const { t } = useTranslation();
  const format = useFormat();
  return (
    <DayRail>
      {items.map((item) => {
        if (item.type === 'break') {
          return (
            <RailBreak key={`break-${item.start}`}>
              {t('today.break', { time: format.duration(item.minutes) })}
            </RailBreak>
          );
        }
        const { key, course, start, end, room, kind, sessionId, startAt, endAt } = item.occurrence;
        return (
          <RailClass
            key={key}
            title={course.title}
            start={start}
            end={end}
            color={course.color}
            details={[
              kind === 'lecture' ? '' : t(`kind.${kind}`),
              room ? t('notify.room', { room: format.num(room) }) : '',
            ].filter(Boolean)}
            to={sessionId && `/class/${sessionId}`}
            state={endAt <= now ? 'done' : startAt <= now ? 'now' : undefined}
          />
        );
      })}
    </DayRail>
  );
}

function UpdateCard() {
  const { t } = useTranslation();
  const format = useFormat();
  const update = useUpdate();
  if (update.step !== 'available') return null;
  return (
    <Link
      to="/update"
      className="flex min-h-14 items-center gap-3 rounded-2xl bg-tint px-4 py-2 font-medium text-link"
    >
      <Icon name="download" />
      <span className="flex-1">
        {t('update.available', { version: format.num(update.latest) })}
      </span>
      <Icon name="next" className="size-5" />
    </Link>
  );
}

/** A gentle nudge while Android would block or delay reminders. */
function ReminderBanner() {
  const { t } = useTranslation();
  const format = useFormat();
  const status = useNativeStatus((state) => state.status);
  if (!status) return null;
  if (status.missed > 0) {
    return (
      <Link
        to="/reminders"
        className="flex min-h-14 items-center gap-3 rounded-2xl bg-red-tint px-4 py-2 font-medium text-red"
      >
        <Icon name="alert" />
        <span className="flex-1">
          {t('reminders.missedBanner', { n: format.num(status.missed), count: status.missed })}
        </span>
        <Icon name="next" className="size-5" />
      </Link>
    );
  }
  if (status.notifications && status.exactAlarms && !status.silenced) return null;
  return (
    <Link
      to="/reminders"
      className="flex min-h-14 items-center gap-3 rounded-2xl bg-amber-tint px-4 py-2 font-medium text-amber"
    >
      <Icon name="bell" />
      <span className="flex-1">
        {t(
          status.notifications && !status.silenced ? 'reminders.bannerLate' : 'reminders.bannerOff',
        )}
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
  const shown = view.current ?? view.next;

  if (!shown) {
    return (
      <Page
        title={t(`weekday.long.${view.weekday}`)}
        action={<IconLink to="/class/new" icon="plus" label={t('class.add')} />}
      >
        <p className="-mt-3 text-muted">{format.date(view.date)}</p>
        <Empty icon="courses" title={t('today.emptyTitle')} text={t('today.emptyText')}>
          {canScan && (
            <LinkButton to="/scan" className="w-full">
              <Icon name="scan" />
              {t('settings.scan')}
            </LinkButton>
          )}
          <LinkButton
            to="/class/new"
            variant={canScan ? 'secondary' : 'primary'}
            className="w-full"
          >
            <Icon name="plus" />
            {t('class.add')}
          </LinkButton>
        </Empty>
      </Page>
    );
  }

  return (
    <>
      <Hero
        shown={shown}
        isCurrent={Boolean(view.current)}
        next={view.next}
        today={view.date}
        profileName={routine.profile.name}
      />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 pt-6 pb-32">
        <UpdateCard />
        <ReminderBanner />
        <h2 className="px-1 text-xl font-bold">{t('today.schedule')}</h2>
        {view.timeline.length > 0 ? (
          <Timeline items={view.timeline} now={options.now} />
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
      </main>
    </>
  );
}
