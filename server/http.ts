/**
 * Prototype request safeguards for the AI endpoints: method/size/origin checks, per-IP and
 * per-instance rate limits, and safe error responses.
 *
 * IMPORTANT: the rate limiter is in memory. On Vercel each serverless instance has its own
 * memory, so limits are per instance and reset on cold starts — it reduces accidental overuse,
 * it is NOT a reliable global quota. See README "AI services" for deployed-testing protection.
 * Nothing here logs request content, audio or keys.
 */
import { config } from './config.js';

export type ErrorCode =
  | 'bad_request' | 'too_large' | 'forbidden' | 'method' | 'rate_limited' | 'not_configured'
  | 'quota' | 'auth' | 'timeout' | 'provider' | 'invalid_response';

const STATUS: Record<ErrorCode, number> = {
  bad_request: 400, too_large: 413, forbidden: 403, method: 405, rate_limited: 429, not_configured: 503,
  quota: 429, auth: 502, timeout: 504, provider: 502, invalid_response: 502,
};

export class ApiFailure extends Error {
  constructor(public code: ErrorCode, message?: string) { super(message ?? code); }
}

const HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: HEADERS });
export const fail = (code: ErrorCode) => json({ error: code }, STATUS[code]);

/** Wrap a handler: converts thrown ApiFailure into a JSON error; logs only the error code. */
export async function guard(fn: () => Promise<Response>): Promise<Response> {
  try { return await fn(); } catch (e) {
    const code: ErrorCode = e instanceof ApiFailure ? e.code : 'provider';
    if (!(e instanceof ApiFailure)) console.error('[wasl-api] unexpected error', (e as Error)?.name ?? 'Error');
    return fail(code);
  }
}

/** Only same-origin browser requests (or configured extra origins) may call the AI endpoints. */
export function checkOrigin(req: Request) {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (!origin) {
    // browsers always send Origin on cross-origin POSTs; same-origin fetch POSTs send it too in modern browsers
    if (req.method === 'POST') throw new ApiFailure('forbidden');
    return;
  }
  let originHost = '';
  try { originHost = new URL(origin).host; } catch { throw new ApiFailure('forbidden'); }
  if (originHost !== host && !config().allowedOrigins.includes(origin)) throw new ApiFailure('forbidden');
}

export function requireMethod(req: Request, method: string) {
  if (req.method !== method) throw new ApiFailure('method');
}

export async function readJson(req: Request, maxBytes: number): Promise<unknown> {
  if (!(req.headers.get('content-type') ?? '').includes('application/json')) throw new ApiFailure('bad_request');
  const buf = await readBytes(req, maxBytes);
  try { return JSON.parse(new TextDecoder().decode(buf)); } catch { throw new ApiFailure('bad_request'); }
}

export async function readBytes(req: Request, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (declared > maxBytes) throw new ApiFailure('too_large');
  const buf = new Uint8Array(await req.arrayBuffer());
  if (buf.byteLength > maxBytes) throw new ApiFailure('too_large');
  if (!buf.byteLength) throw new ApiFailure('bad_request');
  return buf;
}

/* ------------------------------------------------------ rate limiting */
const minute = new Map<string, { n: number; reset: number }>();
const day = new Map<string, { n: number; reset: number }>();
let globalDay = { n: 0, reset: 0 };

const clientKey = (req: Request) =>
  (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'local';

function bump(map: Map<string, { n: number; reset: number }>, key: string, windowMs: number, max: number, now: number) {
  const e = map.get(key);
  if (!e || e.reset <= now) { map.set(key, { n: 1, reset: now + windowMs }); return true; }
  if (e.n >= max) return false;
  e.n++; return true;
}

/** Each endpoint (assistant / stt / tts) has its own bucket. */
export function rateLimit(req: Request, bucket: string) {
  const { perMinute, perDay, globalPerDay } = config().limits;
  const now = Date.now();
  if (globalDay.reset <= now) globalDay = { n: 0, reset: now + 86_400_000 };
  if (globalDay.n >= globalPerDay) throw new ApiFailure('rate_limited');
  const k = `${bucket}:${clientKey(req)}`;
  if (!bump(minute, k, 60_000, perMinute, now) || !bump(day, k, 86_400_000, perDay, now)) throw new ApiFailure('rate_limited');
  globalDay.n++;
  if (minute.size > 5000) minute.clear();
  if (day.size > 5000) day.clear();
}

/** Abort a provider call after `ms`. */
export function timeoutSignal(ms: number) {
  const c = new AbortController();
  const id = setTimeout(() => c.abort(), ms);
  return { signal: c.signal, done: () => clearTimeout(id) };
}

/** Map an HTTP status from a provider to our error codes (never forward provider bodies to the client). */
export function providerStatus(status: number): ErrorCode {
  if (status === 401 || status === 403) return 'auth';
  if (status === 429) return 'quota';
  if (status === 402) return 'quota';
  if (status === 400 || status === 422) return 'provider';
  return 'provider';
}
