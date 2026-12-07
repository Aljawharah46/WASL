import { PersonStanding, UserRound, Wifi } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { Card, CardHeader, KeyVal, PageHeader } from '../../components/ui';
import { Toggle } from '../../layouts/Layouts';
import { VoiceSettings } from '../../components/voice/VoiceSettings';
import { REGIONS } from '../../lib/labels';
import { services } from '../../services';
import { cn } from '../../lib/utils';

export function CustomerProfile() {
  const { t, l } = usePrefs();
  const { user } = useAuth();
  if (!user) return null;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t('الملف الشخصي', 'Profile')} sub={t('بيانات عرض خيالية.', 'Fictional demo data.')} />
        <Card>
          <CardHeader title={t('الملف الشخصي', 'Profile')} icon={<UserRound className="size-5" />} />
          <dl className="grid gap-4 px-5 pb-5">
            <KeyVal k={t('الاسم', 'Name')} v={user.name} />
            <KeyVal k={t('البريد الإلكتروني', 'Email')} v={<span className="ltr-text">{user.email}</span>} />
            <KeyVal k={t('الجوال', 'Mobile')} v={<span className="ltr-text num">{user.phoneMasked}</span>} />
            <KeyVal k={t('المدينة', 'City')} v={user.region ? l(REGIONS[user.region]) : '—'} />
          </dl>
          <div className="border-t border-line px-5 py-4">
            <p className="mb-2 flex items-center gap-2 text-sm font-bold text-navy"><Wifi className="size-4" aria-hidden />{t('خدماتي المسجلة', 'My registered services')}</p>
            {user.services?.length ? (
              <ul className="space-y-1.5 text-sm">{user.services.map((s, i) => <li key={i} className="rounded-lg bg-canvas px-3 py-2">{l(s.label)}</li>)}</ul>
            ) : <p className="text-sm text-ink-muted">{t('لا توجد خدمات مسجلة. سيسألك المساعد عن مقدم الخدمة عند الحاجة.', 'No registered services. The assistant will ask for your provider when needed.')}</p>}
          </div>
        </Card>
    </div>
  );
}

export function CustomerSettings() {
  const { t, prefs, setPrefs } = usePrefs();
  const { user } = useAuth();
  if (!user) return null;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t('الإعدادات', 'Settings')} sub={t('التفضيلات تُحفظ على هذا الجهاز.', 'Preferences are saved on this device.')} />
        <Card>
          <CardHeader title={t('إمكانية الوصول', 'Accessibility')} icon={<PersonStanding className="size-5" />} sub={t('تُطبَّق فورًا على جميع الصفحات', 'Applied instantly on every page')} />
          <div className="space-y-4 px-5 pb-5">
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">{t('حجم النص', 'Text size')}</legend>
              <div className="grid grid-cols-3 gap-2">
                {([100, 125, 150] as const).map((s, i) => (
                  <label key={s} className={cn('flex min-h-12 cursor-pointer items-center justify-center rounded-xl border-2 font-bold', prefs.textScale === s ? 'border-navy bg-navy text-white' : 'border-line')}>
                    <input type="radio" name="ts" className="sr-only" checked={prefs.textScale === s} onChange={() => setPrefs({ textScale: s })} />
                    <span style={{ fontSize: `${0.95 + i * 0.15}rem` }}>{t(['عادي', 'كبير', 'أكبر'][i], ['Default', 'Large', 'Larger'][i])}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <Toggle label={t('تباين عالٍ', 'High contrast')} hint={t('ألوان أغمق وحدود أوضح', 'Darker colors and clearer borders')} checked={prefs.contrast !== 'off'} onChange={(v) => setPrefs({ contrast: v ? 'light' : 'off' })} />
            <Toggle label={t('تقليل الحركة', 'Reduce motion')} hint={t('إيقاف الحركات غير الضرورية', 'Stop non-essential animation')} checked={prefs.reduceMotion} onChange={(v) => setPrefs({ reduceMotion: v })} />
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">{t('اللغة', 'Language')}</legend>
              <div className="grid grid-cols-2 gap-2">
                {(['ar', 'en'] as const).map((lg) => (
                  <label key={lg} className={cn('flex min-h-12 cursor-pointer items-center justify-center rounded-xl border-2 font-bold', prefs.lang === lg ? 'border-navy bg-navy text-white' : 'border-line')}>
                    <input type="radio" name="lang" className="sr-only" checked={prefs.lang === lg} onChange={() => setPrefs({ lang: lg })} />
                    <span lang={lg}>{lg === 'ar' ? 'العربية' : 'English'}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="block text-sm font-semibold">
              <span className="flex justify-between"><span>{t('سرعة القراءة الصوتية', 'Voice reading speed')}</span><span className="num">{prefs.speechRate.toFixed(2)}×</span></span>
              <input type="range" min={0.6} max={1.4} step={0.05} value={prefs.speechRate} onChange={(e) => setPrefs({ speechRate: Number(e.target.value) })} className="mt-2 w-full accent-teal-600" />
            </label>
            <VoiceSettings />
            <ul className="space-y-1 rounded-xl bg-canvas p-3 text-sm">
              <li>{t('التعرّف على الكلام في هذا المتصفح: ', 'Speech recognition in this browser: ')}<strong>{services.voice.recognitionSupported() ? t('مدعوم', 'supported') : t('غير مدعوم', 'not supported')}</strong></li>
              <li>{t('القراءة الصوتية في هذا المتصفح: ', 'Text-to-speech in this browser: ')}<strong>{services.voice.synthesisSupported() ? t('مدعومة', 'supported') : t('غير مدعومة', 'not supported')}</strong></li>
            </ul>
          </div>
        </Card>
    </div>
  );
}
