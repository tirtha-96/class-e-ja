import { describe, expect, it } from 'vitest';
import {
  addDays,
  courseColor,
  daysBetween,
  fromBanglaDigits,
  fromMinutes,
  instantOf,
  isIsoDate,
  isTime,
  parseTime,
  startOfWeek,
  toBanglaDigits,
  toMinutes,
  weekdayOf,
  weekOrder,
  zoneOf,
} from '../src/index';

describe('calendar dates', () => {
  it('adds days across months, years and leap days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('counts days between dates', () => {
    expect(daysBetween('2026-12-20', '2027-01-01')).toBe(12);
    expect(daysBetween('2026-12-20', '2026-12-19')).toBe(-1);
  });

  it('knows weekdays and week starts', () => {
    expect(weekdayOf('2026-12-20')).toBe(0);
    expect(startOfWeek('2026-12-20', 6)).toBe('2026-12-19');
    expect(startOfWeek('2026-12-19', 6)).toBe('2026-12-19');
    expect(weekOrder(6)).toEqual([6, 0, 1, 2, 3, 4, 5]);
  });

  it.each([
    ['2026-12-20', true],
    ['2026-02-30', false],
    ['2026-13-01', false],
    ['20-12-2026', false],
  ])('checks date %s', (value, ok) => {
    expect(isIsoDate(value)).toBe(ok);
  });
});

describe('times', () => {
  it.each([
    ['09:00', true],
    ['23:59', true],
    ['24:00', false],
    ['9:00', false],
    ['10:60', false],
  ])('checks time %s', (value, ok) => {
    expect(isTime(value)).toBe(ok);
  });

  it('converts minutes both ways', () => {
    expect(toMinutes('14:05')).toBe(845);
    expect(fromMinutes(845)).toBe('14:05');
  });

  it('uses the profile zone, or the device zone when asked', () => {
    expect(zoneOf({ timezone: 'Asia/Dhaka' }, 'Europe/London')).toBe('Asia/Dhaka');
    expect(zoneOf({ timezone: 'device' }, 'Europe/London')).toBe('Europe/London');
    expect(instantOf('2026-12-20', '09:00', 'Asia/Dhaka').toISOString()).toBe(
      '2026-12-20T03:00:00.000Z',
    );
  });

  it.each([
    ['9:30', '09:30'],
    ['০৯.৩০', '09:30'],
    ['2 PM', '14:00'],
    ['2:15 p.m.', '14:15'],
    ['12 am', '00:00'],
    ['12:30pm', '12:30'],
    [' 14:00 ', '14:00'],
    ['25:00', undefined],
    ['9:75', undefined],
    ['13 pm', undefined],
    ['0 am', undefined],
    ['noon', undefined],
    ['', undefined],
  ])('reads %j as %s', (text, time) => {
    expect(parseTime(text)).toBe(time);
  });
});

describe('digits and colors', () => {
  it('converts Bangla digits both ways', () => {
    expect(toBanglaDigits('Room 402, 09:30')).toBe('Room ৪০২, ০৯:৩০');
    expect(fromBanglaDigits('০১২৩৪৫৬৭৮৯')).toBe('0123456789');
  });

  it('cycles through course colors', () => {
    expect(courseColor(10)).toBe(courseColor(0));
    expect(courseColor(1)).not.toBe(courseColor(0));
  });
});
