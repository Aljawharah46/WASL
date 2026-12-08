/**
 * Browser client for the server-side AI endpoints. Keys never reach the browser: the app only
 * calls same-origin /api/* routes. Failures become typed AiErrors so callers can fall back.
 */
import type { AssistantTurnRequest, AssistantTurnResponse, Lang } from '../../../shared/complaint';
import { IS_DEMO } from '../../demo/demoMode';

export type AiErrorCode =
  | 'unreachable' | 'bad_request' | 'too_large' | 'forbidden' | 'rate_limited' | 'not_configured'
  | 'quota' | 'auth' | 'timeout' | 'provider' | 'invalid_response';

export class AiError extends Error {
  constructor(public code: AiErrorCode) { super(code); }
}

export interface AiStatus { ai: boolean; stt: boolean; tts: boolean; model: string | null }
const OFF: AiStatus = { ai: false, stt: false, tts: false, model: null };

let statusPromise: Promise<AiStatus> | null = null;
/** services that failed in a non-recoverable way this session (bad key / exhausted quota) are not retried */
const disabled = new Set<'ai' | 'stt' | 'tts'>();
const listeners = new Set<() => void>();

/**
 * Demo recording mode (?demo=1&script=1): the scripted conversation never calls Gemini or ElevenLabs —
 * it uses the local rule engine and the browser voice, and the page says so.
 */
export const scriptedDemo = () => IS_DEMO && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('script') === '1';

export function aiStatus(): Promise<AiStatus> {
  if (scriptedDemo()) return Promise.resolve(OFF);
  if (!statusPromise) {
    statusPromise = fetch('/api/status', { headers: { accept: 'application/json' } })
      .then(async (r) => {
        if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return OFF;
        const s = (await r.json()) as Partial<AiStatus>;
        return { ai: !!s.ai, stt: !!s.stt, tts: !!s.tts, model: typeof s.model === 'string' ? s.model : null };
      })
      .catch(() => OFF);
  }
  return statusPromise.then((s) => ({ ...s, ai: s.ai && !disabled.has('ai'), stt: s.stt && !disabled.has('stt'), tts: s.tts && !disabled.has('tts') }));
}
export const onAiStatusChange = (cb: () => void) => { listeners.add(cb); return () => listeners.delete(cb); };

/** Stop calling a service after an error that retrying won't fix (saves free-tier credits). */
function noteFailure(service: 'ai' | 'stt' | 'tts', code: AiErrorCode) {
  if (code === 'quota' || code === 'auth' || code === 'not_configured') {
    disabled.add(service);
    listeners.forEach((l) => l());
  }
}

async function post(url: string, body: BodyInit, contentType: string, timeoutMs: number): Promise<Response> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': contentType }, body, signal: ac.signal });
    if (!r.ok) {
      let code: AiErrorCode = 'provider';
      try { code = ((await r.json()) as { error?: AiErrorCode }).error ?? 'provider'; } catch { code = r.status === 404 ? 'unreachable' : 'provider'; }
      throw new AiError(code);
    }
    return r;
  } catch (e) {
    if (e instanceof AiError) throw e;
    throw new AiError(ac.signal.aborted ? 'timeout' : 'unreachable');
  } finally { clearTimeout(timer); }
}

export async function assistantTurn(req: AssistantTurnRequest): Promise<AssistantTurnResponse> {
  try {
    const r = await post('/api/assistant', JSON.stringify(req), 'application/json', 25_000);
    return (await r.json()) as AssistantTurnResponse;
  } catch (e) { const err = e instanceof AiError ? e : new AiError('invalid_response'); noteFailure('ai', err.code); throw err; }
}

export interface Transcript { text: string; languageCode: string | null; languageProbability: number | null }
export async function transcribe(audio: Blob, lang: Lang): Promise<Transcript> {
  try {
    const type = audio.type.split(';')[0] || 'audio/webm';
    const r = await post(`/api/speech-to-text?lang=${lang}`, audio, type, 30_000);
    return (await r.json()) as Transcript;
  } catch (e) { const err = e instanceof AiError ? e : new AiError('invalid_response'); noteFailure('stt', err.code); throw err; }
}

/** Client-side cache: replaying a reply never spends credits twice. */
const ttsCache = new Map<string, Blob>();
export async function synthesize(text: string, lang: Lang): Promise<Blob> {
  const key = `${lang}:${text}`;
  const hit = ttsCache.get(key);
  if (hit) return hit;
  try {
    const r = await post('/api/text-to-speech', JSON.stringify({ text, lang }), 'application/json', 30_000);
    const blob = await r.blob();
    if (ttsCache.size >= 30) ttsCache.delete(ttsCache.keys().next().value as string);
    ttsCache.set(key, blob);
    return blob;
  } catch (e) { const err = e instanceof AiError ? e : new AiError('invalid_response'); noteFailure('tts', err.code); throw err; }
}
