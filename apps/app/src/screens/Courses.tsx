import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon } from '../components/Icon';
import { Empty, IconLink, LinkButton, Page } from '../components/ui';
import { useRoutine } from '../data/store';
import { useFormat } from '../lib/format';

export default function Courses() {
  const { t } = useTranslation();
  const format = useFormat();
  const { courses, sessions } = useRoutine();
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
            const count = sessions.filter(({ courseId }) => courseId === course.id).length;
            return (
              <li key={course.id}>
                <Link
                  to={`/courses/${course.id}`}
                  className="flex min-h-16 items-center gap-3 rounded-[20px] border border-line bg-card p-3"
                >
                  <span
                    aria-hidden
                    className="size-10 shrink-0 rounded-xl"
                    style={{ background: course.color }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold break-words">{course.title}</span>
                    <span className="block text-sm text-muted">
                      {[
                        course.code && format.num(course.code),
                        course.teacher,
                        t('courses.perWeek', { n: format.num(count), count }),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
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
