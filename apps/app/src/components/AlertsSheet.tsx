import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apply, useApp, useSettings } from '../data/store';
import { showToast } from '../lib/toast';
import { ClassEJaNative, isNative } from '../native/plugin';
import { setNativeStatus, useNativeStatus } from '../native/sync';
import { Icon } from './Icon';
import { Button, Chips } from './ui';

const LATER = 'alerts-later';

/**
 * Asks for what Android needs, right after the first class is added. Without this, Android drops
 * every reminder silently and the app looks broken.
 */
export function AlertsSheet() {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const status = useNativeStatus((state) => state.status);
  const hasClasses = useApp((state) => state.data.sessions.length > 0);
  const { reminderStyle } = useSettings();
  const [later, setLater] = useState(() => localStorage.getItem(LATER) !== null);
  const step = !status
    ? undefined
    : !status.notifications
      ? 'notifications'
      : !status.exactAlarms
        ? 'exact'
        : undefined;
  const open = step !== undefined && hasClasses && !later;
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open) {
      dialog.current?.showModal();
    } else if (wasOpen.current) {
      dialog.current?.close();
      if (!later) showToast(t('alerts.ready'));
    }
    wasOpen.current = open;
  }, [open, later, t]);

  const skip = () => {
    localStorage.setItem(LATER, '1');
    setLater(true);
  };

  if (!isNative) return null;
  return (
    <dialog
      ref={dialog}
      aria-labelledby="alerts-title"
      onCancel={(event) => {
        event.preventDefault();
        skip();
      }}
      className="sheet mx-auto mt-auto mb-0 w-full max-w-xl rounded-t-[2rem] bg-card p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-ink"
    >
      <div className="flex flex-col gap-5">
        <span className="grid size-14 place-items-center rounded-full bg-tint text-link">
          <Icon name="bell" className="size-7" />
        </span>
        {step === 'exact' ? (
          <>
            <div>
              <h2 id="alerts-title" className="text-2xl font-bold">
                {t('alerts.exactTitle')}
              </h2>
              <p className="mt-2 text-muted">{t('alerts.exactText')}</p>
            </div>
            <Button onClick={() => void ClassEJaNative.openExactAlarmSettings()}>
              {t('reminders.openSettings')}
            </Button>
          </>
        ) : (
          <>
            <div>
              <h2 id="alerts-title" className="text-2xl font-bold">
                {t('alerts.title')}
              </h2>
              <p className="mt-2 text-muted">{t('alerts.text')}</p>
            </div>
            <Chips
              label={t('alerts.style')}
              options={(['notify', 'alarm'] as const).map((value) => ({
                value,
                label: t(`alerts.${value}`),
              }))}
              selected={[reminderStyle]}
              onToggle={(value) => void apply({ settings: { reminderStyle: value } })}
            />
            <Button
              onClick={() => void ClassEJaNative.requestNotifications().then(setNativeStatus)}
            >
              {t('alerts.allow')}
            </Button>
          </>
        )}
        <Button variant="ghost" className="-mt-3" onClick={skip}>
          {t('install.later')}
        </Button>
      </div>
    </dialog>
  );
}
