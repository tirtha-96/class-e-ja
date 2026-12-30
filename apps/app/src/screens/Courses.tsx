import { weekOrder } from '@class-e-ja/core';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon } from '../components/Icon';
import { Empty, IconLink, LinkButton, Page } from '../components/ui';
import { useRoutine } from '../data/store';
import { useFormat } from '../lib/format';

const firstLetter = (title: string) =>
  typeof Intl.Segmenter === 'function'
    ? ([...new Intl.Segmenter('bn').segment(title)][0]?.segment ?? '')
    : title.slice(0, 1);

export default function Courses() {
  const { t } = useTranslation();
  const format = useFormat();
  const { profile, courses, sessions } = useRoutine();
  return (
    <Page
      title={t('nav.courses')}
      action={<IconLink to="/class/new" icon="plus" label={t('class.add')} />}
    >
      {courses.length === 0 ? (
        <Empty icon="courses" title={t('courses.emptyTitle')} text={t('courses.emptyText')}>
          <LinkButton to="/class/new">{t('class.add')}</LinkButton>
        </Empty>
      ) : (
        <ul className="flex flex-col gap-2">
          {courses.map((course) => {
            const own = sessions.filter(({ courseId }) => courseId === course.id);
            const count = own.length;
            const days = weekOrder(profile.weekStartsOn).filter((day) =>
              own.some(({ weekday }) => weekday === day),
            );
            return (
              <li key={course.id}>
                <Link
                  to={`/courses/${course.id}`}
                  className="flex min-h-16 items-center gap-3 rounded-[20px] border border-line bg-card p-3"
                >
                  <span
                    aria-hidden
                    className="grid size-12 shrink-0 place-items-center rounded-2xl text-xl font-bold text-white"
                    style={{ background: course.color }}
                  >
                    {/* A whole letter with its vowel sign, which is several characters in Bangla. */}
                    {firstLetter(course.title)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold break-words">{course.title}</span>
                    <span className="block text-sm text-muted">
                      {[
                        course.code && format.num(course.code),
                        course.teacher,
                        t('courses.perWeek', { n: format.num(count), count }),
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                    {days.length > 0 && (
                      <span className="mt-1.5 flex flex-wrap gap-1">
                        {days.map((day) => (
                          <span
                            key={day}
                            className="rounded-md bg-tint px-2 text-xs leading-6 font-medium text-link"
                          >
                            {t(`weekday.short.${day}`)}
                          </span>
                        ))}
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
    </Page>
  );
}
