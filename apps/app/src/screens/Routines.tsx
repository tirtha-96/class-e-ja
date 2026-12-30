import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Icon } from '../components/Icon';
import { LinkButton, Page } from '../components/ui';
import { profileName } from '../data/profiles';
import { apply, useApp, useRoutine } from '../data/store';
import { useFormat } from '../lib/format';

export default function Routines() {
  const { t } = useTranslation();
  const format = useFormat();
  const { profiles, sessions, exams } = useApp((state) => state.data);
  const active = useRoutine().profile.id;
  return (
    <Page title={t('routines.title')} back="/settings">
      <p className="text-muted">{t('routines.text')}</p>
      <ul className="flex flex-col gap-2">
        {profiles.map((profile) => {
          const own = (rows: { profileId: string }[]) =>
            rows.filter(({ profileId }) => profileId === profile.id).length;
          const [classes, tests] = [own(sessions), own(exams)];
          const shown = profile.id === active;
          return (
            <li
              key={profile.id}
              className={`flex items-center rounded-[20px] border bg-card ${shown ? 'border-accent' : 'border-line'}`}
            >
              <button
                type="button"
                aria-pressed={shown}
                onClick={() => void apply({ settings: { activeProfileId: profile.id } })}
                className="flex min-h-18 min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-left"
              >
                <span
                  className={`grid size-7 shrink-0 place-items-center rounded-full ${shown ? 'bg-accent text-white' : 'border-2 border-line'}`}
                >
                  {shown && <Icon name="check" className="size-4" />}
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold break-words">{profileName(t, profile)}</span>
                  <span className="block text-sm text-muted">
                    {[
                      t('review.classes', { n: format.num(classes), count: classes }),
                      tests > 0 && t('review.exams', { n: format.num(tests), count: tests }),
                      profile.remindersOff && t('routines.silent'),
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </span>
                </span>
              </button>
              <Link
                to={`/profile/${profile.id}`}
                aria-label={t('settings.editProfile', { name: profileName(t, profile) })}
                className="grid size-14 shrink-0 place-items-center text-link"
              >
                <Icon name="edit" className="size-5" />
              </Link>
            </li>
          );
        })}
      </ul>
      <LinkButton to="/routines/new">
        <Icon name="plus" />
        {t('routines.add')}
      </LinkButton>
    </Page>
  );
}
