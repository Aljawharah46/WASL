/**
 * /demo — QR-ready entry page for the FICTIONAL demo (noindex). Each link opens an isolated demo
 * session for one fixed demo role in this browser tab; nothing here signs anyone in to the normal
 * prototype. Links are full page loads on purpose: demo mode is decided once per page load.
 */
import { ArrowLeft, ExternalLink, FlaskConical, ShieldAlert } from 'lucide-react';
import { usePrefs } from '../../app/providers';
import { DEMO_DIRECTORY, demoHref } from '../../demo/directory';
import { IS_DEMO, exitDemo } from '../../demo/demoMode';

export function DemoLanding() {
  const { t, prefs } = usePrefs();
  const lang = prefs.lang;
  const groups = DEMO_DIRECTORY.filter((g) => g.role);
  const general = DEMO_DIRECTORY.find((g) => g.id === 'general')!;
  return (
    <>
      <div className="bg-brand-navy px-5 py-12 text-center md:py-16">
        <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-white"><FlaskConical className="size-4" aria-hidden />{t('عرض تجريبي', 'Demo')}</p>
        <h1 className="type-hero font-bold text-brand-lteal">{t('جرّب وصل', 'Try WASL')}</h1>
        <p className="mx-auto mt-3 max-w-2xl text-lg text-white">{t('اختر الدور الذي تريد مشاهدته. يُفتح كل دور بحساب تجريبي خيالي جاهز، دون تسجيل دخول.', 'Pick the role you want to see. Each role opens a ready, fictional demo account — no sign-in needed.')}</p>
      </div>

      <section className="mx-auto max-w-6xl space-y-8 px-4 py-10 md:py-14" aria-label={t('أدوار العرض التجريبي', 'Demo roles')}>
        <p className="home-card flex items-start gap-3 p-5 text-brand-navy" role="note">
          <ShieldAlert className="mt-0.5 size-6 shrink-0 text-brand-teal" aria-hidden />
          <span>
            <b>{t('نموذج أولي خيالي — وليس منصة حكومية رسمية.', 'A fictional prototype — not an official government platform.')}</b>{' '}
            {t('جميع الأسماء والجهات والحالات والأرقام وهمية لأغراض العرض. تُحفظ بيانات العرض في هذه النافذة فقط وتُحذف عند إغلاقها أو عند الخروج من العرض، ولا تمسّ أي بيانات أخرى.',
              'All names, organizations, cases and figures are invented for the demo. Demo data stays in this browser tab only and is removed when the tab is closed or you exit the demo; nothing else is touched.')}
          </span>
        </p>

        <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {groups.map((g) => {
            const main = g.links[0];
            return (
              <li key={g.id} className="home-card flex flex-col p-5">
                <h2 className="text-xl font-bold text-brand-navy">{t(g.ar, g.en)}</h2>
                <p className="mt-1 text-sm text-ink-muted">{t(`حساب تجريبي جاهز · صفحات للتسجيل: ${g.links.length}`, `Ready demo account · pages to record: ${g.links.length}`)}</p>
                <a href={demoHref(main, lang)} className="mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand-navy px-4 font-bold text-white hover:opacity-90">
                  {t(`ابدأ: ${main.ar}`, `Start: ${main.en}`)}<ArrowLeft className="size-5 ltr:rotate-180" aria-hidden />
                </a>
                <details className="mt-3 text-sm">
                  <summary className="min-h-11 cursor-pointer py-2 font-semibold text-brand-teal">{t(`كل الصفحات (${g.links.length})`, `All pages (${g.links.length})`)}</summary>
                  <ul className="mt-1 space-y-1">
                    {g.links.map((l, i) => (
                      <li key={i}><a href={demoHref(l, lang)} className="inline-flex min-h-9 items-center gap-1.5 text-brand-navy underline-offset-4 hover:underline">
                        <ExternalLink className="size-3.5 shrink-0" aria-hidden />{t(l.ar, l.en)}</a></li>
                    ))}
                  </ul>
                </details>
              </li>
            );
          })}
        </ul>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-ink-muted">
          {general.links.filter((l) => l.path !== '/demo').map((l, i) => (
            <a key={i} href={demoHref(l, lang)} className="font-semibold text-brand-teal underline-offset-4 hover:underline">{t(l.ar, l.en)}</a>
          ))}
          <span>{t('للخروج من العرض في أي وقت: زر «خروج من العرض» في الشريط العلوي.', 'To leave the demo at any time: “Exit demo” in the top bar.')}</span>
          {IS_DEMO && <button type="button" onClick={exitDemo} className="min-h-11 font-semibold text-critical underline-offset-4 hover:underline">{t('خروج من العرض الآن', 'Exit demo now')}</button>}
        </div>
      </section>
    </>
  );
}
