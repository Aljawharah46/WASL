/** POST /api/text-to-speech {text, lang} → audio/mpeg via ElevenLabs. Speaks the shared engine's reply verbatim. */
import { LIMITS } from '../shared/complaint.js';
import { synthesize } from '../server/elevenlabs.js';
import { ApiFailure, checkOrigin, guard, rateLimit, readJson, requireMethod } from '../server/http.js';

/** Small per-instance cache so replaying the same reply does not spend credits again. */
const cache = new Map<string, { at: number; audio: Uint8Array }>();
const TTL = 10 * 60_000;

export async function POST(request: Request) {
  return guard(async () => {
    requireMethod(request, 'POST');
    checkOrigin(request);
    const b = (await readJson(request, 4_000)) as { text?: unknown; lang?: unknown };
    const text = typeof b.text === 'string' ? b.text.replace(/\s+/g, ' ').trim() : '';
    if ((b.lang !== 'ar' && b.lang !== 'en') || !text || text.length > LIMITS.maxTtsChars) throw new ApiFailure('bad_request');
    const key = `${b.lang}:${text}`;
    const hit = cache.get(key);
    let audio: Uint8Array;
    if (hit && Date.now() - hit.at < TTL) audio = hit.audio;
    else {
      rateLimit(request, 'tts');
      audio = await synthesize(text, b.lang);
      if (cache.size >= 40) cache.delete(cache.keys().next().value as string);
      cache.set(key, { at: Date.now(), audio });
    }
    return new Response(audio as BodyInit, { headers: { 'content-type': 'audio/mpeg', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
  });
}
