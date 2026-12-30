import {
  dateInZone,
  swapWeeks,
  weekdayOf,
  weekTypeOf,
  weekOrder,
  zoneOf,
  type Weekday,
} from '@class-e-ja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DayRail, RailClass } from '../components/DayRail';
import { Icon } from '../components/Icon';
import { WeekGrid } from '../components/WeekGrid';
import { Button, Card, Chips, IconLink, LinkButton, Page } from '../components/ui';
import { apply, useRoutine } from '../data/store';
import { useFormat } from '../lib/format';
import { deviceZone, useNow } from '../lib/time';
import { showToast } from '../lib/toast';

const VIEW = 'week-view';

export default function Week() {
  const { t } = useTranslation();
  const format = useFormat();
  const routine = useRoutine();
  const { profile, courses, sessions } = routine;
  const [view, setView] = useState<'day' | 'week'>(() =>
    localStorage.getItem(VIEW) === 'week' ? 'week' : 'day',
  );
  const date = dateInZone(useNow(), zoneOf(profile, deviceZone()));
  const today = weekdayOf(date);
  const thisWeek = weekTypeOf(profile, date);
  const alternates = thisWeek && sessions.some((session) => session.weekType !== 'both');

  const swap = async () => {
    showToast(t('repeat.swapped'), await apply({ put: { profiles: [swapWeeks(profile)] } }));
  };
  const [day, setDay] = useState<Weekday>(today);
  const classes = sessions
    .filter((session) => session.weekday === day)
    .sort((a, b) => a.start.localeCompare(b.start));

  return (
    <Page
      title={t('nav.week')}
      action={<IconLink to={`/class/new?day=${day}`} icon="plus" label={t('class.add')} />}
    >
      {sessions.length > 0 && (
        <Chips
          hideLabel
          label={t('week.view')}
          options={(['day', 'week'] as const).map((value) => ({
            value,
            label: t(`week.${value}`),
          }))}
          selected={[view]}
          onToggle={(value) => {
            localStorage.setItem(VIEW, value);
            setView(value);
          }}
        />
      )}
      {view === 'week' && sessions.length > 0 ? (
        <WeekGrid routine={routine} today={today} />
      ) : (
        <>
          <div role="group" aria-label={t('week.pick')} className="flex gap-1">
            {weekOrder(profile.weekStartsOn).map((weekday) => {
              const own = sessions.filter((session) => session.weekday === weekday);
              const colors = own.map((s) => courses.find(({ id }) => id === s.courseId)?.color);
              return (
                <button
                  key={weekday}
                  type="button"
                  aria-pressed={weekday === day}
                  aria-label={`${t(`weekday.long.${weekday}`)}, ${t('review.classes', { n: format.num(own.length), count: own.length })}`}
                  onClick={() => setDay(weekday)}
                  className="flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-sm font-semibold transition-colors duration-200 aria-pressed:bg-accent aria-pressed:text-white"
                >
                  <span
                    className={weekday === today && weekday !== day ? 'text-link underline' : ''}
                  >
                    {t(`weekday.short.${weekday}`)}
                  </span>
                  {/* One dot per class, in the color of its course. */}
                  <span aria-hidden className="flex h-2 max-w-full justify-center gap-0.5 px-1">
                    {colors.slice(0, 5).map((color, i) => (
                      <span
                        key={i}
                        className="size-1.5 rounded-full"
                        style={{ background: weekday === day ? '#fff' : color }}
                      />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
          <h2 className="text-lg font-bold">{t(`weekday.long.${day}`)}</h2>
          {classes.length === 0 ? (
            <Card className="flex flex-col items-start gap-4">
              <p className="text-muted">
                {profile.weekendDays.includes(day) ? t('today.weekend') : t('week.empty')}
              </p>
              <LinkButton variant="secondary" to={`/class/new?day=${day}`}>
                <Icon name="plus" />
                {t('class.add')}
              </LinkButton>
            </Card>
          ) : (
            <DayRail>
              {classes.map((session) => {
                const course = courses.find(({ id }) => id === session.courseId);
                const room = session.room ?? course?.room;
                const alternating = thisWeek && session.weekType !== 'both';
                return (
                  <RailClass
                    key={session.id}
                    title={course?.title ?? ''}
                    start={session.start}
                    end={session.end}
                    color={course?.color}
                    details={room ? [t('notify.room', { room: format.num(room) })] : []}
                    to={`/class/${session.id}`}
                    {...(alternating
                      ? {
                          note: t(
                            session.weekType === thisWeek ? 'repeat.badgeThis' : 'repeat.badgeNext',
                          ),
                        }
                      : {})}
                  />
                );
              })}
            </DayRail>
          )}
        </>
      )}
      {alternates && (
        <Card className="flex flex-col gap-3">
          <p className="text-muted">{t('repeat.swapText')}</p>
          <Button variant="secondary" onClick={() => void swap()}>
            {t('repeat.swap')}
          </Button>
        </Card>
      )}
    </Page>
  );
}
