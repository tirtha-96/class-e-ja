import {
  addDays,
  daysBetween,
  examCountdowns,
  fromMinutes,
  toMinutes,
  todayView,
  weekdayOf,
  zoneOf,
  type Occurrence,
  type TimelineItem,
  type TodayView,
  type EngineOptions,
} from '@class-e-ja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { DayRail, RailBreak, RailClass } from '../components/DayRail';
import { DayRibbon } from '../components/DayRibbon';
import { Icon } from '../components/Icon';
import { ADD_METHODS, Methods } from '../components/Methods';
import { Sheet } from '../components/Sheet';
import { ExamRow, isNear } from '../components/exams';
import { Button, Card, Empty, LinkButton, Page } from '../components/ui';
import { profileName } from '../data/profiles';
import { apply, routineOf, useApp, useRoutine, useSettings } from '../data/store';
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

/** Everything that can be added, in one place. */
function AddButton({ className }: { className: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={t('add.title')}
        onClick={() => setOpen(true)}
        className={`grid size-12 shrink-0 place-items-center transition-transform duration-150 active:scale-95 ${className}`}
      >
        <Icon name="plus" />
      </button>
      <Sheet open={open} labelledBy="add-title" onClose={() => setOpen(false)}>
        <h2 id="add-title" className="text-2xl font-bold">
          {t('add.title')}
        </h2>
        <Methods methods={ADD_METHODS} onPick={(to) => void navigate(to)} />
      </Sheet>
    </>
  );
}

/** The name of the routine. With more than one, a tap changes to another. */
function RoutineSwitch() {
  const { t } = useTranslation();
  const profiles = useApp((state) => state.data.profiles);
  const { profile } = useRoutine();
  const [open, setOpen] = useState(false);
  const name = profileName(t, profile);
  if (profiles.length < 2) return <p className="truncate text-sm">{name}</p>;
  return (
    <>
      <button
        type="button"
        aria-label={`${name}, ${t('routines.switch')}`}
        onClick={() => setOpen(true)}
        className="-ml-2 flex min-h-12 max-w-full items-center gap-1 rounded-xl px-2 font-medium"
      >
        <span className="truncate">{name}</span>
        <Icon name="chevron" className="size-5" />
      </button>
      <Sheet open={open} labelledBy="switch-title" onClose={() => setOpen(false)}>
        <h2 id="switch-title" className="text-2xl font-bold text-ink">
          {t('routines.switch')}
        </h2>
        <div className="flex flex-col gap-2">
          {profiles.map((other) => (
            <button
              key={other.id}
              type="button"
              aria-pressed={other.id === profile.id}
              onClick={() => {
                setOpen(false);
                void apply({ settings: { activeProfileId: other.id } });
              }}
              className="flex min-h-14 items-center gap-3 rounded-2xl border border-line px-4 text-left font-semibold aria-pressed:border-accent aria-pressed:bg-tint aria-pressed:text-link"
            >
              <span className="min-w-0 flex-1 break-words">{profileName(t, other)}</span>
              {other.id === profile.id && <Icon name="check" className="size-5" />}
            </button>
          ))}
        </div>
        <LinkButton to="/routines" variant="ghost">
          {t('routines.manage')}
        </LinkButton>
      </Sheet>
    </>
  );
}

/** Exams of the next two weeks. */
function UpcomingExams({ options }: { options: EngineOptions }) {
  const { t } = useTranslation();
  const routine = useRoutine();
  const near = examCountdowns(routine, options)
    .filter(({ exam, daysLeft }) => isNear(exam.date, addDays(exam.date, -daysLeft)))
    .slice(0, 3);
  if (near.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <div className="flex min-h-12 items-center justify-between px-1">
        <h2 className="text-xl font-bold">{t('exam.upcoming')}</h2>
        <Link to="/exams" className="flex min-h-12 items-center font-semibold text-link">
          {t('exam.all')}
        </Link>
      </div>
      <ul className="flex flex-col gap-2">
        {near.map((row) => (
          <ExamRow key={row.exam.id} {...row} courses={routine.courses} />
        ))}
      </ul>
    </section>
  );
}

/** Today's classes from the other routines, because a day can hold both college and coaching. */
function OtherRoutines({ options }: { options: EngineOptions }) {
  const { t } = useTranslation();
  const data = useApp((state) => state.data);
  const active = useRoutine().profile.id;
  return data.profiles
    .filter(({ id, remindersOff }) => id !== active && !remindersOff)
    .map((profile) => {
      const { timeline, classes } = todayView(routineOf(data, profile), options);
      if (classes.length === 0) return null;
      return (
        <section key={profile.id} className="flex flex-col gap-2">
          <div className="flex min-h-12 items-center justify-between gap-3 px-1">
            <h2 className="min-w-0 text-xl font-bold break-words">{profileName(t, profile)}</h2>
            <button
              type="button"
              className="min-h-12 shrink-0 font-semibold text-link"
              onClick={() => void apply({ settings: { activeProfileId: profile.id } })}
            >
              {t('routines.show')}
            </button>
          </div>
          <Timeline items={timeline} now={options.now} readOnly />
        </section>
      );
    });
}

interface HeroProps {
  shown: Occurrence;
  view: TodayView;
  options: EngineOptions;
}

/** The top of the screen takes the color of the class that matters now. */
function Hero({ shown, view, options }: HeroProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const { course, date, start, end, room } = shown;
  const { next, date: today, classes } = view;
  const isCurrent = view.current !== undefined;
  const { profile } = useRoutine();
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
            <RoutineSwitch />
          </div>
          <AddButton className="-mr-2 rounded-full bg-white/15" />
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
        {classes.length > 1 && (
          <DayRibbon
            classes={classes}
            now={options.now}
            zone={zoneOf(profile, options.deviceZone)}
          />
        )}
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

function Timeline({
  items,
  now,
  readOnly,
}: {
  items: TimelineItem[];
  now: Date;
  readOnly?: boolean;
}) {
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
            to={sessionId && !readOnly ? `/class/${sessionId}` : undefined}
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
        action={<AddButton className="rounded-2xl text-link" />}
      >
        <div className="-mt-3 text-muted">
          <p>{format.date(view.date)}</p>
          <RoutineSwitch />
        </div>
        <UpdateCard />
        <ReminderBanner />
        <UpcomingExams options={options} />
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
        <OtherRoutines options={options} />
      </Page>
    );
  }

  return (
    <>
      <Hero shown={shown} view={view} options={options} />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 pt-6 pb-32">
        <UpdateCard />
        <ReminderBanner />
        <UpcomingExams options={options} />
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
        <OtherRoutines options={options} />
        <InstallCard />
      </main>
    </>
  );
}
