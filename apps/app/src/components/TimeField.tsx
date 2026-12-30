import { fromMinutes, isTime, toMinutes } from '@class-e-ja/core';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormat } from '../lib/format';

const ROW = 48;

interface WheelProps {
  label: string;
  options: { value: number; label: string }[];
  value: number;
  onChange: (value: number) => void;
}

/** A column that snaps while scrolling. Every row is also a button for taps and keyboards. */
function Wheel({ label, options, value, onChange }: WheelProps) {
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const index = options.findIndex((option) => option.value === value);

  useEffect(() => {
    ref.current?.scrollTo({ top: index * ROW });
  }, [index]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const settle = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const option = options[Math.round((ref.current?.scrollTop ?? 0) / ROW)];
      if (option && option.value !== value) onChange(option.value);
    }, 120);
  };

  return (
    <div
      ref={ref}
      role="group"
      aria-label={label}
      onScroll={settle}
      className="h-36 flex-1 snap-y snap-mandatory [scrollbar-width:none] overflow-y-auto overscroll-contain py-12"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className="block h-12 w-full snap-center rounded-xl text-lg text-muted tabular-nums aria-pressed:bg-tint aria-pressed:font-bold aria-pressed:text-link"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

interface TimeFieldProps {
  label: string;
  /** HH:mm. Anything else, such as an empty text, means not set yet. */
  value: string;
  onChange: (time: string) => void;
  /** Offers to take the time away again. */
  optional?: boolean;
}

export function TimeField({ label, value: time, onChange, optional }: TimeFieldProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const [open, setOpen] = useState(false);
  const known = isTime(time);
  const value = known ? time : '09:00';
  const total = toMinutes(value);
  const hour = Math.floor(total / 60);
  const minute = total % 60;
  const set = (h: number, m: number) => onChange(fromMinutes(h * 60 + m));

  const minutes = Array.from({ length: 12 }, (_, i) => i * 5);
  // Keep an unusual minute such as 9:47 selectable.
  if (!minutes.includes(minute)) minutes.push(minute);
  minutes.sort((a, b) => a - b);

  return (
    <div className="rounded-2xl border border-line bg-card">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          if (!known) onChange(value);
          setOpen(!open);
        }}
        className="flex min-h-14 w-full items-center justify-between gap-2 px-4"
      >
        <span className="text-sm font-semibold">{label}</span>
        <span className="text-lg font-bold text-link tabular-nums">
          {known ? format.time(value) : t('time.none')}
        </span>
      </button>
      {open && (
        <div className="flex gap-2 border-t border-line p-2">
          <Wheel
            label={t('time.hour')}
            options={Array.from({ length: 12 }, (_, i) => ({
              value: i,
              label: format.num(i || 12),
            }))}
            value={hour % 12}
            onChange={(h) => set(h + (hour >= 12 ? 12 : 0), minute)}
          />
          <Wheel
            label={t('time.minute')}
            options={minutes.map((m) => ({
              value: m,
              label: format.num(String(m).padStart(2, '0')),
            }))}
            value={minute}
            onChange={(m) => set(hour, m)}
          />
          <Wheel
            label={t('time.half')}
            options={[
              // "সকাল" or "রাত" for this hour in Bangla, AM or PM in English.
              { value: 0, label: format.part(fromMinutes((hour % 12) * 60)) },
              { value: 12, label: format.part(fromMinutes(((hour % 12) + 12) * 60)) },
            ]}
            value={hour >= 12 ? 12 : 0}
            onChange={(half) => set((hour % 12) + half, minute)}
          />
        </div>
      )}
      {open && optional && (
        <button
          type="button"
          onClick={() => {
            onChange('');
            setOpen(false);
          }}
          className="min-h-12 w-full border-t border-line font-semibold text-link"
        >
          {t('time.clear')}
        </button>
      )}
    </div>
  );
}
