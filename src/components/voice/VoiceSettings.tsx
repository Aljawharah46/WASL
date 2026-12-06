import { useEffect, useState } from 'react';
import { Square, Volume2 } from 'lucide-react';
import { usePrefs } from '../../app/providers';
import { useSpeech } from '../../hooks/useSpeech';
import { services } from '../../services';
import { isSaudiVoice, loadVoices, pickVoice, rankVoices } from '../../services/mock/voiceService';
import { Button } from '../ui';
import { cn } from '../../lib/utils';

const SAMPLE = {
  ar: 'هلا والله! معك مساعد وصل. وش المشكلة اللي تواجهك اليوم؟ أنا هنا أساعدك خطوة بخطوة.',
  en: 'Hi there! I’m the WASL assistant. Tell me what’s going on and I’ll help you step by step.',
};

/** Voice choice + pitch + preview. Uses only the voices already installed in the browser. */
export function VoiceSettings({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  const { t, prefs, setPrefs } = usePrefs();
  const { lang, voiceURI, speak } = useSpeech();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => rankVoices(lang));
  const [previewing, setPreviewing] = useState(false);
  const supported = services.voice.synthesisSupported();

  useEffect(() => {
    if (!supported) return;
    let alive = true;
    const refresh = () => { if (alive) setVoices(rankVoices(lang)); };
    loadVoices().then(refresh);
    window.speechSynthesis.addEventListener('voiceschanged', refresh);
    return () => { alive = false; window.speechSynthesis.removeEventListener('voiceschanged', refresh); };
  }, [lang, supported]);
  useEffect(() => () => { if (previewing) services.voice.cancel(); }, [previewing]);

  if (!supported) return null;
  const dark = tone === 'dark';
  const active = pickVoice(lang, voiceURI || undefined);
  const best = voices[0];
  const ar = prefs.lang === 'ar';
  const noSaudi = ar && !voices.some((v) => isSaudiVoice(v));
  const setVoice = (uri: string) => setPrefs(ar ? { voiceAr: uri } : { voiceEn: uri });

  const preview = () => {
    if (previewing) { services.voice.cancel(); setPreviewing(false); return; }
    setPreviewing(true);
    speak(ar ? SAMPLE.ar : SAMPLE.en, () => setPreviewing(false));
  };

  return (
    <div className="space-y-3">
      <label className="block text-sm">
        <span className={cn('mb-1 block', dark ? 'text-white' : 'font-semibold text-ink')}>{t('صوت المساعد', 'Assistant voice')}</span>
        <select value={voiceURI} onChange={(e) => setVoice(e.target.value)} className="field-input !min-h-11 text-ink">
          <option value="">{best ? t(`تلقائي — ${best.name}`, `Automatic — ${best.name}`) : t('تلقائي', 'Automatic')}</option>
          {voices.map((v) => (
            <option key={v.voiceURI} value={v.voiceURI}>
              {v.name} ({v.lang}){isSaudiVoice(v) ? t(' — سعودي', ' — Saudi') : ''}
            </option>
          ))}
        </select>
      </label>
      {noSaudi && (
        <p role="note" className={cn('rounded-lg px-3 py-2 text-xs', dark ? 'bg-white/10 text-sky' : 'bg-high/10 text-ink')}>
          {voices.length
            ? t('لا يوجد صوت سعودي (ar-SA) مثبت في هذا المتصفح، فسيُستخدم أقرب صوت عربي متاح.', 'No Saudi (ar-SA) voice is installed in this browser; the closest Arabic voice is used.')
            : t('لا يوجد صوت عربي مثبت في هذا المتصفح. جرّب Microsoft Edge (أصوات Hamed وZariyah) أو أضف حزمة الكلام العربية من إعدادات النظام.', 'No Arabic voice is installed in this browser. Try Microsoft Edge (Hamed and Zariyah voices) or add the Arabic speech pack in system settings.')}
        </p>
      )}
      <label className="block text-sm">
        <span className={cn('flex justify-between', !dark && 'font-semibold text-ink')}><span>{t('طبقة الصوت', 'Voice pitch')}</span><span className="num">{prefs.speechPitch.toFixed(2)}</span></span>
        <input type="range" min={0.8} max={1.2} step={0.05} value={prefs.speechPitch} onChange={(e) => setPrefs({ speechPitch: Number(e.target.value) })}
          className={cn('mt-1 w-full', dark ? 'accent-sky' : 'accent-teal-600')} />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant={dark ? 'light' : 'outline'} size="sm" onClick={preview}
          icon={previewing ? <Square className="size-4" aria-hidden /> : <Volume2 className="size-4" aria-hidden />}>
          {previewing ? t('إيقاف التجربة', 'Stop preview') : t('تجربة الصوت', 'Preview voice')}
        </Button>
        {active && <span className={cn('text-xs', dark ? 'text-sky' : 'text-ink-muted')}>{t('الصوت الحالي: ', 'Current voice: ')}<span dir="ltr">{active.name}</span></span>}
      </div>
    </div>
  );
}
