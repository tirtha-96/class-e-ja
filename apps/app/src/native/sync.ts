import type { Routine } from '@class-e-ja/core';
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
  const { data, failed } = useApp.getState();
  // Data that could not be read is not an empty routine: the reminders Android has are still right.
  if (failed) return;
  const profile = activeProfile(data);
  if (!profile) {
    await ClassEJaNative.setSnapshot({});
    return;
  }
  const { settings } = data;
  const t = i18n.getFixedT(settings.language);
  const snapshot = createSnapshot(
    [profile, ...data.profiles.filter((other) => other !== profile)].map((p) =>
      routineOf(data, p),
    ) as [Routine, ...Routine[]],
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
  const push = () => {
    clearTimeout(timer);
    pushSnapshot().catch((error: unknown) => console.error('Schedule sync failed', error));
  };
  const sync = () => {
    clearTimeout(timer);
    timer = setTimeout(push, 300);
  };
  sync();
  useApp.subscribe(sync);
  document.addEventListener('visibilitychange', () => {
    // Leaving the app may suspend the timer, so a pending change is written right away.
    if (document.visibilityState === 'hidden') push();
    else sync();
  });
  void ClassEJaNative.getStatus().then(setNativeStatus);
  void ClassEJaNative.addListener('statusChanged', setNativeStatus);
}
