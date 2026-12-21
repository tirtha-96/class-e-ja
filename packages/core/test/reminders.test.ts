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

  it('reminds on the evening before an exam', () => {
    const data = routine({
      exams: [
        { id: 'x', profileId: 'p1', title: 'Final', date: '2026-12-24' },
        { id: 'today', profileId: 'p1', title: 'Quiz', date: '2026-12-20' },
      ],
    });
    expect(reminders(data, '2026-12-20T08:00')).toEqual(['exam 2026-12-23 20:00']);
    expect(reminders(data, '2026-12-20T08:00', { examEveReminder: false })).toEqual([]);
  });

  it('is silent during a vacation and starts again when classes resume', () => {
    const data = {
      ...sunday,
      sessions: [...sunday.sessions, session('thu', { weekday: 4 })],
      exams: [
        { id: 'x', profileId: 'p1', title: 'Early', date: '2026-12-22' },
        { id: 'y', profileId: 'p1', title: 'Late', date: '2026-12-25' },
      ],
    };
    expect(reminders(data, '2026-12-20T08:00', {}, '2026-12-24')).toEqual([
      'class 2026-12-24 08:50',
      'exam 2026-12-24 20:00',
    ]);
  });

  it('returns the days for the widget', () => {
    const schedule = buildSchedule(sunday, DEFAULT_SETTINGS, at('2026-12-20T08:00'), 7);
    expect(schedule.zone).toBe('Asia/Dhaka');
    expect(schedule.days).toHaveLength(7);
    expect(schedule.days[0]?.classes).toHaveLength(3);
  });
});
