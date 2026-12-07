/** POST /api/speech-to-text?lang=ar|en — raw audio body (one finalized utterance) → text via ElevenLabs Scribe. */
import { LIMITS } from '../shared/complaint.js';
import { audioType, transcribe } from '../server/elevenlabs.js';
import { ApiFailure, checkOrigin, guard, json, rateLimit, readBytes, requireMethod } from '../server/http.js';

export async function POST(request: Request) {
  return guard(async () => {
    requireMethod(request, 'POST');
    checkOrigin(request);
    const lang = new URL(request.url).searchParams.get('lang');
    const mime = audioType(request.headers.get('content-type'));
    if ((lang !== 'ar' && lang !== 'en') || !mime) throw new ApiFailure('bad_request');
    const audio = await readBytes(request, LIMITS.maxAudioBytes);
    rateLimit(request, 'stt');
    return json(await transcribe(audio, mime, lang));
  });
}
