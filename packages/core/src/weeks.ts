import { addDays } from './dates';
import { weekTypeOf } from './engine';
import type { Profile } from './types';

/** Turns on Week A/B. If it was off, the week of `today` becomes Week A. */
export function withAlternatingWeeks(profile: Profile, today: string): Profile {
  return weekTypeOf(profile, today)
    ? profile
    : { ...profile, weekMode: 'AB', weekAnchorDate: today };
}

/** Exchanges Week A and B, for when a holiday or a cancelled week shifted the order. */
export function swapWeeks(profile: Profile): Profile {
  return profile.weekAnchorDate
    ? { ...profile, weekAnchorDate: addDays(profile.weekAnchorDate, 7) }
    : profile;
}

/** The week type of something that happens this week, or else next week. */
export function weekTypeFor(profile: Profile, today: string, thisWeek: boolean): 'A' | 'B' {
  return (weekTypeOf(profile, today) !== 'B') === thisWeek ? 'A' : 'B';
}

/** "B1/B2" is two groups taking turns. Anything else is a single group. */
export function splitGroups(group: string): string[] {
  return group
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean);
}
