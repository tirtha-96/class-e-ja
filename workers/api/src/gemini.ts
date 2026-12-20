import { ApiError, type Env } from './env';
import { RESPONSE_SCHEMA, SYSTEM_PROMPT } from './prompt';

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const TIMEOUT_MS = 60_000;
const TRIES_PER_MODEL = 2;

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
 * Asks the main model, then the fallback model, each with retries. Errors never include the
 * request, so neither the key nor the images can reach a log.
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

  let wait = 500;
  for (const model of [env.GEMINI_MODEL, env.GEMINI_FALLBACK_MODEL]) {
    for (let attempt = 0; attempt < TRIES_PER_MODEL; attempt++) {
      if (attempt > 0) {
        await new Promise((resolve) => setTimeout(resolve, wait * (1 + Math.random())));
        wait *= 2;
      }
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
        signal: AbortSignal.timeout(TIMEOUT_MS),
      }).catch(() => undefined);

      if (response?.ok) {
        const value = readAnswer(await response.json<Interaction>().catch(() => ({})));
        if (value !== undefined) return { value, model };
      } else if (response) {
        await response.body?.cancel();
        const { status } = response;
        if (userKey && [400, 401, 403].includes(status)) throw new ApiError('invalid_key');
        // Another model may have quota left, but asking this one again will not help.
        if (status < 500) break;
      }
    }
  }
  throw new ApiError('ai_busy');
}
