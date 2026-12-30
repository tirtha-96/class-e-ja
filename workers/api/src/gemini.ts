import { ApiError, type Env } from './env';
import { RESPONSE_SCHEMA, SYSTEM_PROMPT } from './prompt';

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const TIMEOUT_MS = 60_000;
const TRIES_PER_MODEL = 2;
/** After this long without an answer, the next model is asked as well. Pictures take longer. */
const PATIENCE_MS = { text: 10_000, images: 25_000 };

const sleep = (ms: number) =>
  new Promise<undefined>((done) => setTimeout(() => done(undefined), ms));

export interface Image {
  mimeType: string;
  bytes: ArrayBuffer;
}

interface Interaction {
  status?: string;
  steps?: { type: string; content?: { type: string; text?: string }[] }[];
}

function toBase64(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  let binary = '';
  // In chunks, because a call can only take a limited number of arguments.
  for (let i = 0; i < view.length; i += 0x8000) {
    binary += String.fromCharCode(...view.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** Reads the model's JSON, or undefined when the answer is cut off, blocked or not JSON. */
function readAnswer(interaction: Interaction): unknown {
  if (interaction.status !== 'completed') return undefined;
  const text = (interaction.steps ?? [])
    .filter((step) => step.type === 'model_output')
    .flatMap((step) => step.content ?? [])
    .map((part) => part.text ?? '')
    .join('');
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export interface Answer {
  value: unknown;
  model: string;
}

/**
 * Asks the main model and the fallback model in turn. A slow one keeps running while the next is
 * asked, and the first good answer wins: when Google is busy, waiting for one model takes minutes.
 * Errors never include the request, so neither the key nor the images can reach a log.
 */
export async function askGemini(
  env: Env,
  prompt: string,
  images: Image[],
  userKey: string | undefined,
): Promise<Answer> {
  const apiKey = userKey ?? env.GEMINI_API_KEY;
  if (!apiKey) throw new ApiError('server_error');
  const input = [
    { type: 'text', text: prompt },
    ...images.map((image) => ({
      type: 'image',
      mime_type: image.mimeType,
      data: toBase64(image.bytes),
    })),
  ];
  const settled = new AbortController();
  /** Models that are still thinking, or have no quota left. */
  const skip = new Set<string>();
  let keyRejected = false;

  const ask = async (model: string): Promise<Answer> => {
    skip.add(model);
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        model,
        system_instruction: SYSTEM_PROMPT,
        input,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RESPONSE_SCHEMA,
        },
        generation_config: { thinking_level: 'low' },
        // Google keeps requests for days unless this is off.
        store: false,
      }),
      signal: AbortSignal.any([settled.signal, AbortSignal.timeout(TIMEOUT_MS)]),
    }).catch(() => undefined);
    if (response?.ok) {
      const value = readAnswer(await response.json<Interaction>().catch(() => ({})));
      if (value !== undefined) return { value, model };
    } else if (response) {
      await response.body?.cancel();
      if (userKey && [400, 401, 403].includes(response.status)) keyRejected = true;
    }
    // Another model may have quota left, but asking this one again will not help.
    if (!response || response.ok || response.status >= 500) skip.delete(model);
    throw new Error('No answer');
  };

  const models = [env.GEMINI_MODEL, env.GEMINI_FALLBACK_MODEL];
  const patience = images.length > 0 ? PATIENCE_MS.images : PATIENCE_MS.text;
  const running: Promise<Answer>[] = [];
  // Undefined once every request so far has failed.
  const firstAnswer = () => Promise.any(running).catch(() => undefined);

  for (let round = 0; round < TRIES_PER_MODEL; round++) {
    if (round > 0) await sleep(1000 * (1 + Math.random()));
    for (const model of models) {
      if (skip.has(model)) continue;
      running.push(ask(model));
      const answer = await Promise.race([firstAnswer(), sleep(patience)]);
      if (keyRejected) throw new ApiError('invalid_key');
      if (answer) {
        settled.abort();
        return answer;
      }
    }
  }
  const last = await firstAnswer();
  if (last) return last;
  throw new ApiError('ai_busy');
}
