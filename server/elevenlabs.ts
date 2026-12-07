/**
 * ElevenLabs is used ONLY for speech I/O — transcription (Scribe) and voice generation.
 * It never sees the system instructions and never decides what the assistant says.
 * Standalone REST APIs (no ElevenLabs Agents). Audio is streamed through, never stored.
 */
import { config } from './config.js';
import { ApiFailure, providerStatus } from './http.js';
import type { Lang } from '../shared/complaint.js';

const BASE = 'https://api.elevenlabs.io';

async function call(url: string, init: RequestInit, timeoutMs: number) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: ac.signal });
    if (!res.ok) {
      // quota exhaustion is reported as 401 "quota_exceeded" by some ElevenLabs endpoints — read the code only
      let detail = '';
      try { detail = JSON.stringify(await res.json()).slice(0, 400); } catch { /* ignore */ }
      if (/quota|credits|limit/i.test(detail)) throw new ApiFailure('quota');
      throw new ApiFailure(providerStatus(res.status));
    }
    return res;
  } catch (e) {
    if (e instanceof ApiFailure) throw e;
    if (ac.signal.aborted) throw new ApiFailure('timeout');
    throw new ApiFailure('provider');
  } finally { clearTimeout(timer); }
}

const AUDIO_TYPES = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/aac'];

export function audioType(header: string | null) {
  const t = (header ?? '').split(';')[0].trim().toLowerCase();
  return AUDIO_TYPES.includes(t) ? t : null;
}

export async function transcribe(audio: Uint8Array, mime: string, lang: Lang) {
  const { apiKey, sttModel, timeoutMs } = config().elevenlabs;
  if (!apiKey) throw new ApiFailure('not_configured');
  const form = new FormData();
  const ext = mime.split('/')[1]?.replace('x-', '') ?? 'webm';
  form.append('file', new Blob([audio as BlobPart], { type: mime }), `utterance.${ext}`);
  form.append('model_id', sttModel);
  form.append('language_code', lang); // ISO-639-1 ("ar" / "en")
  form.append('tag_audio_events', 'false');
  form.append('diarize', 'false');
  const res = await call(`${BASE}/v1/speech-to-text`, { method: 'POST', headers: { 'xi-api-key': apiKey }, body: form }, timeoutMs);
  const data = (await res.json()) as { text?: unknown; language_code?: unknown; language_probability?: unknown };
  if (typeof data.text !== 'string') throw new ApiFailure('invalid_response');
  return {
    text: data.text.replace(/\s+/g, ' ').trim().slice(0, 600),
    languageCode: typeof data.language_code === 'string' ? data.language_code : null,
    languageProbability: typeof data.language_probability === 'number' ? data.language_probability : null,
  };
}

/** Returns MPEG audio. The model and voice are fixed by server configuration — the client cannot choose them. */
export async function synthesize(text: string, lang: Lang) {
  const { apiKey, ttsModel, voiceAr, voiceEn, outputFormat, timeoutMs } = config().elevenlabs;
  const voice = lang === 'ar' ? voiceAr : voiceEn;
  if (!apiKey || !voice) throw new ApiFailure('not_configured');
  const body: Record<string, unknown> = { text, model_id: ttsModel };
  // language enforcement is supported by the v2.5 Flash/Turbo models; other models ignore or reject it
  if (/_v2_5$/.test(ttsModel)) body.language_code = lang;
  const url = `${BASE}/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=${encodeURIComponent(outputFormat)}`;
  const res = await call(url, { method: 'POST', headers: { 'xi-api-key': apiKey, 'content-type': 'application/json', accept: 'audio/mpeg' }, body: JSON.stringify(body) }, timeoutMs);
  return new Uint8Array(await res.arrayBuffer());
}
