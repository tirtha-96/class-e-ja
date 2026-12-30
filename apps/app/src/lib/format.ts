import { fromBanglaDigits, toBanglaDigits, toMinutes } from '@class-e-ja/core';
import type { TFunction } from 'i18next';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSettings } from '../data/store';

/** Which Bangla day-part word goes with a time, like "সকাল ৯:৩০". */
export function dayPart(time: string): string {
  const hour = Math.floor(toMinutes(time) / 60);
  if (hour < 4) return 'midnight';
  if (hour < 6) return 'dawn';
  if (hour < 12) return 'morning';
  if (hour < 15) return 'noon';
  if (hour < 18) return 'afternoon';
  if (hour < 20) return 'evening';
  return 'night';
}

export interface Format {
  /** Digits in the chosen numeral style. */
  num: (value: number | string) => string;
  time: (time: string) => string;
  /** Only the numbers, like "৯:৩০". */
  clock: (time: string) => string;
  /** Only the part of the day, like "সকাল" or "AM". */
  part: (time: string) => string;
  range: (start: string, end: string) => string;
  date: (isoDate: string) => string;
  /** Only the month, short, like "Dec". */
  month: (isoDate: string) => string;
  /** Like "December 2026". */
  monthYear: (isoDate: string) => string;
  duration: (minutes: number) => string;
}

export function createFormat(t: TFunction, language: string, banglaNumerals: boolean): Format {
  const num = (value: number | string) =>
    // A room typed as ৪০২ is Room 402 in English.
    (language === 'bn' && banglaNumerals ? toBanglaDigits : fromBanglaDigits)(String(value));
  const clock = (time: string) => num(`${Number(time.slice(0, 2)) % 12 || 12}:${time.slice(3)}`);
  const part = (time: string) => t(`dayPart.${dayPart(time)}`);
  const time = (value: string) => t('format.time', { part: part(value), time: clock(value) });
  const locale = `${language === 'bn' ? 'bn-BD' : 'en-GB'}-u-nu-latn`;
  const dates = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const monthYears = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const months = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' });
  return {
    num,
    time,
    clock,
    part,
    range: (start, end) => `${time(start)} – ${clock(end)}`,
    date: (isoDate) => num(dates.format(new Date(`${isoDate}T00:00:00Z`))),
    month: (isoDate) => months.format(new Date(`${isoDate}T00:00:00Z`)),
    monthYear: (isoDate) => num(monthYears.format(new Date(`${isoDate}T00:00:00Z`))),
    duration: (minutes) => {
      const hours = Math.floor(minutes / 60);
      const rest = minutes % 60;
      const parts = [
        hours > 0 ? t('format.hours', { n: num(hours), count: hours }) : '',
        rest > 0 || hours === 0 ? t('format.minutes', { n: num(rest), count: rest }) : '',
      ];
      return parts.filter(Boolean).join(' ');
    },
  };
}

export function useFormat(): Format {
  const { t, i18n } = useTranslation();
  const { banglaNumerals } = useSettings();
  return useMemo(
    () => createFormat(t, i18n.language, banglaNumerals),
    [t, i18n.language, banglaNumerals],
  );
}
