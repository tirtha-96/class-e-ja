import { INSTITUTION_TYPES, type InstitutionType } from '@class-e-ja/core';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { verifyClient } from './client';
import { ApiError, type Env } from './env';
import type { Image } from './gemini';
import { PROMPT_VERSION } from './prompt';
import { scan } from './scan';
import { count, hashParts, readCache, reserve, writeCache } from './storage';

const MAX_IMAGES = 4;
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const MAX_BODY_BYTES = MAX_IMAGES * MAX_IMAGE_BYTES + 64 * 1024;
const MAX_HINTS = 300;

const app = new Hono<{ Bindings: Env }>();

app.use(
  '/v1/*',
  cors({
    origin: (origin, c) =>
      (c.env as Env).ALLOWED_ORIGINS.split(',').includes(origin) ? origin : null,
    allowMethods: ['POST'],
    allowHeaders: ['content-type', 'x-client', 'x-device-id', 'x-turnstile-token', 'x-gemini-key'],
    maxAge: 86_400,
  }),
);

app.get('/health', (c) => c.json({ ok: true }));

/** The real type, from the first bytes. The type a client claims is not trusted. */
function imageType(bytes: ArrayBuffer): string | undefined {
  const head = String.fromCharCode(...new Uint8Array(bytes.slice(0, 12)));
  if (head.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (head.startsWith('\x89PNG')) return 'image/png';
  if (head.startsWith('RIFF') && head.endsWith('WEBP')) return 'image/webp';
  return undefined;
}

async function readForm(request: Request) {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) {
    throw new ApiError('too_large');
  }
  const form = await request.formData().catch(() => {
    throw new ApiError('bad_request');
  });
  const files = form.getAll('images[]').filter((value) => value instanceof File);
  if (files.length === 0 || files.length > MAX_IMAGES) throw new ApiError('bad_request');
  const images = await Promise.all(
    files.map(async (file): Promise<Image> => {
      if (file.size > MAX_IMAGE_BYTES) throw new ApiError('too_large');
      const bytes = await file.arrayBuffer();
      const mimeType = imageType(bytes);
      if (!mimeType) throw new ApiError('unsupported_image');
      return { mimeType, bytes };
    }),
  );
  const institutionType = form.get('institutionType') as InstitutionType;
  if (!INSTITUTION_TYPES.includes(institutionType)) throw new ApiError('bad_request');
  const hints = form.get('hints');
  return {
    images,
    institutionType,
    hints: typeof hints === 'string' ? hints.trim().slice(0, MAX_HINTS) : '',
  };
}

app.post('/v1/scan', async (c) => {
  const ip = c.req.header('cf-connecting-ip') ?? 'unknown';
  const device = c.req.header('x-device-id') ?? '';
  if (!/^[\w-]{16,64}$/.test(device)) throw new ApiError('bad_request');
  if (!(await c.env.BURST.limit({ key: ip })).success) throw new ApiError('rate_limited');
  const client = c.req.header('x-client') ?? 'web';
  await verifyClient(c.env, client, c.req.header('x-turnstile-token'), ip);

  const { images, institutionType, hints } = await readForm(c.req.raw);
  const key = await hashParts([
    `v${PROMPT_VERSION}`,
    institutionType,
    hints,
    ...images.map((image) => image.bytes),
  ]);
  const cached = await readCache(c.env, key);
  if (cached) {
    c.executionCtx.waitUntil(count(c.env, 'scan', 'cache_hit'));
    return c.json({ ...cached, cacheHit: true });
  }

  // The user's own Gemini key has its own limits. It is used for this request and then forgotten.
  const userKey = c.req.header('x-gemini-key') || undefined;
  const reservation = userKey ? undefined : await reserve(c.env, device, ip);
  try {
    const { result, models } = await scan(c.env, images, institutionType, hints, userKey);
    c.executionCtx.waitUntil(
      Promise.all([
        writeCache(c.env, key, result),
        count(c.env, 'scan', ...models.map((model) => `model:${model}`)),
      ]),
    );
    return c.json({ ...result, cacheHit: false });
  } catch (error) {
    // Reading a photo without a routine did use the quota. An outage is not the student's fault.
    if (!(error instanceof ApiError && error.code === 'no_routine')) await reservation?.refund();
    throw error;
  }
});

app.notFound((c) => c.json({ error: 'not_found' }, 404));

app.onError((error, c) => {
  const known = error instanceof ApiError ? error : new ApiError('server_error');
  // Only the name: a message could contain request data.
  if (known !== error) console.error('Unexpected error', error.name);
  if (c.req.path === '/v1/scan' && c.req.method === 'POST') {
    c.executionCtx.waitUntil(count(c.env, `error:${known.code}`).catch(() => undefined));
  }
  return c.json({ error: known.code }, known.status);
});

export default app;
