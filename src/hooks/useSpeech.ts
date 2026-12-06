import { useCallback } from 'react';
import { usePrefs } from '../app/providers';
import { services } from '../services';

/**
 * Speech settings shared by every page: Saudi Arabic (ar-SA) for recognition and
 * synthesis in Arabic mode, plus the user's chosen voice, rate and pitch.
 */
export function useSpeech() {
  const { prefs } = usePrefs();
  const lang = prefs.lang === 'ar' ? 'ar-SA' : 'en-US';
  const voiceURI = prefs.lang === 'ar' ? prefs.voiceAr : prefs.voiceEn;
  const speak = useCallback((text: string, onEnd?: () => void) => {
    services.voice.speak(text, { lang, rate: prefs.speechRate, pitch: prefs.speechPitch, voiceURI: voiceURI || undefined, onEnd });
  }, [lang, prefs.speechRate, prefs.speechPitch, voiceURI]);
  return { lang, voiceURI, speak };
}
