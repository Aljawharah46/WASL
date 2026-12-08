import { useCallback } from 'react';
import { usePrefs } from '../app/providers';
import { services } from '../services';
import { playReply, type PlayHandle, type PlayOptions } from '../services/ai/speech';
import { playClip } from '../demo/recordedVoice';

/**
 * Speech settings shared by every page: Saudi Arabic (ar-SA) for recognition and
 * synthesis in Arabic mode, plus the user's chosen voice, rate and pitch.
 *  - speak(): browser speech synthesis only (existing read-aloud behaviour)
 *  - play():  assistant replies — ElevenLabs TTS when configured, browser voice otherwise.
 *             Only one audio output plays at a time (both paths cancel each other).
 */
export function useSpeech() {
  const { prefs } = usePrefs();
  const lang = prefs.lang === 'ar' ? 'ar-SA' : 'en-US';
  const voiceURI = prefs.lang === 'ar' ? prefs.voiceAr : prefs.voiceEn;
  const speak = useCallback((text: string, onEnd?: () => void) => {
    services.voice.speak(text, { lang, rate: prefs.speechRate, pitch: prefs.speechPitch, voiceURI: voiceURI || undefined, onEnd });
  }, [lang, prefs.speechRate, prefs.speechPitch, voiceURI]);
  const play = useCallback((text: string, opts: { preferCloud?: boolean; onPlaying?: () => void } = {}): Promise<PlayHandle> =>
    playReply(text, { lang: prefs.lang, browserLang: lang, rate: prefs.speechRate, pitch: prefs.speechPitch, voiceURI: voiceURI || undefined, onPlaying: opts.onPlaying },
      { preferCloud: opts.preferCloud }),
  [lang, prefs.lang, prefs.speechRate, prefs.speechPitch, voiceURI]);
  /** Demo recording only: the pre-recorded ElevenLabs clip for this line, or null when there is none. */
  const clip = useCallback((text: string): Promise<PlayHandle | null> => {
    const o: PlayOptions = { lang: prefs.lang, browserLang: lang, rate: prefs.speechRate, pitch: prefs.speechPitch };
    return playClip(text, o);
  }, [lang, prefs.lang, prefs.speechRate, prefs.speechPitch]);
  return { lang, voiceURI, speak, play, clip };
}
