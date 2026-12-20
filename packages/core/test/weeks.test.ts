import { describe, expect, it } from 'vitest';
import {
  nextClass,
  splitGroups,
  swapWeeks,
  weekTypeFor,
  weekTypeOf,
  withAlternatingWeeks,
} from '../src/index';
import { at, profile, routine, session } from './fixtures';

const SUNDAY = '2026-12-20';

describe('alternating weeks', () => {
  const ab = withAlternatingWeeks(profile, SUNDAY);

  it('starts with this week as Week A and keeps an existing order', () => {
    expect(weekTypeOf(ab, SUNDAY)).toBe('A');
    expect(withAlternatingWeeks(ab, '2026-12-27')).toBe(ab);
  });

  it('turns "this week" and "next week" into a week type', () => {
    expect(weekTypeFor(ab, SUNDAY, true)).toBe('A');
    expect(weekTypeFor(ab, SUNDAY, false)).toBe('B');
    expect(weekTypeFor(ab, '2026-12-27', true)).toBe('B');
    expect(weekTypeFor(ab, '2026-12-27', false)).toBe('A');
  });

  it('gives B2 a lab next week, then every second week, and can swap', () => {
    const lab = session('lab', { weekType: weekTypeFor(ab, SUNDAY, false) });
    const next = (day: string, p = ab) =>
      nextClass(routine({ profile: p, sessions: [lab] }), at(`${day}T08:00`))?.date;
    expect(next(SUNDAY)).toBe('2026-12-27');
    expect(next('2026-12-28')).toBe('2027-01-10');
    expect(next(SUNDAY, swapWeeks(ab))).toBe(SUNDAY);
  });

  it('has nothing to swap without alternating weeks', () => {
    expect(swapWeeks(profile)).toBe(profile);
  });

  it('splits groups that take turns', () => {
    expect(splitGroups('B1 / B2')).toEqual(['B1', 'B2']);
    expect(splitGroups('B1')).toEqual(['B1']);
  });
});
