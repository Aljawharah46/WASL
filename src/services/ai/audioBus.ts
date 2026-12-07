/**
 * One audio output at a time across the whole app: ElevenLabs playback stops browser
 * speech synthesis (incl. the accessibility read-aloud) and vice versa.
 */
let current: HTMLAudioElement | null = null;
let onStop: (() => void) | null = null;

export function setCloudAudio(a: HTMLAudioElement | null, stopCb?: () => void) {
  current = a;
  onStop = stopCb ?? null;
}

/** Stop any ElevenLabs audio that is playing (called before browser speech starts). */
export function stopCloudAudio() {
  if (current) {
    try { current.pause(); } catch { /* ignore */ }
    current = null;
    const cb = onStop; onStop = null; cb?.();
  }
}
