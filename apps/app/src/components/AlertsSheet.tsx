import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apply, useApp, useSettings } from '../data/store';
import { showToast } from '../lib/toast';
import { brandOf } from '../native/brands';
import { ClassEJaNative, isNative, type NativeStatus } from '../native/plugin';
import { setNativeStatus, useNativeStatus } from '../native/sync';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { Button, Chips } from './ui';

const LATER = 'alerts-later';
/** Asked once per phone: Android cannot tell whether the maker's own switch is on. */
const BACKGROUND_DONE = 'alerts-background';

type Step = 'notifications' | 'exact' | 'battery' | 'autostart';

function nextStep(status: NativeStatus, backgroundDone: boolean): Step | undefined {
  if (!status.notifications) return 'notifications';
  if (!status.exactAlarms) return 'exact';
  // Phones of these makers stop closed apps, and then no reminder arrives at all.
  const brand = brandOf(status);
  if (!brand || backgroundDone) return undefined;
  if (!status.batteryUnrestricted) return 'battery';
  return brand === 'samsung' || status.autostart ? undefined : 'autostart';
}

/**
 * Asks for what Android needs, right after the first class or exam is added. Without this, Android
 * drops every reminder silently and the app looks broken.
 */
export function AlertsSheet() {
  const { t } = useTranslation();
  const status = useNativeStatus((state) => state.status);
  const hasReminders = useApp(({ data }) => data.sessions.length > 0 || data.exams.length > 0);
  const { reminderStyle } = useSettings();
  const [later, setLater] = useState(() => localStorage.getItem(LATER) !== null);
  const [backgroundDone, setBackgroundDone] = useState(
    () => localStorage.getItem(BACKGROUND_DONE) !== null,
  );
  const step = status && nextStep(status, backgroundDone);
  const open = step !== undefined && hasReminders && !later;
  const wasOpen = useRef(false);

  useEffect(() => {
    if (!open && wasOpen.current && !later) showToast(t('alerts.ready'));
    wasOpen.current = open;
  }, [open, later, t]);

  const finishBackground = () => {
    localStorage.setItem(BACKGROUND_DONE, '1');
    setBackgroundDone(true);
  };
  const skip = () => {
    if (step === 'battery' || step === 'autostart') return finishBackground();
    localStorage.setItem(LATER, '1');
    setLater(true);
  };

  if (!isNative || !status) return null;
  const words = {
    notifications: ['alerts.title', 'alerts.text'],
    exact: ['alerts.exactTitle', 'alerts.exactText'],
    battery: ['battery.title', 'battery.general'],
    autostart: ['battery.autostart', `battery.${brandOf(status) ?? 'general'}`],
  }[step ?? 'notifications'] as [string, string];
  const actions = {
    notifications: () => void ClassEJaNative.requestNotifications().then(setNativeStatus),
    exact: () => void ClassEJaNative.openExactAlarmSettings(),
    battery: () => void ClassEJaNative.requestUnrestricted(),
    autostart: () => void ClassEJaNative.openBackgroundSettings().then(finishBackground),
  };
  return (
    <Sheet open={open} labelledBy="alerts-title" onClose={skip}>
      <span className="grid size-14 shrink-0 place-items-center rounded-full bg-tint text-link">
        <Icon name="bell" className="size-7" />
      </span>
      <div>
        <h2 id="alerts-title" className="text-2xl font-bold">
          {t(words[0])}
        </h2>
        <p className="mt-2 text-muted">{t(words[1])}</p>
      </div>
      {step === 'notifications' && (
        <Chips
          label={t('alerts.style')}
          options={(['notify', 'alarm'] as const).map((value) => ({
            value,
            label: t(`alerts.${value}`),
          }))}
          selected={[reminderStyle]}
          onToggle={(value) => void apply({ settings: { reminderStyle: value } })}
        />
      )}
      <Button onClick={actions[step ?? 'notifications']}>
        {t(
          step === 'notifications'
            ? 'alerts.allow'
            : step === 'battery'
              ? 'reminders.allow'
              : 'reminders.openSettings',
        )}
      </Button>
      <Button variant="ghost" className="-mt-3" onClick={skip}>
        {t('install.later')}
      </Button>
    </Sheet>
  );
}
