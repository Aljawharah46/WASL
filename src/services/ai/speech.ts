/**
 * Speech I/O for the voice channel. ElevenLabs handles ONLY transcription and voice generation;
 * what is said always comes from the shared conversation engine.
 *  - playReply: ElevenLabs TTS → browser speech synthesis → text only (graceful fallback chain)
 *  - recordUtterance: turn-based recording of ONE finalized utterance (silence detection),
 *    so a single transcription request is made per answer — no streaming of partial fragments.
 */
import type { Lang } from '../../../shared/complaint';
import { LIMITS } from '../../../shared/complaint';
import { services } from '..';
import { VoiceError } from '../mock/voiceService';
import { AiError, aiStatus, synthesize, type AiErrorCode } from './client';
import { setCloudAudio, stopCloudAudio } from './audioBus';

export type PlaySource = 'elevenlabs' | 'browser' | 'none';
export interface PlayHandle {
  source: PlaySource;
  /** why ElevenLabs was not used for this reply (when it is configured but failed) */
  fallbackReason?: AiErrorCode;
  done: Promise<'ended' | 'stopped' | 'error'>;
  stop(): void;
  pause(): void;
  resume(): void;
}

export interface PlayOptions { lang: Lang; browserLang: string; rate: number; pitch: number; voiceURI?: string; onPlaying?: () => void }

function browserPlay(text: string, o: PlayOptions): PlayHandle {
  if (!services.voice.synthesisSupported()) return { source: 'none', done: Promise.resolve('error'), stop() {}, pause() {}, resume() {} };
  let settle: (v: 'ended' | 'stopped') => void = () => {};
  const done = new Promise<'ended' | 'stopped'>((r) => { settle = r; });
  services.voice.speak(text, { lang: o.browserLang, rate: o.rate, pitch: o.pitch, voiceURI: o.voiceURI, onEnd: () => settle('ended') });
  o.onPlaying?.();
  return {
    source: 'browser', done,
    stop: () => { services.voice.cancel(); settle('stopped'); },
    pause: () => services.voice.pause(),
    resume: () => services.voice.resume(),
  };
}

/** Speak an assistant reply. Uses ElevenLabs when configured; otherwise (or on failure) the browser voice. */
export async function playReply(text: string, o: PlayOptions, opts: { preferCloud?: boolean } = {}): Promise<PlayHandle> {
  const clean = text.slice(0, LIMITS.maxTtsChars);
  const status = await aiStatus();
  if (opts.preferCloud === false || !status.tts) return browserPlay(clean, o);
  let blob: Blob;
  try { blob = await synthesize(clean, o.lang); } catch (e) {
    return { ...browserPlay(clean, o), fallbackReason: e instanceof AiError ? e.code : 'provider' };
  }

  const url = URL.createObjectURL(blob);
  const h = await playAudioUrl(url, o, () => URL.revokeObjectURL(url));
  return h ?? browserPlay(clean, o); // autoplay blocked or decode error → speak with the browser instead (same text)
}

/**
 * Play an ElevenLabs audio file (a fresh synthesis or a pre-recorded demo clip). Resolves null when
 * the browser refuses to play it, so the caller can fall back.
 */
export async function playAudioUrl(url: string, o: PlayOptions, release: () => void = () => {}): Promise<PlayHandle | null> {
  window.speechSynthesis?.cancel();
  stopCloudAudio();
  const audio = new Audio(url);
  audio.playbackRate = o.rate;
  let settle: (v: 'ended' | 'stopped' | 'error') => void = () => {};
  const done = new Promise<'ended' | 'stopped' | 'error'>((r) => { settle = r; });
  const cleanup = (v: 'ended' | 'stopped' | 'error') => { setCloudAudio(null); release(); settle(v); };
  audio.onended = () => cleanup('ended');
  audio.onerror = () => cleanup('error');
  setCloudAudio(audio, () => cleanup('stopped'));
  try {
    await audio.play();
    o.onPlaying?.();
  } catch {
    cleanup('error');
    return null;
  }
  return {
    source: 'elevenlabs', done,
    stop: () => { audio.pause(); cleanup('stopped'); },
    pause: () => audio.pause(),
    resume: () => { audio.play().catch(() => {}); },
  };
}

/* ------------------------------------------------------------- recording */
export const cloudRecordingSupported = () =>
  typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

function pickMime() {
  for (const m of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']) {
    try { if (MediaRecorder.isTypeSupported(m)) return m; } catch { /* ignore */ }
  }
  return '';
}

export interface Recording { result: Promise<Blob>; stop(): void; cancel(): void }

/**
 * Record one utterance from an already-open microphone stream. Ends automatically after
 * `silenceMs` of silence following speech, at `maxMs`, or when stop() is called.
 * Rejects with VoiceError('no-speech') when nothing was said, ('aborted') when cancelled.
 */
export function recordUtterance(stream: MediaStream, { maxMs = LIMITS.maxRecordMs as number, silenceMs = 1400, noSpeechMs = 8000 }: { maxMs?: number; silenceMs?: number; noSpeechMs?: number } = {}): Recording {
  maxMs = Math.min(maxMs, LIMITS.maxRecordMs);
  const mime = pickMime();
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32_000 } : undefined);
  const chunks: Blob[] = [];
  let heard = false;
  let cancelled = false;
  let timer = 0;
  let ctx: AudioContext | null = null;

  const result = new Promise<Blob>((resolve, reject) => {
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      window.clearInterval(timer);
      ctx?.close().catch(() => {});
      if (cancelled) return reject(new VoiceError('aborted'));
      const blob = new Blob(chunks, { type: (rec.mimeType || mime || 'audio/webm').split(';')[0] });
      if (!heard || blob.size < 1200) return reject(new VoiceError('no-speech'));
      resolve(blob);
    };
    rec.onerror = () => { window.clearInterval(timer); ctx?.close().catch(() => {}); reject(new VoiceError('other')); };
  });

  // simple energy-based end-of-utterance detection
  try {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new C();
    const an = ctx.createAnalyser(); an.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Float32Array(an.fftSize);
    const start = performance.now();
    let floor = 0.01, quietSince = 0, loud = 0;
    timer = window.setInterval(() => {
      an.getFloatTimeDomainData(buf);
      let sum = 0; for (const v of buf) sum += v * v;
      const rms = Math.sqrt(sum / buf.length);
      const now = performance.now();
      if (now - start < 300) { floor = Math.max(floor, rms); return; }
      const thr = Math.max(0.02, floor * 2.5);
      if (rms > thr) { loud++; quietSince = 0; if (loud >= 2) heard = true; }
      else { loud = 0; if (heard && !quietSince) quietSince = now; }
      if (heard && quietSince && now - quietSince > silenceMs) stopRec();
      else if (!heard && now - start > noSpeechMs) stopRec();
      else if (now - start > maxMs) stopRec();
    }, 100);
  } catch {
    // no analyser: rely on the manual "done" button and the max duration
    heard = true;
    timer = window.setInterval(() => stopRec(), maxMs);
  }

  function stopRec() { if (rec.state !== 'inactive') rec.stop(); }
  rec.start(250);
  return {
    result,
    stop: () => { heard = heard || chunks.length > 0; stopRec(); },
    cancel: () => { cancelled = true; stopRec(); },
  };
}
