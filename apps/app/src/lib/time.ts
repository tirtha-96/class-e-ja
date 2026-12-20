import type { EngineOptions } from '@class-e-ja/core';
import { useEffect, useState } from 'react';
import { useSettings } from '../data/store';

export const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The current time, refreshed exactly when the clock passes the next `step` milliseconds. */
export function useNow(step = 60_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = setTimeout(refresh, step - (Date.now() % step));
    // Timers sleep while the app is in the background, so catch up on return.
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [now, step]);
  return now;
}

export function useEngineOptions(): EngineOptions {
  const now = useNow();
  const { vacationUntil } = useSettings();
  return { now, deviceZone: deviceZone(), vacationUntil };
}
