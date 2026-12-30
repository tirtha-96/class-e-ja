import { addDays, isIsoDate, startOfWeek, weekdayOf, weekOrder } from '@class-e-ja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormat } from '../lib/format';
import { Icon } from './Icon';

interface DateFieldProps {
  label: string;
  /** ISO date. Anything else means not set yet. */
  value: string;
  today: string;
  weekStartsOn: number;
  /** Earlier days cannot be chosen. */
  min?: string;
  error?: string | undefined;
  onChange: (date: string) => void;
}

/** A calendar in the language of the app. The browser's own one follows the phone instead. */
export function DateField({
  label,
  value,
  today,
  weekStartsOn,
  min = '',
  error,
  onChange,
}: DateFieldProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const known = isIsoDate(value);
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState((known ? value : today).slice(0, 7));
  const first = `${month}-01`;
  const move = (days: number) => setMonth(addDays(first, days).slice(0, 7));
  // Six weeks fit every month, so the calendar never changes height.
  const start = startOfWeek(first, weekStartsOn);
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const arrow = 'grid size-12 place-items-center rounded-xl text-link disabled:opacity-30';

  return (
    <div className="flex flex-col gap-1">
      <div className={`rounded-2xl border bg-card ${error ? 'border-red' : 'border-line'}`}>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => {
            if (!open) setMonth((known ? value : today).slice(0, 7));
            setOpen(!open);
          }}
          className="flex min-h-14 w-full items-center justify-between gap-3 px-4"
        >
          <span className="text-sm font-semibold">{label}</span>
          <span className="text-right text-lg leading-tight font-bold text-link">
            {known
              ? t('today.onDay', {
                  day: t(`weekday.long.${weekdayOf(value)}`),
                  date: format.date(value),
                })
              : t('date.none')}
          </span>
        </button>
        {open && (
          <div className="border-t border-line p-2">
            <div className="flex items-center justify-between">
              <button
                type="button"
                className={arrow}
                aria-label={t('date.previous')}
                disabled={first <= min}
                onClick={() => move(-1)}
              >
                <Icon name="back" />
              </button>
              <p aria-live="polite" className="font-semibold">
                {format.monthYear(first)}
              </p>
              <button
                type="button"
                className={arrow}
                aria-label={t('date.next')}
                onClick={() => move(31)}
              >
                <Icon name="next" />
              </button>
            </div>
            <div className="grid grid-cols-7 text-center">
              {weekOrder(weekStartsOn).map((day) => (
                <span key={day} aria-hidden className="py-1 text-xs font-medium text-muted">
                  {t(`weekday.short.${day}`)}
                </span>
              ))}
              {days.map((date) => (
                <button
                  key={date}
                  type="button"
                  aria-label={format.date(date)}
                  aria-pressed={date === value}
                  aria-current={date === today ? 'date' : undefined}
                  disabled={date < min}
                  onClick={() => {
                    onChange(date);
                    setOpen(false);
                  }}
                  className={`h-12 rounded-xl tabular-nums disabled:opacity-30 aria-pressed:bg-accent aria-pressed:text-white ${date.startsWith(month) ? '' : 'text-muted opacity-60'} ${date === today ? 'font-bold ring-1 ring-link ring-inset' : ''}`}
                >
                  {format.num(Number(date.slice(8)))}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      {error && <span className="text-sm text-red">{error}</span>}
    </div>
  );
}
