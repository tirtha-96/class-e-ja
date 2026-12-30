import { toMinutes, weekOrder, type Routine, type Weekday } from '@class-e-ja/core';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { profileName } from '../data/profiles';
import { useFormat } from '../lib/format';

const HOUR = 52;

/** The whole week at once, like the routine on a notice board. */
export function WeekGrid({ routine, today }: { routine: Routine; today: Weekday }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { profile, courses, sessions } = routine;
  const days = weekOrder(profile.weekStartsOn).filter(
    (day) => !profile.weekendDays.includes(day) || sessions.some((s) => s.weekday === day),
  );
  const from = Math.floor(Math.min(...sessions.map((s) => toMinutes(s.start))) / 60);
  const to = Math.ceil(Math.max(...sessions.map((s) => toMinutes(s.end))) / 60);
  const hours = Array.from({ length: to - from }, (_, i) => from + i);
  const top = (time: string) => (toMinutes(time) / 60 - from) * HOUR;

  return (
    <div
      role="group"
      aria-label={profileName(t, profile)}
      className="-mx-2 overflow-hidden rounded-[20px] border border-line bg-card"
    >
      <div className="flex border-b border-line pl-8">
        {days.map((day) => (
          <span
            key={day}
            className={`min-w-0 flex-1 py-2 text-center text-xs font-semibold ${day === today ? 'bg-tint text-link' : 'text-muted'}`}
          >
            {t(`weekday.short.${day}`)}
          </span>
        ))}
      </div>
      <div className="flex" style={{ height: hours.length * HOUR }}>
        <div aria-hidden className="w-8 shrink-0">
          {hours.map((hour) => (
            <span
              key={hour}
              className="block pt-1 pr-1 text-right text-xs text-muted tabular-nums"
              style={{ height: HOUR }}
            >
              {format.num(hour % 12 || 12)}
            </span>
          ))}
        </div>
        {days.map((day) => {
          const own = sessions
            .filter((session) => session.weekday === day)
            .sort((a, b) => a.start.localeCompare(b.start));
          return (
            <div
              key={day}
              className={`relative min-w-0 flex-1 border-l border-line ${day === today ? 'bg-tint' : ''}`}
            >
              {own.map((session) => {
                const course = courses.find(({ id }) => id === session.courseId);
                // Classes at the same time, such as two that take turns, share the width.
                const beside = own.filter((s) => s.start < session.end && session.start < s.end);
                const width = 100 / beside.length;
                const title = course?.title ?? '';
                return (
                  <Link
                    key={session.id}
                    to={`/class/${session.id}`}
                    aria-label={`${t(`weekday.long.${day}`)}, ${title}, ${format.range(session.start, session.end)}`}
                    // Long names are split with a hyphen, which needs their language.
                    lang={/[a-z]/i.test(title) ? 'en' : 'bn'}
                    className="absolute overflow-hidden rounded-lg border border-card px-0.5 py-1 text-[0.625rem] leading-tight font-semibold break-words hyphens-auto text-white"
                    style={{
                      background: course?.color ?? '#4F46E5',
                      top: top(session.start),
                      height: top(session.end) - top(session.start),
                      width: `${width}%`,
                      left: `${beside.indexOf(session) * width}%`,
                    }}
                  >
                    {course?.code ?? title}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
