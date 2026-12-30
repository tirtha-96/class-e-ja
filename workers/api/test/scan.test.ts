import { applyD1Migrations, reset } from 'cloudflare:test';
import { createExecutionContext, env as testEnv, waitOnExecutionContext } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../src/env';
import app from '../src/index';

const bindings = testEnv as unknown as Env & {
  MIGRATIONS: Parameters<typeof applyD1Migrations>[1];
};
const env: Env = {
  ...bindings,
  DB: bindings.DB,
  HOT: bindings.HOT,
  BURST: { limit: () => Promise.resolve({ success: true }) },
  GEMINI_API_KEY: 'server-key',
  TURNSTILE: 'off',
  DAILY_PER_DEVICE: '2',
  DAILY_PER_IP: '3',
  DAILY_GLOBAL: '4',
};

const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0];
const DEVICE = 'device-0123456789abcdef';

const good = {
  id: 'e1',
  weekday: 0,
  start: '09:00',
  end: '10:00',
  title: 'Physics',
  code: null,
  room: '402',
};
const answer = (entries: object[] = [good], changes: object = {}) => ({
  status: 'completed',
  steps: [
    { type: 'thought' },
    {
      type: 'model_output',
      content: [
        {
          type: 'text',
          text: JSON.stringify({ entries, periodLegend: [], confidence: 0.95, ...changes }),
        },
      ],
    },
  ],
});

interface Call {
  url: string;
  headers: Headers;
  body: {
    model?: string;
    store?: boolean;
    input?: { type: string; text?: string; data?: string }[];
  };
}
let calls: Call[];

/** Replies to outgoing requests in order; the last reply repeats. A number is an HTTP error. */
function mockFetch(...replies: (number | object)[]) {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    calls.push({
      url: String(input),
      headers: new Headers(init?.headers),
      body: JSON.parse(String(init?.body)) as Call['body'],
    });
    const reply = replies[Math.min(calls.length, replies.length) - 1];
    return Promise.resolve(
      typeof reply === 'number' ? new Response('{}', { status: reply }) : Response.json(reply),
    );
  });
}

interface Options {
  bytes?: number[];
  images?: number;
  headers?: Record<string, string>;
  fields?: Record<string, string>;
  env?: Partial<Env>;
}

async function post(options: Options = {}) {
  const form = new FormData();
  for (let i = 0; i < (options.images ?? 1); i++) {
    const bytes = new Uint8Array(options.bytes ?? JPEG);
    form.append('images[]', new File([bytes], `${i}.jpg`, { type: 'image/jpeg' }));
  }
  const fields = { institutionType: 'university', ...options.fields };
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  const context = createExecutionContext();
  const response = await app.request(
    '/v1/scan',
    {
      method: 'POST',
      body: form,
      headers: { 'x-device-id': DEVICE, 'cf-connecting-ip': '203.0.113.7', ...options.headers },
    },
    { ...env, ...options.env },
    context,
  );
  await waitOnExecutionContext(context);
  return { status: response.status, body: await response.json<Record<string, unknown>>() };
}

async function stats(): Promise<Record<string, number>> {
  const { results } = await env.DB.prepare('SELECT name, count FROM stats').all<{
    name: string;
    count: number;
  }>();
  return Object.fromEntries(results.map((row) => [row.name, row.count]));
}

const realTimeout = globalThis.setTimeout;

beforeEach(async () => {
  calls = [];
  // Retries wait in production, not in tests.
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms = 0) =>
    realTimeout(run, ms < 10_000 ? 0 : ms)) as typeof setTimeout);
  await reset();
  await applyD1Migrations(env.DB, bindings.MIGRATIONS);
});

afterEach(() => vi.restoreAllMocks());

describe('a successful scan', () => {
  it('returns classes and courses after one AI call', async () => {
    mockFetch(answer());
    const { status, body } = await post();
    expect(status).toBe(200);
    expect(body).toEqual({
      sessions: [
        { id: 'e1', weekday: 0, start: '09:00', end: '10:00', title: 'Physics', room: '402' },
      ],
      exams: [],
      courses: [{ title: 'Physics' }],
      confidence: 0.95,
      warnings: [],
      cacheHit: false,
    });
    expect(calls).toHaveLength(1);
  });

  it('tells Google not to store the request, and sends the key only in a header', async () => {
    mockFetch(answer());
    await post();
    expect(calls[0]?.body.store).toBe(false);
    expect(calls[0]?.headers.get('x-goog-api-key')).toBe('server-key');
    expect(calls[0]?.url).not.toContain('server-key');
    expect(calls[0]?.body.input?.[1]?.data).toBe(btoa(String.fromCharCode(...JPEG)));
  });

  it('answers the same images from the cache, without AI or quota', async () => {
    mockFetch(answer());
    await post();
    for (let i = 0; i < 4; i++) {
      expect((await post()).body).toMatchObject({ cacheHit: true, confidence: 0.95 });
    }
    expect(calls).toHaveLength(1);
    expect(await stats()).toEqual({ scan: 5, cache_hit: 4, 'model:gemini-3.8-flash': 1 });
  });

  it('does not mix up results for another institution type or hint', async () => {
    mockFetch(answer());
    await post({ env: { DAILY_PER_DEVICE: '9', DAILY_PER_IP: '9', DAILY_GLOBAL: '9' } });
    await post({ fields: { institutionType: 'school' } });
    expect(calls).toHaveLength(2);
  });

  it('repairs digits, dittos, periods and repeated ids', async () => {
    mockFetch(
      answer(
        [
          { id: 'e1', weekday: 0, start: '০৯:০০', end: '10 AM', title: 'গণিত' },
          { id: 'e1', weekday: 1, start: null, end: null, period: 2, title: '〃' },
        ],
        { periodLegend: [{ period: 2, start: '10:00', end: '10:45' }] },
      ),
    );
    const { body } = await post();
    expect(body.sessions).toMatchObject([
      { id: 'e1', start: '09:00', end: '10:00' },
      { id: 'e1-2', start: '10:00', end: '10:45', title: 'গণিত', repeated: ['title'] },
    ]);
    expect(body.periodLegend).toHaveLength(1);
  });
});

describe('text and exams', () => {
  const typed = (text: string, fields = {}) =>
    post({ images: 0, fields: { text, exams: '1', ...fields } });
  const quiz = { id: 'x1', kind: 'quiz', title: 'Physics', date: '2027-01-05', start: '10 AM' };

  it('reads a typed routine once, without pictures', async () => {
    mockFetch(answer([{ ...good, end: null }]));
    const { status, body } = await typed('robi bar 9tay physics');
    expect(status).toBe(200);
    expect(body.sessions).toMatchObject([{ title: 'Physics' }]);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.body.input).toHaveLength(1);
    expect(calls[0]?.body.input?.[0]?.text).toContain('robi bar 9tay physics');
    expect(calls[0]?.body.input?.[0]?.text).toMatch(/Today is \w+day, \d{4}-\d\d-\d\d/);
  });

  it('answers the same text again from the cache, and never stores the text', async () => {
    mockFetch(answer());
    await typed('my secret note');
    expect((await typed('my secret note')).body.cacheHit).toBe(true);
    expect((await typed('another note')).body.cacheHit).toBe(false);
    const { results } = await env.DB.prepare('SELECT * FROM scan_cache').all();
    expect(JSON.stringify(results)).not.toContain('secret note');
  });

  it('returns exams, and drops values that make no sense', async () => {
    mockFetch(answer([], { exams: [quiz, { ...quiz, kind: 'party', date: 'soon', start: 'x' }] }));
    const { body } = await typed('quiz');
    expect(body.exams).toEqual([
      { id: 'x1', kind: 'quiz', title: 'Physics', date: '2027-01-05', start: '10:00' },
      { id: 'x1-2', title: 'Physics' },
    ]);
  });

  it('compares both readings of exams in a picture', async () => {
    mockFetch(
      answer([], { exams: [quiz], confidence: 0.5 }),
      answer([], { exams: [{ ...quiz, date: '2027-01-06', room: '5' }] }),
    );
    const { body } = await post({ fields: { exams: '1' } });
    expect(body.exams).toMatchObject([{ date: '2027-01-05', room: '5' }]);
    expect((body.exams as { disputed: string[] }[])[0]?.disputed).toContain('date');
  });

  it('does not send only exams to an app that cannot show them', async () => {
    mockFetch(answer([], { exams: [quiz] }));
    expect((await post()).body).toEqual({ error: 'no_routine' });
  });

  it('refuses empty and very long text', async () => {
    mockFetch(answer());
    expect((await typed('  ')).body).toEqual({ error: 'bad_request' });
    expect((await typed('x'.repeat(8001))).body).toEqual({ error: 'too_large' });
    expect(calls).toHaveLength(0);
  });
});

describe('second reading', () => {
  it('marks disagreements and fills gaps when something looks wrong', async () => {
    mockFetch(
      answer([
        { ...good, start: null },
        { ...good, id: 'e2', weekday: 1 },
      ]),
      answer([good, { ...good, id: 'e2', weekday: 1, room: '403' }]),
    );
    const { body } = await post();
    expect(calls).toHaveLength(2);
    expect(body.warnings).toEqual(['checked_twice']);
    expect(body.sessions).toMatchObject([
      { id: 'e1', start: '09:00', disputed: ['start'] },
      { id: 'e2', room: '402', disputed: ['room'] },
    ]);
  });

  it('runs when the model is unsure, and is optional', async () => {
    mockFetch(answer([good], { confidence: 0.4 }), 503);
    const { status, body } = await post();
    expect(status).toBe(200);
    expect(body.warnings).toEqual(['low_confidence']);
  });
});

describe('an exam that is returned as a class too', () => {
  it('stays an exam only, but a class at the same time is kept', async () => {
    const exam = { id: 'x1', kind: 'classTest', title: 'physics', date: '2026-12-20' };
    const again = { ...good, id: 'e2', end: null };
    mockFetch(answer([good, again], { exams: [{ ...exam, start: '09:00' }] }));
    const { body } = await post({ fields: { exams: '1' } });
    expect(body.sessions).toMatchObject([{ id: 'e1' }]);
    expect(body.exams).toMatchObject([{ id: 'x1' }]);
  });
});

describe('exam dates without a year', () => {
  const near = (days: number) =>
    new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  const lastYear = (date: string) => `${Number(date.slice(0, 4)) - 1}${date.slice(4)}`;

  it.each([
    [false, 0],
    [true, -1],
  ])('come closest to today, unless the year was given: %s', async (yearGiven, shift) => {
    const soon = near(20).replace('-02-29', '-02-28');
    const exam = { id: 'x1', kind: 'final', title: 'Physics', date: lastYear(soon), yearGiven };
    mockFetch(answer([], { exams: [exam] }));
    const { body } = await post({ fields: { exams: '1' } });
    expect(body.exams).toMatchObject([{ date: shift ? lastYear(soon) : soon }]);
  });
});

describe('rooms', () => {
  it.each([
    ['Room 402', '402'],
    ['রুম নং ৪০২', '৪০২'],
    ['Room: A-12', 'A-12'],
    ['Lab 3', 'Lab 3'],
    ['Roomi Hall', 'Roomi Hall'],
  ])('leaves out the word the app adds itself: %s', async (room, expected) => {
    mockFetch(answer([{ ...good, room }]));
    expect((await post()).body.sessions).toMatchObject([{ room: expected }]);
  });
});

describe('when Gemini has trouble', () => {
  const models = () => calls.map((call) => call.body.model);

  it('uses the fallback model, then tries both again', async () => {
    mockFetch(503, 503, answer());
    expect((await post()).status).toBe(200);
    expect(models()).toEqual(['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.8-flash']);
  });

  it('goes straight to the fallback model on 429', async () => {
    mockFetch(429, answer());
    await post();
    expect(models()).toEqual(['gemini-3.8-flash', 'gemini-3.5-flash-lite']);
  });

  it('does not ask a model without quota again', async () => {
    mockFetch(429, 503, answer());
    await post();
    expect(models()).toEqual([
      'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.5-flash-lite',
    ]);
  });

  it('asks the fallback model while the first one is still thinking, and stops the loser', async () => {
    let first: AbortSignal | null | undefined;
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const body = JSON.parse(String(init?.body)) as Call['body'];
      calls.push({ url: String(input), headers: new Headers(init?.headers), body });
      if (calls.length > 1) return Promise.resolve(Response.json(answer()));
      first = init?.signal;
      return new Promise((_resolve, reject) =>
        first?.addEventListener('abort', () => reject(new Error('stopped'))),
      );
    });
    // Only the wait for the slow model: skip it.
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void) =>
      realTimeout(run, 0)) as typeof setTimeout);
    expect((await post()).status).toBe(200);
    expect(models()).toEqual(['gemini-3.8-flash', 'gemini-3.5-flash-lite']);
    expect(first?.aborted).toBe(true);
  });

  it('retries an answer that was cut off', async () => {
    mockFetch({ ...answer(), status: 'incomplete' }, answer());
    expect((await post()).status).toBe(200);
  });

  it('gives the scan back when every model fails', async () => {
    mockFetch(500);
    for (let i = 0; i < 5; i++) {
      expect(await post()).toEqual({ status: 503, body: { error: 'ai_busy' } });
    }
    expect(await stats()).toEqual({ 'error:ai_busy': 5 });
  });

  it('says so when there is no routine in the picture', async () => {
    mockFetch(answer([]));
    expect(await post()).toEqual({ status: 422, body: { error: 'no_routine' } });
  });
});

describe('limits', () => {
  /** Different bytes, so the cache does not answer. */
  const image = (n: number) => [...JPEG, n];

  it('stops a device after its daily quota', async () => {
    mockFetch(answer());
    await post({ bytes: image(1) });
    await post({ bytes: image(2) });
    expect(await post({ bytes: image(3) })).toEqual({
      status: 429,
      body: { error: 'quota_device' },
    });
    expect(calls).toHaveLength(2);
  });

  it('stops an address, and then everyone', async () => {
    mockFetch(answer());
    const from = (n: number, ip: string) =>
      post({
        bytes: image(n),
        headers: { 'x-device-id': `${DEVICE}${n}`, 'cf-connecting-ip': ip },
      });
    for (const n of [1, 2, 3]) expect((await from(n, 'a')).status).toBe(200);
    expect((await from(4, 'a')).body).toEqual({ error: 'quota_ip' });
    expect((await from(5, 'b')).status).toBe(200);
    expect((await from(6, 'c')).body).toEqual({ error: 'quota_global' });
  });

  it('stores no device id or address', async () => {
    mockFetch(answer());
    await post();
    const { results } = await env.DB.prepare('SELECT id FROM quota').all<{ id: string }>();
    const ids = results.map((row) => row.id).join();
    expect(results).toHaveLength(3);
    expect(ids).not.toContain(DEVICE);
    expect(ids).not.toContain('203.0.113.7');
  });

  it('slows down bursts', async () => {
    const BURST = { limit: () => Promise.resolve({ success: false }) };
    expect((await post({ env: { BURST } })).body).toEqual({ error: 'rate_limited' });
  });
});

describe("the user's own key", () => {
  const headers = { 'x-gemini-key': 'user-secret' };

  it('is used instead of ours and skips the quota', async () => {
    mockFetch(answer());
    await post({ headers, env: { DAILY_GLOBAL: '0' } });
    expect(calls[0]?.headers.get('x-goog-api-key')).toBe('user-secret');
  });

  it('is never stored or logged', async () => {
    const logs = [vi.spyOn(console, 'error'), vi.spyOn(console, 'log')];
    mockFetch(answer());
    await post({ headers });
    const tables = ['scan_cache', 'stats', 'quota'];
    const rows = await Promise.all(
      tables.map((table) => env.DB.prepare(`SELECT * FROM ${table}`).all()),
    );
    expect(JSON.stringify(rows.map((row) => row.results))).not.toContain('user-secret');
    expect(logs.every((log) => log.mock.calls.length === 0)).toBe(true);
  });

  it('gets a clear error when Google rejects it', async () => {
    mockFetch(400);
    expect(await post({ headers })).toEqual({ status: 401, body: { error: 'invalid_key' } });
  });
});

describe('bad requests', () => {
  it.each<[string, Options, string]>([
    ['no images', { images: 0 }, 'bad_request'],
    ['too many images', { images: 5 }, 'bad_request'],
    ['a file that is not an image', { bytes: [1, 2, 3] }, 'unsupported_image'],
    ['an unknown institution', { fields: { institutionType: 'x' } }, 'bad_request'],
    ['no device id', { headers: { 'x-device-id': '' } }, 'bad_request'],
    [
      'a huge image',
      { bytes: [...JPEG, ...new Array<number>(3 * 1024 * 1024).fill(0)] },
      'too_large',
    ],
  ])('rejects %s', async (_name, options, error) => {
    mockFetch(answer());
    expect((await post(options)).body).toEqual({ error });
    expect(calls).toHaveLength(0);
  });
});

describe('Turnstile', () => {
  const on = { TURNSTILE: 'on', TURNSTILE_SECRET: 'turnstile-secret' };
  const headers = { 'x-turnstile-token': 'token' };

  it('checks browsers before anything else', async () => {
    mockFetch({ success: true }, answer());
    expect((await post({ env: on, headers })).status).toBe(200);
    expect(calls[0]?.url).toContain('turnstile');
  });

  it('refuses a missing or failed check', async () => {
    mockFetch({ success: false });
    expect((await post({ env: on })).body).toEqual({ error: 'check_failed' });
    expect((await post({ env: on, headers })).body).toEqual({ error: 'check_failed' });
  });

  it('never turns itself off when the secret is missing', async () => {
    mockFetch(answer());
    expect((await post({ env: { TURNSTILE: 'on' }, headers })).body).toEqual({
      error: 'server_error',
    });
  });

  it('does not apply to the Android app', async () => {
    mockFetch(answer());
    expect((await post({ env: on, headers: { 'x-client': 'android' } })).status).toBe(200);
  });
});

describe('CORS', () => {
  const preflight = async (origin: string) => {
    const response = await app.request(
      '/v1/scan',
      { method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'POST' } },
      env,
    );
    return response.headers.get('access-control-allow-origin');
  };

  it('allows only the app', async () => {
    expect(await preflight('https://localhost')).toBe('https://localhost');
    expect(await preflight('https://evil.example')).toBeNull();
  });
});
