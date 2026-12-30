import { dateInZone, toMinutes, type Occurrence } from '@class-e-ja/core';
import { useFormat } from '../lib/format';

/** The whole day on one line: every class as long as it lasts, and where you are now. */
export function DayRibbon({
  classes,
  now,
  zone,
}: {
  classes: Occurrence[];
  now: Date;
  zone: string;
}) {
  const format = useFormat();
  const [first] = classes;
  if (!first) return null;
  const last = classes.reduce((a, b) => (b.end > a.end ? b : a));
  const from = toMinutes(first.start);
  const total = toMinutes(last.end) - from;
  const left = (minutes: number) => `${((minutes - from) / total) * 100}%`;
  const elapsed = from + (now.getTime() - first.startAt.getTime()) / 60_000;
  const isRunning =
    dateInZone(now, zone) === first.date && elapsed > from && elapsed < from + total;
  return (
    <div aria-hidden className="mt-6">
      <div className="relative h-4">
        {classes.map((c) => (
          <span
            key={c.key}
            className={`absolute inset-y-1 rounded-full ${c.endAt <= now ? 'bg-white/35' : c.startAt <= now ? 'bg-white' : 'bg-white/70'}`}
            style={{
              left: left(toMinutes(c.start)),
              // A small gap keeps classes apart that follow each other directly.
              width: `calc(${((toMinutes(c.end) - toMinutes(c.start)) / total) * 100}% - 3px)`,
            }}
          />
        ))}
        {isRunning && (
          <span
            className="absolute -inset-y-0.5 w-1 -translate-x-1/2 rounded-full bg-stone-900 ring-2 ring-white"
            style={{ left: left(elapsed) }}
          />
        )}
      </div>
      <div className="mt-1 flex justify-between text-sm tabular-nums">
        <span>{format.time(first.start)}</span>
        <span>{format.time(last.end)}</span>
      </div>
    </div>
  );
}
