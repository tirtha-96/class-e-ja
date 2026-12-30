import { describe, expect, it } from 'vitest';
import { buildSchedule, DEFAULT_SETTINGS, type Routine, type Settings } from '../src/index';
import { at, routine, session } from './fixtures';

const sunday = routine({
  sessions: [
    session('first'),
    session('second', { start: '10:00', end: '11:00' }),
    session('muted', { start: '12:00', end: '13:00', courseId: 'c2' }),
  ],
});

function reminders(
  data: Routine,
  now: string,
  settings: Partial<Settings> = {},
  vacationUntil?: string,
) {
  const all = { ...DEFAULT_SETTINGS, startNotification: false, ...settings };
  return buildSchedule(data, all, at(now, { vacationUntil }), 7).reminders.map(
    (r) => `${r.kind} ${r.date} ${r.time}`,
  );
}

describe('buildSchedule', () => {
  it('reminds before each class whose course has reminders on', () => {
    expect(reminders(sunday, '2026-12-20T08:00')).toEqual([
      'class 2026-12-20 08:50',
      'class 2026-12-20 09:50',
    ]);
  });

  it('skips reminders that are already past', () => {
    expect(reminders(sunday, '2026-12-20T08:50')).toEqual(['class 2026-12-20 09:50']);
  });

  it('goes class by class: before it, at its start, then the same for the next one', () => {
    expect(reminders(sunday, '2026-12-20T08:00', { startNotification: true })).toEqual([
      'class 2026-12-20 08:50',
      'start 2026-12-20 09:00',
      'class 2026-12-20 09:50',
      'start 2026-12-20 10:00',
    ]);
  });

  it('knows which class follows the one that starts', () => {
    const { reminders: list } = buildSchedule(sunday, DEFAULT_SETTINGS, at('2026-12-20T08:55'), 1);
    const starts = list.flatMap((r) => (r.kind === 'start' ? [r.next?.sessionId] : []));
    expect(starts).toEqual(['second', 'muted']);
  });

  it('can be turned off, leaving only the first-class alarm', () => {
    const settings = {
      reminderMinutesBefore: 0,
      firstClassAlarm: { enabled: true, minutesBefore: 60 },
    };
    expect(reminders(sunday, '2026-12-20T06:00', settings)).toEqual([
      'firstClass 2026-12-20 08:00',
    ]);
  });

  it('moves an alarm before midnight to the previous day', () => {
    const early = routine({ sessions: [session('s', { weekday: 1, start: '00:30' })] });
    const settings = { firstClassAlarm: { enabled: true, minutesBefore: 60 } };
    expect(reminders(early, '2026-12-20T12:00', settings)).toEqual([
      'firstClass 2026-12-20 23:30',
      'class 2026-12-21 00:20',
    ]);
  });

  describe('exams', () => {
    const final = {
      id: 'x',
      profileId: 'p1',
      kind: 'final' as const,
      title: 'Final',
      date: '2026-12-24',
      start: '10:00',
    };
    const exams = (changes: Partial<Settings['examReminders']>, list = [final]) =>
      reminders(routine({ exams: list }), '2026-12-20T09:00', {
        examReminders: { ...DEFAULT_SETTINGS.examReminders, ...changes },
      });

    it('reminds once a day: the evening before, and the morning of the exam', () => {
      expect(exams({})).toEqual(['exams 2026-12-23 20:00', 'exams 2026-12-24 08:00']);
    });

    it('reminds twice a day, the last time an hour before the exam', () => {
      expect(exams({ timesPerDay: 2 })).toEqual([
        'exams 2026-12-23 08:00',
        'exams 2026-12-23 20:00',
        'exams 2026-12-24 08:00',
        'examSoon 2026-12-24 09:00',
      ]);
    });

    it('can start days earlier, only on the day itself, or not at all', () => {
      expect(exams({ daysBefore: 3 })).toHaveLength(4);
      expect(exams({ daysBefore: 0 })).toEqual(['exams 2026-12-24 08:00']);
      expect(exams({ timesPerDay: 0 })).toEqual([]);
    });

    it('comes earlier when the exam is early, and never more often than asked', () => {
      expect(exams({ timesPerDay: 2, daysBefore: 0 }, [{ ...final, start: '08:30' }])).toEqual([
        'exams 2026-12-24 07:30',
      ]);
      const next = { ...final, id: 'y', date: '2026-12-25' };
      expect(
        exams({ timesPerDay: 2 }, [next, final]).filter((r) => r.includes('12-24')),
      ).toHaveLength(2);
      expect(exams({}, [next, final]).filter((r) => r.includes('12-24'))).toHaveLength(1);
    });

    it('reminds of tomorrow in the evening when the time of today is unknown', () => {
      const { start: _none, ...open } = final;
      const next = { ...final, id: 'y', date: '2026-12-25' };
      const all = { ...DEFAULT_SETTINGS, examReminders: { ...DEFAULT_SETTINGS.examReminders } };
      all.examReminders.timesPerDay = 2;
      const data = routine({ exams: [open, next] });
      const list = buildSchedule(data, all, at('2026-12-24T09:00'), 1).reminders;
      expect(list).toMatchObject([
        { kind: 'exams', time: '20:00', exams: [{ exam: { id: 'y' }, daysLeft: 1 }] },
      ]);
    });
  });

  it('is silent during a vacation and starts again when classes resume', () => {
    const data = {
      ...sunday,
      sessions: [...sunday.sessions, session('thu', { weekday: 4 })],
      exams: [
        { id: 'x', profileId: 'p1', kind: 'quiz' as const, title: 'Early', date: '2026-12-22' },
        { id: 'y', profileId: 'p1', kind: 'quiz' as const, title: 'Late', date: '2026-12-25' },
      ],
    };
    expect(reminders(data, '2026-12-20T08:00', {}, '2026-12-24')).toEqual([
      'class 2026-12-24 08:50',
      'exams 2026-12-24 20:00',
      'exams 2026-12-25 08:00',
    ]);
  });

  it('returns the days for the widget', () => {
    const schedule = buildSchedule(sunday, DEFAULT_SETTINGS, at('2026-12-20T08:00'), 7);
    expect(schedule.zone).toBe('Asia/Dhaka');
    expect(schedule.days).toHaveLength(7);
    expect(schedule.days[0]?.classes).toHaveLength(3);
  });
});
