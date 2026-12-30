import { describe, expect, it } from 'vitest';
import i18n from '../src/i18n';
import { createFormat } from '../src/lib/format';

const bangla = createFormat(i18n.getFixedT('bn'), 'bn', true);
const latin = createFormat(i18n.getFixedT('bn'), 'bn', false);
const english = createFormat(i18n.getFixedT('en'), 'en', true);

describe('format', () => {
  it('writes times the way people say them', () => {
    expect(bangla.time('09:30')).toBe('সকাল ৯:৩০');
    expect(bangla.time('14:00')).toBe('দুপুর ২:০০');
    expect(bangla.range('16:00', '17:30')).toBe('বিকাল ৪:০০ – ৫:৩০');
    expect(latin.time('19:05')).toBe('সন্ধ্যা 7:05');
    expect(english.time('00:15')).toBe('12:15 AM');
    expect(english.time('12:15')).toBe('12:15 PM');
  });

  it.each(Array.from({ length: 24 }, (_, hour) => hour))('marks hour %i as AM or PM', (hour) => {
    expect(english.time(`${String(hour).padStart(2, '0')}:00`)).toMatch(hour < 12 ? /AM$/ : /PM$/);
  });

  it('writes dates and durations', () => {
    expect(bangla.date('2026-12-20')).toBe('২০ ডিসেম্বর');
    expect(english.date('2026-12-20')).toBe('20 December');
    expect(english.duration(90)).toBe('1 hr 30 min');
    expect(english.duration(120)).toBe('2 hr');
    expect(bangla.duration(0)).toBe('০ মিনিট');
    expect(bangla.monthYear('2026-12-20')).toBe('ডিসেম্বর ২০২৬');
    expect(english.month('2026-12-20')).toBe('Dec');
  });

  it('writes numbers in the language of the app, however they were typed', () => {
    expect(english.num('রুম ৪০২')).toBe('রুম 402');
    expect(bangla.num('402')).toBe('৪০২');
    expect(latin.num('৪০২')).toBe('402');
  });
});
