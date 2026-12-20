import { ApiError, type Env } from './env';

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/**
 * Checks that a request comes from a real client. Browsers solve a Turnstile challenge. The
 * Android app cannot, so it is limited by quotas only until Play Integrity is added.
 */
export async function verifyClient(
  env: Env,
  client: string,
  token: string | undefined,
  ip: string,
): Promise<void> {
  if (client === 'android') return verifyPlayIntegrity();
  if (env.TURNSTILE === 'off') return;
  if (!env.TURNSTILE_SECRET) throw new ApiError('server_error');
  if (!token) throw new ApiError('check_failed');
  const response = await fetch(VERIFY_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => undefined);
  const outcome = await response?.json<{ success?: boolean }>().catch(() => undefined);
  if (!outcome?.success) throw new ApiError('check_failed');
}

/** Hook for Play Integrity: verify a token from the Android app here and throw `check_failed`. */
async function verifyPlayIntegrity(): Promise<void> {
  // Needs a Play Console project, which exists only after the first release.
}
