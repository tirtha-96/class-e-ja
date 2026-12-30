import 'fake-indexeddb/auto';
import type { DraftEntry } from '@class-e-ja/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../src/data/db';
import { fitSize } from '../src/scan/images';
import { addScan, removeScan, retryDelay, retryScan, runQueue, useScans } from '../src/scan/queue';
import { toForm, toProfile } from '../src/data/profiles';
import {
  applyFilter,
  assignTurns,
  editEntry,
  initialFilter,
  splitValues,
} from '../src/scan/review';

const entry: DraftEntry = { id: 'e1', weekday: 0, start: '09:00', end: '10:00', title: 'Math' };

describe('review', () => {
  const entries: DraftEntry[] = [
    { ...entry, section: 'A' },
    { ...entry, id: 'e2', section: 'B' },
    { ...entry, id: 'e3', section: 'b ' },
    { ...entry, id: 'e4' },
  ];

  it('offers a choice only when there is more than one section', () => {
    expect(splitValues(entries, 'section')).toHaveLength(2);
    expect(splitValues(entries.slice(1), 'section')).toEqual([]);
    expect(splitValues(entries, 'group')).toEqual([]);
  });

  it('starts with the section of the student and keeps shared classes', () => {
    const filter = initialFilter(entries, { section: ' b', group: '1' });
    expect(Object.keys(filter)).toEqual(['section']);
    expect(applyFilter(entries, filter).map((e) => e.id)).toEqual(['e2', 'e3', 'e4']);
    expect(applyFilter(entries, { section: '' })).toHaveLength(4);
    expect(initialFilter(entries, { section: 'Z' })).toEqual({});
  });

  it('clears the doubt about a field once it is edited', () => {
    const [edited] = editEntry([{ ...entry, disputed: ['room', 'start'] }], 'e1', { room: '402' });
    expect(edited).toMatchObject({ room: '402', disputed: ['start'] });
  });

  it('fills a period time everywhere, without changing times that are known', () => {
    const { start: _start, end: _end, ...open } = entry;
    const result = editEntry(
      [
        { ...open, period: 2 },
        { ...open, id: 'e2', period: 2 },
        { ...open, id: 'e3', period: 3 },
        { ...entry, id: 'e4', period: 2 },
      ],
      'e1',
      { start: '10:00' },
    );
    expect(result.map((e) => e.start)).toEqual(['10:00', '10:00', undefined, '09:00']);
  });
});

describe('groups that take turns', () => {
  const profile = {
    ...toProfile(toForm(), 'x'),
    weekMode: 'AB' as const,
    weekAnchorDate: '2026-12-20',
  };
  const labs: DraftEntry[] = [
    { ...entry, group: 'B1/B2' },
    { ...entry, id: 'e2', group: 'B2 / B1' },
    { ...entry, id: 'e3' },
    { ...entry, id: 'e4', group: 'B1' },
  ];

  it('offers each group and shows a shared class to both', () => {
    expect(splitValues(labs, 'group')).toEqual(['B1', 'B2']);
    expect(applyFilter(labs, { group: 'b2' }).map((e) => e.id)).toEqual(['e1', 'e2', 'e3']);
  });

  it.each([
    ['B2', true, ['B', 'A', undefined]],
    ['B2', false, ['A', 'B', undefined]],
    ['B1', true, ['A', 'B', undefined]],
  ])('for %s when the first group goes this week: %s', (group, first, weeks) => {
    const result = assignTurns(labs.slice(0, 3), group, first, profile, '2026-12-20');
    expect(result.map((e) => e.weekType)).toEqual(weeks);
  });
});

describe('fitSize', () => {
  it('shrinks big pictures and never enlarges small ones', () => {
    expect(fitSize(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(fitSize(800, 600)).toEqual({ width: 800, height: 600 });
  });
});

describe('queue', () => {
  const scan = { images: [new Blob(['x'])], institutionType: 'school' as const, hints: '' };
  const result = { sessions: [entry], confidence: 1, warnings: [], cacheHit: false };
  const job = () => useScans.getState().jobs[0];
  const settled = () => vi.waitFor(() => expect(job()?.status).not.toBe('sending'));
  let online: boolean;

  beforeEach(async () => {
    online = true;
    vi.stubGlobal('navigator', {
      get onLine() {
        return online;
      },
    });
    await db.scans.clear();
    useScans.setState({ jobs: [] });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const reply = (status: number, body: object) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(Response.json(body, { status }))),
    );

  it('keeps a scan while offline and sends it later', async () => {
    reply(200, result);
    online = false;
    await addScan(scan);
    expect(job()?.status).toBe('waiting');
    expect(fetch).not.toHaveBeenCalled();
    expect(await db.scans.count()).toBe(1);
    online = true;
    await runQueue();
    expect(job()).toMatchObject({ status: 'ready', result });
  });

  it('tries again after a temporary problem, and stops after a final one', async () => {
    reply(503, { error: 'ai_busy' });
    const id = await addScan(scan);
    await vi.waitFor(() => expect(job()?.attempts).toBe(1));
    expect(job()).toMatchObject({ status: 'waiting', error: 'ai_busy' });
    expect(job()?.retryAt).toBeGreaterThan(Date.now());

    reply(422, { error: 'no_routine' });
    await retryScan(id);
    await settled();
    await vi.waitFor(() => expect(job()).toMatchObject({ status: 'failed', error: 'no_routine' }));
  });

  it('does not bring back a scan that was deleted while it was sent', async () => {
    let finish: (response: Response) => void = () => undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>((resolve) => (finish = resolve))),
    );
    const id = await addScan(scan);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    await removeScan(id);
    finish(Response.json(result));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await db.scans.count()).toBe(0);
  });

  it('sends typed text without a picture', async () => {
    reply(200, result);
    await addScan({ ...scan, images: [], text: 'Sunday 10 Physics' });
    await vi.waitFor(() => expect(job()?.status).toBe('ready'));
    const [, request] = vi.mocked(fetch).mock.calls[0] ?? [];
    const body = request?.body as FormData;
    expect(body.get('text')).toBe('Sunday 10 Physics');
    expect(body.getAll('images[]')).toEqual([]);
    expect(body.get('exams')).toBe('1');
  });

  it('waits longer each time, up to ten minutes', () => {
    expect([1, 2, 3, 20].map(retryDelay)).toEqual([5000, 10_000, 20_000, 600_000]);
  });
});
