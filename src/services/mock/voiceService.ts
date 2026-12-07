/**
 * Browser voice service — uses the Web Speech API where the browser supports it.
 * Recognition: SpeechRecognition / webkitSpeechRecognition (Chrome, Edge, Safari).
 * Synthesis: speechSynthesis. Nothing is faked: unsupported features are reported.
 */
import type { VoiceService } from '../contracts';
import { stopCloudAudio } from '../ai/audioBus';

/* minimal typings for the (non-standard) SpeechRecognition API */
interface SRResultEvent { resultIndex: number; results: { length: number; [i: number]: { isFinal: boolean; 0: { transcript: string } } } }
interface SR {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  onresult: ((e: SRResultEvent) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type SRCtor = new () => SR;
const SRClass = (): SRCtor | undefined => (window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor }).SpeechRecognition
  ?? (window as unknown as { webkitSpeechRecognition?: SRCtor }).webkitSpeechRecognition;

export class VoiceError extends Error {
  constructor(public code: 'unsupported' | 'denied' | 'no-mic' | 'no-speech' | 'network' | 'aborted' | 'other', message?: string) { super(message ?? code); }
}

/* ------------------------------------------------------- voice selection */
const allVoices = (): SpeechSynthesisVoice[] => (typeof window !== 'undefined' && window.speechSynthesis?.getVoices()) || [];
const normLang = (l: string) => l.replace('_', '-').toLowerCase();

/**
 * Score a voice for a target language. For Arabic we prefer Saudi voices (ar-SA),
 * especially Microsoft Hamed / Zariyah (Edge "Natural" voices), then any other
 * natural/neural ar-SA voice, then any ar-SA voice, then other Arabic locales.
 */
function scoreVoice(v: SpeechSynthesisVoice, lang: string): number {
  const vl = normLang(v.lang), target = normLang(lang), base = target.slice(0, 2);
  if (!vl.startsWith(base)) return -1;
  let s = vl === target ? 100 : 10;
  if (base === 'ar') {
    if (/hamed/i.test(v.name)) s += 60;
    else if (/zariyah/i.test(v.name)) s += 55;
  }
  if (/natural|neural|online|premium|enhanced/i.test(v.name)) s += 20;
  if (v.localService) s += 1; // works offline
  return s;
}

/** Voices usable for `lang`, best first. */
export function rankVoices(lang: string): SpeechSynthesisVoice[] {
  return allVoices().map((v) => [v, scoreVoice(v, lang)] as const).filter(([, s]) => s >= 0).sort((a, b) => b[1] - a[1]).map(([v]) => v);
}

/** Voices often load asynchronously (Chrome/Edge): resolve once the list is available. */
export function loadVoices(timeoutMs = 2500): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !window.speechSynthesis) return Promise.resolve([]);
  const now = allVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => { window.speechSynthesis.removeEventListener('voiceschanged', done); resolve(allVoices()); };
    window.speechSynthesis.addEventListener('voiceschanged', done);
    window.setTimeout(done, timeoutMs);
  });
}

export function pickVoice(lang: string, voiceURI?: string) {
  if (voiceURI) {
    const chosen = allVoices().find((v) => v.voiceURI === voiceURI);
    if (chosen && normLang(chosen.lang).startsWith(normLang(lang).slice(0, 2))) return chosen;
  }
  return rankVoices(lang)[0];
}

/** Is the voice a Saudi Arabic voice? */
export const isSaudiVoice = (v?: SpeechSynthesisVoice) => !!v && normLang(v.lang) === 'ar-sa';

export const browserVoiceService: VoiceService = {
  recognitionSupported: () => !!SRClass(),
  synthesisSupported: () => typeof window !== 'undefined' && 'speechSynthesis' in window,

  async requestMicrophone() {
    if (!navigator.mediaDevices?.getUserMedia) throw new VoiceError('unsupported');
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      const name = (e as DOMException)?.name;
      if (name === 'NotAllowedError' || name === 'SecurityError') throw new VoiceError('denied');
      if (name === 'NotFoundError' || name === 'OverconstrainedError') throw new VoiceError('no-mic');
      throw new VoiceError('other', String(e));
    }
  },

  listen({ lang, onInterim }) {
    const C = SRClass();
    if (!C) return { result: Promise.reject(new VoiceError('unsupported')), stop: () => {} };
    const rec = new C();
    rec.lang = lang; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    let finalText = '';
    let failed: VoiceError | null = null;
    const result = new Promise<string>((resolve, reject) => {
      rec.onresult = (e) => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript;
        }
        onInterim?.((finalText + ' ' + interim).trim());
      };
      rec.onerror = (e) => {
        const map: Record<string, VoiceError['code']> = { 'not-allowed': 'denied', 'service-not-allowed': 'denied', 'no-speech': 'no-speech', 'audio-capture': 'no-mic', network: 'network', aborted: 'aborted' };
        failed = new VoiceError(map[e.error] ?? 'other', e.error);
      };
      rec.onend = () => {
        if (finalText.trim()) resolve(finalText.trim());
        else reject(failed ?? new VoiceError('no-speech'));
      };
    });
    try { rec.start(); } catch (e) { return { result: Promise.reject(new VoiceError('other', String(e))), stop: () => {} }; }
    return { result, stop: () => { try { rec.stop(); } catch { /* ignore */ } } };
  },

  speak(text, { lang, rate = 1, pitch = 1, voiceURI, onEnd }) {
    if (!('speechSynthesis' in window)) { onEnd?.(); return; }
    stopCloudAudio(); // never two voices at once
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(lang, voiceURI);
    u.lang = v?.lang ?? lang; u.rate = rate; u.pitch = pitch;
    if (v) u.voice = v;
    u.onend = () => onEnd?.(); u.onerror = () => onEnd?.();
    window.speechSynthesis.speak(u);
  },
  pause: () => window.speechSynthesis?.pause(),
  resume: () => window.speechSynthesis?.resume(),
  cancel: () => { stopCloudAudio(); window.speechSynthesis?.cancel(); },
};

export const hasSynthesisVoiceFor = (lang: string) => !!pickVoice(lang);
