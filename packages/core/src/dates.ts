import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import type { Profile, Weekday } from './types';

const DAY_MS = 86_400_000;

/** IANA zone for a profile. `deviceZone` is passed in so core stays platform-free. */
export function zoneOf(profile: Pick<Profile, 'timezone'>, deviceZone: string): string {
  return profile.timezone === 'device' ? deviceZone : profile.timezone;
}

// ISO dates are plain calendar days, so arithmetic is done in UTC, where every day has 24 hours.
const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`);

export function addDays(date: string, days: number): string {
  return new Date(toUtc(date) + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

export function weekdayOf(date: string): Weekday {
  return new Date(toUtc(date)).getUTCDay() as Weekday;
}

export function isIsoDate(value: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(toUtc(value)) &&
    // Rejects dates that roll over, such as 2026-02-30.
    addDays(value, 0) === value
  );
}

export function isTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** The calendar day at `now` in `zone`. */
export function dateInZone(now: Date, zone: string): string {
  return formatInTimeZone(now, zone, 'yyyy-MM-dd');
}

/** The instant of a wall-clock time in `zone`. */
export function instantOf(date: string, time: string, zone: string): Date {
  return fromZonedTime(`${date}T${time}:00`, zone);
}

export function toMinutes(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

export function fromMinutes(minutes: number): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

export function weekOrder(weekStartsOn: number): Weekday[] {
  return Array.from({ length: 7 }, (_, i) => ((weekStartsOn + i) % 7) as Weekday);
}

export function startOfWeek(date: string, weekStartsOn: number): string {
  return addDays(date, -((weekdayOf(date) - weekStartsOn + 7) % 7));
}
