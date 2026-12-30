import type { DraftEntry, DraftExam, InstitutionType, PeriodTime } from '@class-e-ja/core';
import { db } from '../data/db';
import { newId } from '../data/store';
import { isNative } from '../native/plugin';
import { turnstileToken } from './turnstile';

/** The scan server. Without one, the app works normally and hides scanning. */
const API_URL: string | undefined =
  import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:8787' : undefined);

export const canScan = API_URL !== undefined;

export interface ScanResult {
  sessions: DraftEntry[];
  /** Missing in answers saved by an older version. */
  exams?: DraftExam[];
  periodLegend?: PeriodTime[];
  confidence: number;
  warnings: string[];
  cacheHit: boolean;
}

/** `code` is a server error code, or "network" when nothing came back. */
export class ScanError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.name = 'ScanError';
    this.code = code;
  }
}

/** Errors that go away on their own, so the queue tries again. */
export const isTemporary = (code: string) =>
  ['network', 'ai_busy', 'rate_limited', 'server_error'].includes(code);

/** A random id used only for the daily limit. Deleting all data also deletes it. */
async function deviceId(): Promise<string> {
  const stored = await db.meta.get('deviceId');
  if (typeof stored?.value === 'string') return stored.value;
  const value = newId();
  await db.meta.put({ key: 'deviceId', value });
  return value;
}

export interface ScanRequest {
  images: Blob[];
  /** A routine the student typed or pasted. */
  text?: string;
  institutionType: InstitutionType;
  hints: string;
}

export async function requestScan({
  images,
  text,
  institutionType,
  hints,
}: ScanRequest): Promise<ScanResult> {
  const form = new FormData();
  images.forEach((image, i) => form.append('images[]', image, `${i + 1}.jpg`));
  form.append('institutionType', institutionType);
  form.append('exams', '1');
  if (text) form.append('text', text);
  if (hints) form.append('hints', hints);

  const headers: Record<string, string> = {
    'x-client': isNative ? 'android' : 'web',
    'x-device-id': await deviceId(),
  };
  const token = isNative ? undefined : await turnstileToken();
  if (token) headers['x-turnstile-token'] = token;

  let response: Response;
  try {
    response = await fetch(`${API_URL}/v1/scan`, {
      method: 'POST',
      headers,
      body: form,
      // Long enough for two AI readings with retries.
      signal: AbortSignal.timeout(180_000),
    });
  } catch {
    throw new ScanError('network');
  }
  const body = (await response.json().catch(() => ({}))) as Partial<ScanResult> & {
    error?: string;
  };
  if (!response.ok) throw new ScanError(body.error ?? 'server_error');
  if (!Array.isArray(body.sessions)) throw new ScanError('server_error');
  return body as ScanResult;
}
