import { ApiError, type Env } from './env';
import type { ScanResult } from './scan';

/** Free-tier KV allows few writes a day, so it only holds results that were asked for twice. */
const HOT_SECONDS = 60 * 60 * 24;
const CACHE_DAYS = 90;

/** Quotas start over at midnight in Dhaka. */
export function today(now = new Date()): string {
  return new Date(now.getTime() + 6 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function daysAgo(days: number): string {
  return today(new Date(Date.now() - days * 24 * 60 * 60 * 1000));
}

const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');

/** SHA-256 over several parts. Each part is hashed first, so moving bytes between them matters. */
export async function hashParts(parts: (string | ArrayBuffer)[]): Promise<string> {
  const encoder = new TextEncoder();
  const digests = await Promise.all(
    parts.map(async (part) =>
      hex(
        await crypto.subtle.digest(
          'SHA-256',
          typeof part === 'string' ? encoder.encode(part) : part,
        ),
      ),
    ),
  );
  return hex(await crypto.subtle.digest('SHA-256', encoder.encode(digests.join('.'))));
}

export async function readCache(env: Env, key: string): Promise<ScanResult | undefined> {
  const hot = await env.HOT.get<ScanResult>(key, 'json');
  if (hot) return hot;
  const row = await env.DB.prepare('SELECT result FROM scan_cache WHERE hash = ?')
    .bind(key)
    .first<{ result: string }>();
  if (!row) return undefined;
  // A failed KV write (over the daily limit) only means the next read goes to D1 again.
  await env.HOT.put(key, row.result, { expirationTtl: HOT_SECONDS }).catch(() => undefined);
  return JSON.parse(row.result) as ScanResult;
}

export async function writeCache(env: Env, key: string, result: ScanResult): Promise<void> {
  await env.DB.batch([
    env.DB.prepare('INSERT OR REPLACE INTO scan_cache (hash, day, result) VALUES (?, ?, ?)').bind(
      key,
      today(),
      JSON.stringify(result),
    ),
    env.DB.prepare('DELETE FROM scan_cache WHERE day < ?').bind(daysAgo(CACHE_DAYS)),
  ]);
}

/** Adds one to aggregate counters. They contain no device, IP or routine data. */
export async function count(env: Env, ...names: string[]): Promise<void> {
  await env.DB.batch(
    names.map((name) =>
      env.DB.prepare(
        `INSERT INTO stats (day, name, count) VALUES (?, ?, 1)
         ON CONFLICT (day, name) DO UPDATE SET count = count + 1`,
      ).bind(today(), name),
    ),
  );
}

export interface Reservation {
  /** Gives the scan back when it failed for a reason that is not the user's fault. */
  refund: () => Promise<void>;
}

/**
 * Counts one scan against the device, IP and global limits. Only keyed hashes are stored, they are
 * different every day, and yesterday's are deleted.
 */
export async function reserve(env: Env, device: string, ip: string): Promise<Reservation> {
  const day = today();
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`quota:${env.GEMINI_API_KEY}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sign = async (text: string) =>
    hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${day}:${text}`)));
  const [deviceKey, ipKey] = await Promise.all([sign(`device:${device}`), sign(`ip:${ip}`)]);

  const add = (id: string) =>
    env.DB.prepare(
      `INSERT INTO quota (day, id, count) VALUES (?, ?, 1)
       ON CONFLICT (day, id) DO UPDATE SET count = count + 1 RETURNING count`,
    ).bind(day, id);
  const undo = (ids: string[]) =>
    env.DB.batch(
      ids.map((id) =>
        env.DB.prepare('UPDATE quota SET count = count - 1 WHERE day = ? AND id = ?').bind(day, id),
      ),
    );

  const taken = [deviceKey, ipKey, 'global'];
  const rows = await env.DB.batch<{ count: number }>([
    ...taken.map(add),
    env.DB.prepare('DELETE FROM quota WHERE day < ?').bind(day),
  ]);
  const used = rows.slice(0, 3).map((row) => row.results[0]?.count ?? 0) as [
    number,
    number,
    number,
  ];
  const limits = [
    [Number(env.DAILY_PER_DEVICE), 'quota_device'],
    [Number(env.DAILY_PER_IP), 'quota_ip'],
    [Number(env.DAILY_GLOBAL), 'quota_global'],
  ] as const;
  const exceeded = limits.find(([limit], i) => (used[i] as number) > limit);
  if (exceeded) {
    // A refused request must not use up what others share.
    await undo(taken);
    throw new ApiError(exceeded[1]);
  }
  return {
    refund: async () => {
      await undo(taken);
    },
  };
}
