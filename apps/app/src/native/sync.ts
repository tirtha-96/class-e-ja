import { create } from 'zustand';
import { activeProfile, routineOf, useApp } from '../data/store';
import i18n from '../i18n';
import { createFormat } from '../lib/format';
import { deviceZone } from '../lib/time';
import { ClassEJaNative, isNative, type NativeStatus } from './plugin';
import { createSnapshot } from './snapshot';

/** What Android currently allows. Undefined on the web. */
export const useNativeStatus = create<{ status: NativeStatus | undefined }>(() => ({
  status: undefined,
}));

export const setNativeStatus = (status: NativeStatus) => useNativeStatus.setState({ status });

async function pushSnapshot(): Promise<void> {
  const { data } = useApp.getState();
  const profile = activeProfile(data);
  if (!profile) {
    await ClassEJaNative.setSnapshot({});
    return;
  }
  const { settings } = data;
  const t = i18n.getFixedT(settings.language);
  const snapshot = createSnapshot(
    routineOf(data, profile),
    settings,
    { now: new Date(), deviceZone: deviceZone(), vacationUntil: settings.vacationUntil },
    t,
    createFormat(t, settings.language, settings.banglaNumerals),
  );
  await ClassEJaNative.setSnapshot({ snapshot: JSON.stringify(snapshot) });
}

/** Hands Android a fresh schedule now, after every change and each time the app is opened. */
export function startNativeSync(): void {
  if (!isNative) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const sync = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      pushSnapshot().catch((error: unknown) => console.error('Schedule sync failed', error));
    }, 300);
  };
  sync();
  useApp.subscribe(sync);
  document.addEventListener('visibilitychange', () => {
    // Leaving the app may suspend the timer, so a pending change is written right away.
    if (document.visibilityState === 'hidden') {
      clearTimeout(timer);
      void pushSnapshot();
    } else {
      sync();
    }
  });
  void ClassEJaNative.getStatus().then(setNativeStatus);
  void ClassEJaNative.addListener('statusChanged', setNativeStatus);
}
