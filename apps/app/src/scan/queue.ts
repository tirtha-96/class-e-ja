import type { InstitutionType } from '@class-e-ja/core';
import { create } from 'zustand';
import { db } from '../data/db';
import { newId } from '../data/store';
import { canScan, isTemporary, requestScan, ScanError, type ScanResult } from './api';

export interface ScanJob {
  id: string;
  createdAt: string;
  images: Blob[];
  institutionType: InstitutionType;
  hints: string;
  status: 'waiting' | 'sending' | 'ready' | 'failed';
  /** Last error code, translated under `scanError.` */
  error?: string;
  attempts: number;
  /** Earliest time of the next try, in epoch milliseconds. */
  retryAt: number;
  result?: ScanResult;
}

export const useScans = create<{ jobs: ScanJob[] }>(() => ({ jobs: [] }));

const MAX_WAIT = 10 * 60_000;

/** 5 s, 10 s, 20 s … up to 10 minutes. */
export const retryDelay = (attempts: number) => Math.min(5000 * 2 ** (attempts - 1), MAX_WAIT);

async function update(job: ScanJob): Promise<void> {
  await db.scans.put(job);
  useScans.setState(({ jobs }) => ({
    jobs: jobs.some(({ id }) => id === job.id)
      ? jobs.map((old) => (old.id === job.id ? job : old))
      : [...jobs, job],
  }));
}

export async function removeScan(id: string): Promise<void> {
  await db.scans.delete(id);
  useScans.setState(({ jobs }) => ({ jobs: jobs.filter((job) => job.id !== id) }));
}

export async function addScan(
  scan: Pick<ScanJob, 'images' | 'institutionType' | 'hints'>,
): Promise<string> {
  const id = newId();
  await update({
    ...scan,
    id,
    createdAt: new Date().toISOString(),
    status: 'waiting',
    attempts: 0,
    retryAt: 0,
  });
  void runQueue();
  return id;
}

export async function retryScan(id: string): Promise<void> {
  const job = useScans.getState().jobs.find((row) => row.id === id);
  if (!job || job.status === 'sending') return;
  await update({ ...job, status: 'waiting', attempts: 0, retryAt: 0 });
  void runQueue();
}

async function send(job: ScanJob): Promise<void> {
  const { error: _previous, ...clean } = job;
  await update({ ...clean, status: 'sending' });
  let next: ScanJob;
  try {
    const result = await requestScan(job.images, job.institutionType, job.hints);
    next = { ...clean, status: 'ready', result };
  } catch (problem) {
    const error = problem instanceof ScanError ? problem.code : 'server_error';
    const attempts = job.attempts + 1;
    next = isTemporary(error)
      ? { ...clean, status: 'waiting', error, attempts, retryAt: Date.now() + retryDelay(attempts) }
      : { ...clean, status: 'failed', error, attempts };
  }
  // The user may have deleted the scan while it was on its way.
  if (useScans.getState().jobs.some(({ id }) => id === job.id)) await update(next);
}

let running = false;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Sends what is due, one at a time, and comes back when the next retry is due. */
export async function runQueue(): Promise<void> {
  clearTimeout(timer);
  if (running || !navigator.onLine) return;
  running = true;
  try {
    for (;;) {
      const due = useScans
        .getState()
        .jobs.find((job) => job.status === 'waiting' && job.retryAt <= Date.now());
      if (!due) break;
      await send(due);
    }
  } finally {
    running = false;
  }
  const waiting = useScans.getState().jobs.filter((job) => job.status === 'waiting');
  if (waiting.length > 0) {
    const soonest = Math.min(...waiting.map((job) => job.retryAt));
    timer = setTimeout(() => void runQueue(), Math.max(0, soonest - Date.now()));
  }
}

/** Loads the queue and keeps it moving whenever the connection returns. */
export async function startQueue(): Promise<void> {
  if (!canScan) return;
  const stored = await db.scans.toArray();
  // "sending" means the app was closed halfway, so that scan starts again.
  const jobs = stored.map((job): ScanJob =>
    job.status === 'sending' ? { ...job, status: 'waiting' } : job,
  );
  useScans.setState({ jobs });
  window.addEventListener('online', () => {
    // Failed tries while offline say nothing about the server, so there is no need to wait.
    useScans.setState((state) => ({
      jobs: state.jobs.map((job) => (job.error === 'network' ? { ...job, retryAt: 0 } : job)),
    }));
    void runQueue();
  });
  await runQueue();
}

export async function hasConsent(): Promise<boolean> {
  return (await db.meta.get('scanConsent')) !== undefined;
}

export async function giveConsent(): Promise<void> {
  await db.meta.put({ key: 'scanConsent', value: new Date().toISOString() });
}
