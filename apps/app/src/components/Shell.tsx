import { useTranslation } from 'react-i18next';
import { NavLink, Outlet } from 'react-router';
import { hideToast, useToast } from '../lib/toast';
import { AlertsSheet } from './AlertsSheet';
import { Icon, type IconName } from './Icon';

const tabs: { to: string; icon: IconName; key: string }[] = [
  { to: '/', icon: 'today', key: 'today' },
  { to: '/week', icon: 'week', key: 'week' },
  { to: '/exams', icon: 'exam', key: 'exams' },
  { to: '/courses', icon: 'courses', key: 'courses' },
  { to: '/settings', icon: 'settings', key: 'settings' },
];

export function Toaster() {
  const { t } = useTranslation();
  const toast = useToast((state) => state.toast);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-22 z-20 mb-[env(safe-area-inset-bottom)] px-4"
    >
      {toast && (
        <div
          key={toast.id}
          className="toast pointer-events-auto mx-auto flex min-h-14 max-w-md items-center gap-2 rounded-2xl bg-stone-900 py-1 pr-2 pl-4 text-white shadow-lg dark:bg-stone-100 dark:text-stone-900"
        >
          <span className="flex-1 py-2">{toast.message}</span>
          <button
            type="button"
            onClick={toast.undo ?? hideToast}
            className="min-h-12 shrink-0 px-3 font-semibold text-indigo-300 dark:text-indigo-700"
          >
            {toast.undo ? t('common.undo') : t('common.ok')}
          </button>
        </div>
      )}
    </div>
  );
}

/** Main screens: page content with the tab bar below. */
export function Shell() {
  const { t } = useTranslation();
  return (
    <>
      <Outlet />
      <AlertsSheet />
      <nav
        aria-label={t('nav.label')}
        className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-card pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto flex max-w-xl">
          {tabs.map(({ to, icon, key }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className="group flex min-h-18 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium text-muted transition-colors duration-200 aria-[current=page]:font-semibold aria-[current=page]:text-link"
            >
              <span className="grid h-8 w-14 place-items-center rounded-full transition-colors duration-200 group-aria-[current=page]:bg-tint">
                <Icon name={icon} />
              </span>
              {t(`nav.${key}`)}
            </NavLink>
          ))}
        </div>
      </nav>
    </>
  );
}
