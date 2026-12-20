export interface Env {
  DB: D1Database;
  /** Short-lived read cache in front of D1. */
  HOT: KVNamespace;
  BURST: RateLimit;

  GEMINI_API_KEY?: string;
  TURNSTILE_SECRET?: string;

  GEMINI_MODEL: string;
  GEMINI_FALLBACK_MODEL: string;
  DAILY_PER_DEVICE: string;
  DAILY_PER_IP: string;
  DAILY_GLOBAL: string;
  /** Comma-separated origins that may call the API from a browser. */
  ALLOWED_ORIGINS: string;
  /** "off" only in local development. */
  TURNSTILE: string;
}

/** Codes the app translates. Users never see them directly. */
export type ErrorCode =
  | 'bad_request'
  | 'too_large'
  | 'unsupported_image'
  | 'rate_limited'
  | 'quota_device'
  | 'quota_ip'
  | 'quota_global'
  | 'check_failed'
  | 'invalid_key'
  | 'no_routine'
  | 'ai_busy'
  | 'server_error'
  | 'not_found';

const STATUS = {
  bad_request: 400,
  too_large: 413,
  unsupported_image: 415,
  rate_limited: 429,
  quota_device: 429,
  quota_ip: 429,
  quota_global: 429,
  check_failed: 403,
  invalid_key: 401,
  no_routine: 422,
  ai_busy: 503,
  server_error: 500,
  not_found: 404,
} as const satisfies Record<ErrorCode, number>;

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly status: (typeof STATUS)[ErrorCode];

  constructor(code: ErrorCode) {
    super(code);
    this.name = 'ApiError';
    this.code = code;
    this.status = STATUS[code];
  }
}
