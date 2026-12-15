import crypto from 'node:crypto';

export type StoreVizeEnvironmentMode = 'sandbox' | 'production';

/**
 * Distinguishes Sandbox (demo tenants, test data, simulated connectors) from
 * Production (clean empty database, real live connector & payment dispatch, no demo login).
 */
export function getEnvironmentMode(): StoreVizeEnvironmentMode {
  const explicit = (process.env.STOREVIZE_ENV || process.env.APP_MODE || '').trim().toLowerCase();
  if (explicit === 'production' || explicit === 'prod') return 'production';
  if (explicit === 'sandbox' || explicit === 'dev' || explicit === 'development') return 'sandbox';
  return process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_LOGIN !== 'true'
    ? 'production'
    : 'sandbox';
}

let cachedEphemeralSecret: string | null = null;

/**
 * Resolves the server signing secret from process.env.SESSION_SECRET, falling back
 * to a cryptographically random per-process 256-bit key when unset.
 * Never uses a hardcoded literal string.
 */
export function getServerSigningSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  if (!cachedEphemeralSecret) {
    cachedEphemeralSecret = crypto.randomBytes(32).toString('hex');
  }
  return cachedEphemeralSecret;
}

/**
 * Neutralizes spreadsheet formula injection (CSV injection) on untrusted cell values.
 */
export function sanitizeCsvCell(value: string): string {
  const trimmed = String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
  if (/^[=+\-@\t]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

const SENSITIVE_KEY_RE =
  /(pass(word)?|secret|token|authorization|cookie|salt|api[_-]?key|checksum|x-verify|private[_-]?key|credit[_-]?card|cvv)/i;

/**
 * Recursively redacts sensitive fields before structured logging.
 */
export function redactSensitive(input: unknown, depth = 0): unknown {
  if (depth > 5 || input === null || input === undefined) return input;
  if (typeof input === 'string') {
    if (input.startsWith('Bearer ')) return 'Bearer [REDACTED]';
    return input.length > 500 ? `${input.slice(0, 500)}…` : input;
  }
  if (Array.isArray(input)) {
    return input.slice(0, 30).map((item) => redactSensitive(item, depth + 1));
  }
  if (typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitive(v, depth + 1);
      }
    }
    return out;
  }
  return input;
}
