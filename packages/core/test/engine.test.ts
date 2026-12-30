import { describe, expect, it } from 'vitest';
import {
  examCountdowns,
  nextClass,
  planDay,
  todayView,
  upcomingDays,
  weekTypeOf,
  type Override,
} from '../src/index';
import { at, profile, routine, session } from './fixtures';

const SUNDAY = '2026-12-20';

function override(changes: Partial<Override>): Override {
  return { id: 'o1', profileId: 'p1', date: SUNDAY, action: 'cancel', ...changes };
}

describe('todayView', () => {
  const sunday = routine({
    sessions: [
      session('late', { start: '11:30', end: '12:30', courseId: 'c2', room: 'Lab 1' }),
      session('early'),
      session('monday', { weekday: 1, start: '08:00', end: '09:00' }),
    ],
  });

  it('sorts classes and shows the break between them', () => {
    const { timeline } = todayView(sunday, at(`${SUNDAY}T08:00`));
    expect(
      timeline.map((item) => (item.type === 'break' ? item.minutes : item.occurrence.sessionId)),
    ).toEqual(['early', 90, 'late']);
  });

  it('prefers the session room and falls back to the course room', () => {
    const { classes } = planDay(sunday, SUNDAY, at(`${SUNDAY}T08:00`));
    expect(classes.map((c) => c.room)).toEqual(['402', 'Lab 1']);
    const noRoom = routine({ sessions: [session('s', { courseId: 'c2' })] });
    expect(planDay(noRoom, SUNDAY, at(`${SUNDAY}T08:00`)).classes[0]).not.toHaveProperty('room');
  });

  it.each([
    ['08:59', undefined, 'early'],
    ['09:00', 'early', 'late'],
    ['09:59', 'early', 'late'],
    ['10:00', undefined, 'late'],
    ['12:30', undefined, 'monday'],
  ])('at %s the current class is %s and the next is %s', (time, current, next) => {
    const view = todayView(sunday, at(`${SUNDAY}T${time}`));
    expect(view.current?.sessionId).toBe(current);
    expect(view.next?.sessionId).toBe(next);
  });

  it('changes day at midnight in Dhaka, whatever the device zone is', () => {
    const options = { deviceZone: 'America/New_York' };
    expect(todayView(sunday, at(`${SUNDAY}T23:59`, options)).date).toBe(SUNDAY);
    expect(todayView(sunday, at('2026-12-21T00:00', options)).date).toBe('2026-12-21');
  });

  it('handles an empty routine', () => {
    const view = todayView(routine(), at(`${SUNDAY}T08:00`));
    expect(view).toMatchObject({ timeline: [], current: undefined, next: undefined });
  });

  it('does not show a break between overlapping classes', () => {
    const overlapping = routine({
      sessions: [
        session('a', { end: '12:00' }),
        session('b', { start: '10:00', end: '11:00' }),
        session('c', { start: '12:00', end: '13:00' }),
        session('d', { start: '12:00', end: '12:30' }),
      ],
    });
    const { timeline } = todayView(overlapping, at(`${SUNDAY}T08:00`));
    expect(timeline.map((i) => (i.type === 'class' ? i.occurrence.sessionId : 'break'))).toEqual([
      'a',
      'b',
      'd',
      'c',
    ]);
  });

  it('skips sessions whose course was deleted', () => {
    const orphan = routine({ sessions: [session('x', { courseId: 'gone' })] });
    expect(todayView(orphan, at(`${SUNDAY}T08:00`)).classes).toEqual([]);
  });
});

describe('device timezone and DST', () => {
  it('keeps the wall-clock time when clocks change', () => {
    const london = routine({
      profile: { ...profile, timezone: 'device' },
      sessions: [session('s')],
    });
    const options = { now: new Date('2026-03-21T12:00:00Z'), deviceZone: 'Europe/London' };
    // Clocks go forward on 2026-03-29.
    expect(planDay(london, '2026-03-22', options).classes[0]?.startAt.toISOString()).toBe(
      '2026-03-22T09:00:00.000Z',
    );
    expect(planDay(london, '2026-03-29', options).classes[0]?.startAt.toISOString()).toBe(
      '2026-03-29T08:00:00.000Z',
    );
  });
});

describe('Week A/B', () => {
  // The anchor is a Tuesday; its Saturday-start week begins on 2026-12-19.
  const ab = { ...profile, weekMode: 'AB' as const, weekAnchorDate: '2026-12-22' };

  it('alternates every week, also before the anchor', () => {
    expect(weekTypeOf(ab, '2026-12-19')).toBe('A');
    expect(weekTypeOf(ab, '2026-12-25')).toBe('A');
    expect(weekTypeOf(ab, '2026-12-26')).toBe('B');
    expect(weekTypeOf(ab, '2026-12-18')).toBe('B');
    expect(weekTypeOf(ab, '2026-12-11')).toBe('A');
  });

  it('is off without alternation or an anchor', () => {
    expect(weekTypeOf(profile, SUNDAY)).toBeUndefined();
    expect(weekTypeOf({ ...profile, weekMode: 'AB' }, SUNDAY)).toBeUndefined();
  });

  it('shows only the classes of that week', () => {
    const data = routine({
      profile: ab,
      sessions: [session('a', { weekType: 'A' }), session('b', { weekType: 'B' }), session('both')],
    });
    const shown = (date: string) =>
      planDay(data, date, at(`${SUNDAY}T08:00`)).classes.map((c) => c.sessionId);
    expect(shown(SUNDAY)).toEqual(['a', 'both']);
    expect(shown('2026-12-27')).toEqual(['b', 'both']);
  });

  it('finds a class that is two weeks away', () => {
    const data = routine({ profile: ab, sessions: [session('a', { weekType: 'A' })] });
    expect(nextClass(data, at(`${SUNDAY}T09:00`))?.date).toBe('2027-01-03');
  });
});

describe('weekends and vacation', () => {
  it('marks weekend days but still shows their classes', () => {
    const friday = routine({ sessions: [session('s', { weekday: 5 })] });
    const plan = planDay(friday, '2026-12-25', at(`${SUNDAY}T08:00`));
    expect(plan.isWeekend).toBe(true);
    expect(plan.classes).toHaveLength(1);
  });

  it('pauses classes until the day they resume', () => {
    const data = routine({ sessions: [session('s')] });
    const options = at(`${SUNDAY}T08:00`, { vacationUntil: '2027-01-17' });
    expect(todayView(data, options)).toMatchObject({ isVacation: true, classes: [] });
    expect(nextClass(data, options)?.date).toBe('2027-01-17');
  });

  it('ignores a vacation that is over', () => {
    const data = routine({ sessions: [session('s')] });
    const options = at(`${SUNDAY}T08:00`, { vacationUntil: '2026-12-01' });
    expect(nextClass(data, options)?.date).toBe(SUNDAY);
  });
});

describe('overrides', () => {
  const sessions = [session('s1'), session('s2', { start: '11:00', end: '12:00' })];
  const plan = (...overrides: Override[]) =>
    planDay(routine({ sessions, overrides }), SUNDAY, at(`${SUNDAY}T08:00`)).classes;

  it('cancels one class', () => {
    expect(plan(override({ sessionId: 's1' })).map((c) => c.sessionId)).toEqual(['s2']);
  });

  it('cancels the whole day but keeps extra classes', () => {
    const extra = override({
      id: 'x',
      action: 'extra',
      courseId: 'c2',
      start: '15:00',
      end: '16:00',
      note: 'Make-up',
    });
    expect(plan(override({}), extra)).toMatchObject([
      { key: `x@${SUNDAY}`, change: 'extra', note: 'Make-up', start: '15:00' },
    ]);
  });

  it('moves a class and keeps times that were not changed', () => {
    const moved = { action: 'reschedule', sessionId: 's1' } as const;
    expect(
      plan(override({ ...moved, start: '13:00', end: '14:00', note: 'Moved' }))[1],
    ).toMatchObject({
      sessionId: 's1',
      start: '13:00',
      end: '14:00',
      change: 'reschedule',
      note: 'Moved',
    });
    expect(plan(override(moved))[0]).toMatchObject({ start: '09:00', end: '10:00' });
  });

  it('ignores other dates and incomplete extra classes', () => {
    expect(
      plan(
        override({ date: '2026-12-27' }),
        override({ action: 'extra', courseId: 'c1' }),
        override({ action: 'extra', courseId: 'c1', start: '15:00' }),
        override({ action: 'extra', start: '15:00', end: '16:00' }),
      ),
    ).toHaveLength(2);
  });
});

describe('upcoming days and exams', () => {
  it('lists days starting today', () => {
    const days = upcomingDays(routine(), at('2026-12-31T20:00'), 3);
    expect(days.map((d) => d.date)).toEqual(['2026-12-31', '2027-01-01', '2027-01-02']);
  });

  it('counts down to exams, soonest first, and drops past ones', () => {
    const exam = (id: string, date: string, start?: string) => ({
      id,
      profileId: 'p1',
      kind: 'final' as const,
      title: id,
      date,
      ...(start ? { start } : {}),
    });
    const data = routine({
      exams: [
        exam('later', '2026-12-30'),
        exam('past', '2026-12-19'),
        exam('afternoon', SUNDAY, '14:00'),
        exam('morning', SUNDAY, '10:00'),
      ],
    });
    expect(
      examCountdowns(data, at(`${SUNDAY}T23:00`)).map(({ exam: e, daysLeft }) => [e.id, daysLeft]),
    ).toEqual([
      ['morning', 0],
      ['afternoon', 0],
      ['later', 10],
    ]);
  });
});
