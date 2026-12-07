import { ShieldCheck } from 'lucide-react';
import { usePrefs } from '../../app/providers';
import { IconCard } from '../Landing';
import { InstitutionIcon, LinkNodesIcon, TowerIcon } from './HomeIcons';

function PageTitle({ children }: { children: string }) {
  return (
    <div className="bg-brand-navy px-5 py-14 text-center md:py-20">
      <h1 className="type-hero font-bold text-brand-lteal">{children}</h1>
    </div>
  );
}

/* --------------------------------------------------------------- entities */
export function EntitiesPage() {
  const { t } = usePrefs();
  return (
    <>
      <PageTitle>{t('الجهات المشاركة في وصل', 'Participating organizations in WASL')}</PageTitle>
      <section className="mx-auto max-w-6xl px-4 py-12 md:py-16" aria-label={t('الجهات المشاركة', 'Participating organizations')}>
        <ul className="grid gap-5 md:grid-cols-3 md:gap-6">
          <IconCard icon={<TowerIcon />} title={t('مقدمو خدمات الاتصالات', 'Telecom service providers')}
            text={t('يستلمون الحالات الخاصة بالشبكة والخدمة ويعالجونها ضمن مهلة محددة', 'They receive network and service cases and resolve them within a set deadline')} />
          <IconCard icon={<LinkNodesIcon />} title={t('منصات الوساطة', 'Mediation platforms')}
            text={t('تستلم الحالات الخاصة بالباقات والفواتير وتتابعها مع مقدم الخدمة دون ضياع للتفاصيل', 'They receive plan and billing cases and follow them up with the provider without losing any details')} />
          <IconCard icon={<InstitutionIcon />} title={t('هيئة الاتصالات والفضاء والتقنية', 'Communications, Space & Technology Commission')}
            text={t('دور مقترح: متابعة اداء الجهات والتدخل عند تجاوز مهلة الاستلام او مهلة الحل', 'Proposed role: monitoring organizations’ performance and stepping in when acceptance or resolution deadlines are missed')} />
        </ul>
        <p className="home-card mt-8 flex items-start gap-3 p-5 text-lg text-brand-navy md:items-center md:p-6">
          <ShieldCheck className="mt-0.5 size-7 shrink-0 text-brand-teal md:mt-0" aria-hidden />
          {t('الجهات لا تتشارك البيانات فيما بينها وكل جهة ترى جواز الحالة الخاص بها فقط', 'Organizations do not share data with each other — each one sees only its own Case Passport')}
        </p>
      </section>
    </>
  );
}

/* ---------------------------------------------------------------- journey */
const STEPS: [string, string, string][] = [
  ['١', 'تشرح مشكلتك بالكتابة او الصوت', 'You explain your problem by text or voice'],
  ['٢', 'وصل يلخصها ويسالك: تقصد كذا؟', 'WASL summarizes it and asks: is this what you mean?'],
  ['٣', 'يصدر جواز الحالة برقم مثل WSL-24817', 'A Case Passport is issued with a number like WSL-24817'],
  ['٤', 'توجه الحالة للجهة المناسبة تلقائيا', 'The case is routed to the right organization automatically'],
  ['٥', 'تتابع اين وصلت حالتك ومن يتولاها', 'You follow where your case is and who is handling it'],
  ['٦', 'تغلق الحالة بعد الحل وتقيم التجربة', 'The case is closed once resolved and you rate the experience'],
];

export function JourneyPage() {
  const { t, prefs } = usePrefs();
  return (
    <>
      <PageTitle>{t('رحلة الدعم في وصل', 'The WASL support journey')}</PageTitle>
      <section className="mx-auto max-w-6xl px-4 py-12 md:py-16" aria-label={t('خطوات رحلة الدعم', 'Support journey steps')}>
        <div className="home-card px-5 py-8 md:px-8 md:py-12">
          <ol className="relative grid gap-8 md:grid-cols-6 md:gap-4">
            {/* connector: vertical on mobile, horizontal on desktop */}
            <span className="absolute bottom-7 start-7 top-7 w-0.5 -translate-x-1/2 bg-brand-border rtl:translate-x-1/2 md:hidden" aria-hidden />
            <span className="absolute inset-x-[8.33%] top-7 hidden h-0.5 bg-brand-border md:block" aria-hidden />
            {STEPS.map(([n, ar, en], i) => (
              <li key={n} className="relative flex items-center gap-4 md:flex-col md:items-center md:gap-4 md:text-center">
                <span className="relative z-10 grid size-14 shrink-0 place-items-center rounded-full bg-brand-navy text-2xl font-bold text-white ring-8 ring-white" aria-hidden>
                  {prefs.lang === 'ar' ? n : i + 1}
                </span>
                <span className="text-lg font-semibold leading-relaxed text-brand-navy">
                  <span className="sr-only">{t(`الخطوة ${n}: `, `Step ${i + 1}: `)}</span>
                  {t(ar, en).split(/(WSL-\d+)/).map((part, k) => (k % 2 ? <bdi key={k} dir="ltr" className="whitespace-nowrap">{part}</bdi> : part))}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}
