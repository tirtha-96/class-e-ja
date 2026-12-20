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
import { Link } from 'react-router';
import { Icon } from '../components/Icon';
import { Button, Card, IconLink, LinkButton, Page } from '../components/ui';
import { apply, useRoutine } from '../data/store';
import { useFormat } from '../lib/format';
import { deviceZone, useNow } from '../lib/time';
import { showToast } from '../lib/toast';

export default function Week() {
  const { t } = useTranslation();
  const format = useFormat();
  const { profile, courses, sessions } = useRoutine();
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
      <div role="group" aria-label={t('week.pick')} className="flex gap-1">
        {weekOrder(profile.weekStartsOn).map((weekday) => {
          const count = sessions.filter((session) => session.weekday === weekday).length;
          return (
            <button
              key={weekday}
              type="button"
              aria-pressed={weekday === day}
              aria-label={t(`weekday.long.${weekday}`)}
              onClick={() => setDay(weekday)}
              className="flex min-h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-sm font-semibold transition-colors duration-200 aria-pressed:bg-accent aria-pressed:text-white"
            >
              <span className={weekday === today && weekday !== day ? 'text-link underline' : ''}>
                {t(`weekday.short.${weekday}`)}
              </span>
              <span className="text-xs tabular-nums opacity-80">
                {count > 0 ? format.num(count) : '–'}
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
        <ul className="flex flex-col gap-2">
          {classes.map((session) => {
            const course = courses.find(({ id }) => id === session.courseId);
            const room = session.room ?? course?.room;
            return (
              <li key={session.id}>
                <Link
                  to={`/class/${session.id}`}
                  className="flex min-h-16 items-center gap-3 rounded-[20px] border border-line bg-card p-3"
                >
                  <span
                    aria-hidden
                    className="w-1.5 self-stretch rounded-full"
                    style={{ background: course?.color }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold break-words">{course?.title}</span>
                    <span className="block text-sm text-muted tabular-nums">
                      {format.range(session.start, session.end)}
                    </span>
                    {room && <span className="block text-sm text-muted">{format.num(room)}</span>}
                    {thisWeek && session.weekType !== 'both' && (
                      <span className="block text-sm font-medium text-link">
                        {t(session.weekType === thisWeek ? 'repeat.badgeThis' : 'repeat.badgeNext')}
                      </span>
                    )}
                  </span>
                  <Icon name="next" className="size-5 text-muted" />
                </Link>
              </li>
            );
          })}
        </ul>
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
