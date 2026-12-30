import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  adoptRoutine,
  createBackup,
  DataError,
  decodeShare,
  DEFAULT_SETTINGS,
  encodeShare,
  exportRoutine,
  importRoutineFile,
  MAX_QR_PAYLOAD,
  migrate,
  parseBackup,
  payloadFromLink,
  shareLink,
  type AppData,
  type SharedRoutine,
} from '../src/index';
import { algorithms, ids, physics, profile, session } from './fixtures';

const shared: SharedRoutine = {
  profile: { ...profile, section: 'B', weekMode: 'AB', weekAnchorDate: '2026-12-19' },
  courses: [algorithms, physics],
  sessions: [session('s1'), session('s2', { courseId: 'c2', room: 'Lab', weekType: 'A' })],
};

const now = new Date('2026-12-20T00:00:00Z');

async function codeOf(action: () => unknown): Promise<string> {
  try {
    await action();
  } catch (error) {
    if (error instanceof DataError) return error.code;
    throw error;
  }
  return 'no error';
}

afterEach(() => vi.unstubAllGlobals());

describe('share links', () => {
  const withoutIds = ({ profile: p, courses, sessions }: SharedRoutine) => ({
    profile: { ...p, id: '', createdAt: '', updatedAt: '' },
    courses: courses.map((c) => ({ ...c, id: '', profileId: '' })),
    sessions: sessions.map((s) => ({
      ...s,
      id: '',
      profileId: '',
      courseId: courses.findIndex((c) => c.id === s.courseId),
    })),
  });

  it('round-trips a routine, including Bangla text', async () => {
    const payload = await encodeShare(shared);
    expect(payload).toMatch(/^1[\w-]+$/);
    expect(withoutIds(await decodeShare(payload))).toEqual(withoutIds(shared));
  });

  it('works between browsers with and without CompressionStream', async () => {
    const native = await encodeShare(shared);
    vi.stubGlobal('CompressionStream', undefined);
    vi.stubGlobal('DecompressionStream', undefined);
    const fallback = await encodeShare(shared);
    expect(withoutIds(await decodeShare(native))).toEqual(withoutIds(shared));
    vi.unstubAllGlobals();
    expect(withoutIds(await decodeShare(fallback))).toEqual(withoutIds(shared));
  });

  it('keeps a typical 25-class routine small enough for a QR code', async () => {
    const courses = Array.from({ length: 8 }, (_, i) => ({
      ...algorithms,
      id: `c${i}`,
      code: `CSE ${301 + i * 2}`,
      title: `Course title number ${i}`,
    }));
    const sessions = Array.from({ length: 25 }, (_, i) =>
      session(`s${i}`, { courseId: `c${i % 8}`, weekday: (i % 5) as 0, room: `${400 + i}` }),
    );
    const payload = await encodeShare({ profile, courses, sessions });
    expect(payload.length).toBeLessThan(MAX_QR_PAYLOAD);
  });

  it('puts the payload in the fragment', () => {
    const link = shareLink('https://example.com', '1abc');
    expect(new URL(link).pathname).toBe('/i');
    expect(new URL(link).hash).toBe('#1abc');
    expect(payloadFromLink(` ${link} `)).toBe('1abc');
    expect(payloadFromLink('1abc')).toBe('1abc');
  });

  it('explains broken links', async () => {
    const payload = await encodeShare(shared);
    expect(await codeOf(() => decodeShare(payload.slice(0, -4)))).toBe('bad_checksum');
    expect(await codeOf(() => decodeShare(`2${payload.slice(1)}`))).toBe('newer_version');
    expect(await codeOf(() => decodeShare('hello world'))).toBe('invalid_data');
    expect(await codeOf(() => decodeShare('1'.repeat(40_000)))).toBe('too_large');
  });

  it.each([
    ['not a list', {}],
    ['rows that are not lists', [1, 'x', [], []]],
    ['a session without a course', [1, [], [], [[9]]]],
  ])('rejects well-formed links that hold %s', async (_name, content) => {
    const payload = await encodeShare(shared);
    vi.spyOn(JSON, 'parse').mockReturnValueOnce(content);
    expect(await codeOf(() => decodeShare(payload))).toBe('invalid_data');
  });
});

describe('routine files', () => {
  it('round-trips', () => {
    expect(importRoutineFile(exportRoutine(shared))).toEqual(shared);
  });

  it('drops unknown fields', () => {
    const extra = { ...shared, profile: { ...shared.profile, geminiKey: 'secret' } };
    expect(exportRoutine(extra)).not.toContain('secret');
  });

  it.each([
    ['not json', 'hello', 'wrong_file'],
    ['null', 'null', 'wrong_file'],
    ['another app', '{"app":"x"}', 'wrong_file'],
    ['a backup', '{"app":"class-e-ja","type":"backup"}', 'wrong_file'],
    ['no content', '{"app":"class-e-ja","type":"routine","schemaVersion":1}', 'invalid_data'],
    ['a newer app', '{"app":"class-e-ja","type":"routine","schemaVersion":9}', 'newer_version'],
  ])('rejects %s', async (_name, text, code) => {
    expect(await codeOf(() => importRoutineFile(text))).toBe(code);
  });

  it.each<[string, object]>([
    ['a class without its course', { courses: [] }],
    ['an end before the start', { sessions: [session('s', { end: '08:00' })] }],
    ['a bad time', { sessions: [session('s', { start: '9' })] }],
    ['a bad color', { courses: [{ ...algorithms, color: 'url(x)' }], sessions: [] }],
    ['an empty id', { courses: [{ ...algorithms, id: '' }], sessions: [] }],
    ['a wrong type', { courses: 'all' }],
    ['far too many classes', { sessions: Array.from({ length: 2001 }, () => session('s')) }],
  ])('rejects %s', async (_name, changes) => {
    const file = { app: 'class-e-ja', type: 'routine', schemaVersion: 1 };
    const text = JSON.stringify({ ...file, routine: { ...shared, ...changes } });
    expect(await codeOf(() => importRoutineFile(text))).toBe('invalid_data');
  });
});

describe('backup', () => {
  const data: AppData = {
    profiles: [profile],
    courses: [algorithms],
    sessions: [session('s1')],
    exams: [
      {
        id: 'x1',
        profileId: 'p1',
        kind: 'final',
        title: 'Final',
        date: '2027-01-10',
        start: '10:00',
      },
    ],
    overrides: [{ id: 'o1', profileId: 'p1', date: '2026-12-20', action: 'cancel' }],
    settings: { ...DEFAULT_SETTINGS, vacationUntil: '2027-01-01', activeProfileId: 'p1' },
  };

  it('round-trips everything', () => {
    expect(parseBackup(createBackup(data, now))).toEqual(data);
  });

  it('reads a backup from before start notifications existed', () => {
    const file = JSON.parse(createBackup(data, now)) as { data: AppData };
    const { reminderStyle: _style, startNotification: _start, ...old } = file.data.settings;
    const text = JSON.stringify({ ...file, data: { ...file.data, settings: old } });
    expect(parseBackup(text).settings).toEqual(data.settings);
  });

  it('never contains an API key', () => {
    const settings = { ...data.settings, apiKey: 'secret-key' };
    expect(createBackup({ ...data, settings }, now)).not.toContain('secret-key');
  });

  it('rejects impossible settings', async () => {
    const settings = { ...data.settings, reminderMinutesBefore: -5 };
    expect(await codeOf(() => createBackup({ ...data, settings }, now))).toBe('invalid_data');
  });
});

describe('migrate', () => {
  it('runs each step in order', () => {
    const migrations = {
      1: (d: Record<string, unknown>) => ({ ...d, steps: ['one'] }),
      2: (d: Record<string, unknown>) => ({ ...d, steps: [...(d.steps as string[]), 'two'] }),
    };
    expect(migrate({ schemaVersion: 1 }, 3, migrations)).toEqual({
      schemaVersion: 3,
      steps: ['one', 'two'],
    });
  });

  it.each([
    [{ schemaVersion: 1 }, 'invalid_data'],
    [{ schemaVersion: 0 }, 'invalid_data'],
    [{ schemaVersion: '1' }, 'invalid_data'],
    [{}, 'invalid_data'],
    [{ schemaVersion: 3 }, 'newer_version'],
  ])('rejects %j when no path exists', async (data, code) => {
    expect(await codeOf(() => migrate(data, 2, {}))).toBe(code);
  });
});

describe('adoptRoutine', () => {
  it('creates a new profile with fresh ids', () => {
    const adopted = adoptRoutine(shared, ids(), now);
    expect(adopted.profile).toMatchObject({ id: 'new1', name: 'CSE 3-1' });
    expect(adopted.courses.map((c) => c.id)).toEqual(['new2', 'new3']);
    expect(adopted.sessions.map((s) => s.courseId)).toEqual(['new2', 'new3']);
    expect(new Set([...adopted.courses, ...adopted.sessions].map((x) => x.profileId))).toEqual(
      new Set(['new1']),
    );
  });

  it('keeps the name and id of a profile it replaces', () => {
    const mine = { ...profile, id: 'mine', name: 'My routine' };
    const adopted = adoptRoutine(shared, ids(), now, mine);
    expect(adopted.profile).toMatchObject({
      id: 'mine',
      name: 'My routine',
      createdAt: mine.createdAt,
      updatedAt: now.toISOString(),
      section: 'B',
    });
  });
});
