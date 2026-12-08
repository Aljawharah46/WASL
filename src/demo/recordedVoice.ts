/**
 * DEMO RECORDING ONLY: pre-recorded ElevenLabs clips for the scripted conversation (?demo=1&script=1).
 * The clips were generated ONCE with the project's configured ElevenLabs Saudi Arabic voice
 * (scripts/generate-demo-audio.mjs) and are served as static files, so playing the scripted
 * conversation never calls the ElevenLabs API and never spends credits.
 * A line without a clip returns null; the caller then uses the browser voice and labels it.
 */
import type { Lang } from '../../shared/complaint';
import { LIMITS } from '../../shared/complaint';
import { playAudioUrl, type PlayHandle, type PlayOptions } from '../services/ai/speech';

/** Same normalisation as the generator (and the TTS endpoint): one key per spoken line. */
export const clipKey = (lang: Lang, text: string) => `${lang}:${text.slice(0, LIMITS.maxTtsChars).replace(/\s+/g, ' ').trim()}`;

let manifest: Promise<Record<string, string>> | null = null;
function loadManifest() {
  if (!manifest) {
    manifest = fetch('/demo-audio/manifest.json', { headers: { accept: 'application/json' } })
      .then((r) => (r.ok ? (r.json() as Promise<{ clips?: Record<string, string> }>) : { clips: {} }))
      .then((m) => m.clips ?? {})
      .catch(() => ({}));
  }
  return manifest;
}

export async function playClip(text: string, o: PlayOptions): Promise<PlayHandle | null> {
  const file = (await loadManifest())[clipKey(o.lang, text)];
  if (!file || !/^[a-f0-9]{16}\.mp3$/.test(file)) return null;
  return playAudioUrl(`/demo-audio/${file}`, o);
}
