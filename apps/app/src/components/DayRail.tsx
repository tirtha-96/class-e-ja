import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useFormat } from '../lib/format';
import { Icon } from './Icon';

/** The day as a rail: times on the left, classes in their own color on the right. */
export function DayRail({ children }: { children: ReactNode }) {
  return <ol className="flex flex-col gap-2">{children}</ol>;
}

interface RailClassProps {
  title: string;
  start: string;
  end: string;
  /** Room, teacher and so on. */
  details: string[];
  color: string | undefined;
  to?: string | undefined;
  note?: string;
  state?: 'done' | 'now' | undefined;
}

export function RailClass({
  title,
  start,
  end,
  details,
  color = '#4F46E5',
  to,
  note,
  state,
}: RailClassProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const isNow = state === 'now';
  const block = (
    <span
      className={`relative flex min-h-18 flex-1 items-center gap-3 overflow-hidden rounded-2xl bg-card py-3 pr-3 pl-4 ${isNow ? 'text-white' : ''}`}
      style={{
        // Browsers without color-mix keep the plain card.
        background: isNow ? color : `color-mix(in srgb, ${color} 11%, var(--card))`,
      }}
    >
      {!isNow && (
        <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: color }} />
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[1.0625rem] leading-snug font-semibold break-words">
          {title}
        </span>
        <span className={`block text-sm tabular-nums ${isNow ? '' : 'text-muted'}`}>
          {[t('today.until', { time: format.clock(end) }), ...details].join(', ')}
        </span>
        {note && (
          <span className={`block text-sm font-medium ${isNow ? '' : 'text-link'}`}>{note}</span>
        )}
      </span>
      {state === 'done' && <Icon name="check" className="size-5 text-muted" />}
    </span>
  );
  const className =
    'flex items-stretch gap-3 transition-transform duration-150 active:scale-[0.985]';
  const content = (
    <>
      <span className="w-12 shrink-0 pt-3 text-right leading-tight">
        <span className="block font-semibold tabular-nums">{format.clock(start)}</span>
        <span className="block text-xs text-muted">{format.part(start)}</span>
      </span>
      {block}
    </>
  );
  return (
    <li className={state === 'done' ? 'opacity-60' : ''}>
      {to ? (
        <Link to={to} className={className}>
          {content}
        </Link>
      ) : (
        <div className={className}>{content}</div>
      )}
    </li>
  );
}

export function RailBreak({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-center gap-3 text-sm text-muted">
      <span className="flex w-12 shrink-0 justify-end">
        <Icon name="coffee" className="size-5" />
      </span>
      <span className="flex-1 py-1 pl-4">{children}</span>
    </li>
  );
}
