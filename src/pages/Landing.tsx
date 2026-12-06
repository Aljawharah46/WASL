import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, BarChart3, BadgeCheck, Building2, CheckCircle2, ClipboardCheck, Database, FileCheck2, Headphones, Lock,
  MessageSquare, MessagesSquare, Mic, Network, Scale, ShieldCheck, UserRound, X, CircleHelp,
} from 'lucide-react';
import { usePrefs, useAuth, homeFor } from '../app/providers';
import { LinkButton, Badge } from '../components/ui';
import { Symbol } from '../components/brand/Logo';
import waveUrl from '../assets/brand/wasl-wave.png';
import { cn } from '../lib/utils';

function Section({ id, eyebrow, title, sub, children, dark, className }: { id?: string; eyebrow: string; title: string; sub?: string; children: ReactNode; dark?: boolean; className?: string }) {
  return (
    <section id={id} aria-labelledby={id ? `${id}-h` : undefined} className={cn('scroll-mt-24', dark ? 'bg-navy text-white' : '', className)}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-16 md:py-20">
        <p className={cn('eyebrow mb-2', dark && 'text-sky')}>{eyebrow}</p>
        <h2 id={id ? `${id}-h` : undefined} className={cn('text-3xl md:text-4xl font-bold', dark ? 'text-white' : 'text-navy')}>{title}</h2>
        {sub && <p className={cn('mt-3 max-w-3xl text-lg', dark ? 'text-sky' : 'text-ink-muted')}>{sub}</p>}
        <div className="mt-10">{children}</div>
      </div>
    </section>
  );
}

export function Landing() {
  const { t } = usePrefs();
  const { user } = useAuth();
  const startTo = user?.role === 'customer' ? '/app/assistant' : user ? homeFor(user.role) : '/login';
  const Arrow = <ArrowLeft className="size-4 ltr:rotate-180" aria-hidden />;

  const steps = [
    { icon: <MessagesSquare className="size-6" />, title: t('فهم المشكلة', 'Understand the problem'), body: t('مساعد ذكي يحاور العميل كتابيًا أو صوتيًا', 'An assistant talks with the customer by text or voice') },
    { icon: <FileCheck2 className="size-6" />, title: t('المراجعة والاعتماد', 'Review & approval'), body: t('ملخص يراجعه العميل ويعتمده', 'A summary the customer reviews and approves') },
    { icon: <Symbol className="h-7" />, title: t('إنشاء جواز الحالة', 'Create the Case Passport'), body: t('معرّف موحّد وسجل رقمي للحالة', 'A unified ID and digital case record'), hero: true },
    { icon: <Building2 className="size-6" />, title: t('تحديد الجهة المسؤولة', 'Identify the responsible party'), body: t('تحديد الجهة المعنية ومسار الحالة', 'The right organization and case path') },
    { icon: <BarChart3 className="size-6" />, title: t('التوجيه بحسب الأولوية', 'Priority-based routing'), body: t('ترتيب الحالات وتوجيهها مع مهل وتصعيد', 'Ordering and routing with deadlines and escalation') },
    { icon: <CheckCircle2 className="size-6" />, title: t('التنسيق والمتابعة حتى الحل', 'Coordinate until resolved'), body: t('متابعة الحالة حتى الحل والإغلاق', 'Follow-up through resolution and closure') },
  ];

  return (
    <>
      {/* ------------------------------------------------------------ hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 py-12 md:py-20 lg:grid-cols-[1.1fr_1fr]">
          <div className="anim-in">
            <p className="mb-4 flex items-center gap-3 text-sm text-ink-muted">
              <Symbol className="h-8" />
              <span className="border-s border-line ps-3 leading-snug">{t('رمزنا مستوحى من حرف الواو في اللغة العربية، ليعكس معاني الوصل والربط والاستمرارية.', 'Our mark is inspired by the Arabic letter و (waw): connection, linkage and continuity.')}</span>
            </p>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-navy leading-[1.15]">{t('رحلة دعم متكاملة', 'An integrated support journey')}</h1>
            <p className="mt-5 max-w-xl text-lg sm:text-xl leading-relaxed text-ink-muted">
              {t('تربط مقدمي خدمات الاتصالات ومنصات الوساطة، لتنتقل مشكلة العميل بين الجهات والقنوات بكامل تفاصيلها، دون أن يعيد شرحها أو يتابع الجهة المسؤولة بنفسه.',
                'Connecting telecom providers and mediation platforms so a customer’s problem moves between organizations and channels with all its details — without explaining it again or chasing the responsible party.')}
            </p>
            <p className="mt-5 flex items-center gap-3 text-lg font-bold text-teal-600"><span aria-hidden className="h-0.5 w-10 bg-teal" />{t('خلف كل مشكلة رحلة تستحق أن تكتمل.', 'Behind every problem is a journey that deserves to be completed.')}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <LinkButton to={startTo} size="lg" icon={<MessageSquare className="size-5" aria-hidden />}>{t('ابدأ رحلة الدعم', 'Start a support journey')}</LinkButton>
              <LinkButton to="/org/login" size="lg" variant="outline">{t('بوابة الجهات', 'Organization portal')}</LinkButton>
            </div>
            <p className="mt-4 text-sm text-ink-muted">{t('تحدّث كتابةً أو صوتًا — مصمّم ليناسب كبار السن والمكفوفين.', 'Talk by text or voice — designed for elderly and blind users too.')}</p>
          </div>

          {/* visual: artwork + live passport preview */}
          <div className="relative anim-in" aria-hidden>
            <div className="overflow-hidden rounded-[2rem] bg-sky-50">
              <img src={waveUrl} alt="" className="h-72 sm:h-96 w-full object-cover" />
            </div>
            <div className="absolute inset-x-4 -bottom-6 sm:inset-x-10 rounded-2xl bg-navy p-5 text-white shadow-[var(--shadow-raised)]">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-sky">{t('جواز الحالة', 'Case Passport')} · Case Passport</p>
                  <p className="ltr-text text-2xl font-bold num">WSL-24817</p>
                </div>
                <span className="grid size-11 place-items-center rounded-xl bg-white p-1.5"><Symbol className="h-full" /></span>
              </div>
              <ul className="mt-4 space-y-2 border-t border-white/15 pt-3 text-sm">
                <li className="flex items-center gap-2 text-sky"><span className="size-2 rounded-full bg-sky" />{t('مساعد وصل — اعتماد الملخص', 'WASL Assistant — summary approved')}</li>
                <li className="flex items-center gap-2 text-sky"><span className="size-2 rounded-full bg-sky" />{t('منصة الوساطة — استلام الحالة', 'Mediation platform — case received')}</li>
                <li className="flex items-center gap-2 font-bold"><span className="size-2.5 rounded-full bg-white ring-4 ring-teal" />{t('مقدم الخدمة — الإجراء جارٍ', 'Service provider — action in progress')}</li>
              </ul>
            </div>
          </div>
        </div>
        <div className="h-8" />
      </section>

      {/* ------------------------------------------------------- problem */}
      <Section id="problem" eyebrow={t('٠١ — التحدي', '01 — The challenge')} title={t('رحلة العميل اليوم', 'The customer journey today')}
        sub={t('مشكلة واحدة، عدة جهات، وفي كل انتقال يبدأ العميل من الصفر.', 'One problem, several organizations — and at every handover the customer starts from zero.')} className="bg-surface border-y border-line">
        <ol className="grid gap-6 md:grid-cols-4">
          {[
            [t('يتواصل مع مقدم الخدمة', 'Contacts the provider'), t('يشرح المشكلة ويبدأ رحلة الدعم.', 'Explains the problem and starts the journey.'), 1],
            [t('ينتقل إلى منصة الوساطة', 'Moves to a mediation platform'), t('يعيد شرح المشكلة ويقدم تفاصيلها من جديد.', 'Explains it again and resubmits the details.'), 2],
            [t('تعود الحالة إلى مقدم الخدمة', 'Case returns to the provider'), t('تُطلب منه معلومات وتوضيحات سبق تقديمها.', 'Is asked again for information already given.'), 3],
            [t('يتابع بين الجهات بنفسه', 'Chases organizations himself'), t('دون رؤية واضحة لحالة المشكلة أو معرفة الجهة المسؤولة عن حلها.', 'With no visibility of status or who is responsible.'), 0],
          ].map(([title, body, n], i) => (
            <li key={i} className="relative">
              <div className="mb-3 flex h-6 items-center gap-1 text-teal-600" aria-hidden>
                {n ? Array.from({ length: n as number }).map((_, k) => <MessageSquare key={k} className="size-5" />) : <CircleHelp className="size-6 text-navy" />}
              </div>
              <span className={cn('grid size-14 place-items-center rounded-full border-2 text-lg font-bold num', i === 3 ? 'border-navy bg-navy text-white' : 'border-teal/40 text-navy')}>{`0${i + 1}`}</span>
              <h3 className="mt-4 text-lg font-bold text-navy">{title}</h3>
              <p className="mt-1 text-ink-muted">{body}</p>
              {!!n && <p className="sr-only">{t(`عدد مرات شرح المشكلة: ${n}`, `Times the problem was explained: ${n}`)}</p>}
            </li>
          ))}
        </ol>
        <div className="mt-12 grid gap-px overflow-hidden rounded-2xl bg-white/10 md:grid-cols-3">
          {[
            [<UserRound key="a" className="size-7" />, t('العميل', 'Customer'), t('يكرر قصته، ينتظر دون معرفة المسؤول، ويتحمّل عبء المتابعة.', 'Repeats the story, waits without knowing who is responsible, carries the follow-up burden.')],
            [<Headphones key="b" className="size-7" />, t('مقدم الخدمة', 'Service provider'), t('يستقبل حالات ناقصة السياق، فيعيد جمع المعلومات ويطول زمن الحل.', 'Receives cases without context, re-collects information, resolution takes longer.')],
            [<Scale key="c" className="size-7" />, t('منصة الوساطة', 'Mediation platform'), t('تنسّق يدويًا بين الأطراف، دون سجل موحد يوضح مسار الحالة.', 'Coordinates manually, without a unified record of the case path.')],
          ].map(([icon, title, body], i) => (
            <div key={i} className="bg-navy p-6 text-white">
              <span className="text-sky" aria-hidden>{icon}</span>
              <h3 className="mt-3 text-xl font-bold">{title}</h3>
              <p className="mt-2 text-sky">{body}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* ------------------------------------------------------ solution */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 py-16 md:py-20">
        <div className="grid items-center gap-10 lg:grid-cols-[1fr_auto]">
          <div>
            <p className="eyebrow mb-2">{t('٠٣ — الحل', '03 — The solution')}</p>
            <h2 className="text-3xl md:text-4xl font-bold text-navy">{t('وصل', 'WASL')}</h2>
            <p className="mt-4 max-w-2xl text-xl md:text-2xl font-semibold leading-relaxed text-navy">
              {t('منظومة ذكية تدير رحلة الحالة كاملة: من فهم المشكلة، إلى نقلها بين الجهات والقنوات بكامل تفاصيلها، وضمان وضوح المسؤولية حتى الحل.',
                'A smart system that manages the whole case journey: from understanding the problem, to moving it across organizations with full detail, to clear responsibility until resolution.')}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <span className="rounded-full bg-navy px-5 py-2 font-semibold text-white">{t('قصة واحدة', 'One story')}</span>
              <span className="rounded-full bg-teal-600 px-5 py-2 font-semibold text-white">{t('رحلة واحدة', 'One journey')}</span>
              <span className="rounded-full bg-sky px-5 py-2 font-semibold text-navy">{t('مسؤولية واضحة', 'Clear responsibility')}</span>
            </div>
          </div>
          <div className="mx-auto grid size-56 place-items-center rounded-full border border-sky bg-surface sm:size-72" aria-hidden>
            <div className="grid size-44 place-items-center rounded-full bg-canvas sm:size-56"><Symbol className="h-24 sm:h-32" /></div>
          </div>
        </div>
      </section>

      {/* --------------------------------------------------- how it works */}
      <Section id="how" eyebrow={t('٠٤ — آلية العمل', '04 — How it works')} title={t('كيف يعمل وصل؟', 'How does WASL work?')}
        sub={t('من فهم المشكلة، إلى توجيهها ومتابعتها بين الجهات حتى الحل.', 'From understanding the problem to routing and following it up until resolved.')} className="bg-surface border-y border-line">
        <p className="mb-6 hidden text-center text-sm font-semibold text-teal-600 lg:block">{t('سجل الحالة ينتقل معها بين الجهات', 'The case record travels with it across organizations')} — {t('من الخطوة ٣ إلى ٦', 'steps 3 to 6')}</p>
        <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-6">
          {steps.map((s, i) => (
            <li key={i} className="relative text-center">
              {i < steps.length - 1 && <span aria-hidden className={cn('absolute top-9 hidden h-0.5 w-full lg:block start-1/2', i >= 2 ? 'bg-teal' : 'bg-sky')} />}
              <span aria-hidden className={cn('relative z-10 mx-auto grid place-items-center rounded-full',
                s.hero ? 'size-[4.5rem] bg-navy ring-8 ring-sky-50' : i >= 3 ? 'size-[4.5rem] bg-teal-600 text-white ring-8 ring-teal-50' : 'size-[4.5rem] border-2 border-sky bg-surface text-teal-600')}>
                {s.hero ? <span className="grid size-12 place-items-center rounded-full bg-white p-1.5">{s.icon}</span> : s.icon}
              </span>
              <p className="mt-4 text-sm font-bold text-teal-600 num">{`0${i + 1}`}</p>
              <h3 className="mt-1 text-lg font-bold text-navy">{s.title}</h3>
              <p className="mt-1 text-ink-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* ------------------------------------------------- comparison */}
      <Section eyebrow={t('١٢ — الفرق', '12 — The difference')} title={t('وصل مقارنة بمنصات الدعم التقليدية', 'WASL vs traditional support')}>
        <div className="overflow-x-auto rounded-2xl border border-line">
          <table className="w-full min-w-[36rem] text-start">
            <caption className="sr-only">{t('مقارنة بين الدعم التقليدي ووصل', 'Traditional support compared with WASL')}</caption>
            <thead>
              <tr>
                <th scope="col" className="bg-surface p-4 text-start"><span className="sr-only">{t('الجانب', 'Aspect')}</span></th>
                <th scope="col" className="bg-surface p-4 text-start font-bold text-ink-muted">{t('الدعم التقليدي', 'Traditional support')}</th>
                <th scope="col" className="bg-navy p-4 text-start font-bold text-white">{t('وصل', 'WASL')}</th>
              </tr>
            </thead>
            <tbody>
              {[
                [t('فهم المشكلة', 'Understanding'), t('نموذج ثابت يملؤه العميل', 'A fixed form the customer fills'), t('حوار ذكي بأسئلة مخصصة', 'A smart dialogue with tailored questions')],
                [t('توثيق الحالة', 'Documentation'), t('وصف غير مراجَع', 'An unreviewed description'), t('ملخص يعتمده العميل', 'A customer-approved summary')],
                [t('انتقال الحالة', 'Handover'), t('يبدأ العميل من جديد', 'The customer starts over'), t('جواز حالة بمعرّف موحد', 'A Case Passport with one ID')],
                [t('المسؤولية', 'Responsibility'), t('غير واضحة بين الجهات', 'Unclear between organizations'), t('جهة محددة ومهل زمنية', 'A named party and deadlines')],
                [t('التأخير', 'Delays'), t('يتابعه العميل بنفسه', 'Chased by the customer'), t('تصعيد وإعادة إسناد', 'Escalation and reassignment')],
                [t('الرقابة', 'Oversight'), t('رؤية محدودة', 'Limited visibility'), t('لوحة للجهة المنظمة', 'A regulator dashboard')],
              ].map(([a, b, c], i) => (
                <tr key={i} className="border-t border-line">
                  <th scope="row" className="bg-surface p-4 text-start font-bold text-navy">{a}</th>
                  <td className="bg-surface p-4 text-ink-muted"><span className="inline-flex items-center gap-2"><X className="size-4 text-critical" aria-hidden />{b}</span></td>
                  <td className="bg-navy p-4 text-white border-t border-white/10"><span className="inline-flex items-center gap-2"><CheckCircle2 className="size-4 text-sky" aria-hidden />{c}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      {/* ------------------------------------------------------- value */}
      <Section id="value" dark eyebrow={t('١٣ — القيمة', '13 — Value')} title={t('القيمة لكل طرف', 'Value for every party')}
        sub={t('منظومة واحدة. رحلة متصلة. مسؤولية واضحة.', 'One ecosystem. A connected journey. Clear responsibility.')}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [<UserRound key="1" className="size-6" />, t('العميل', 'Customers'), t('يشرح مرة واحدة كتابةً أو صوتًا، ويتابع من مكان واحد، وتصله إشعارات بكل تحديث، ويعرف المسؤول.', 'Explains once by text or voice, tracks from one place, gets notified at every update, and knows who is responsible.')],
            [<Headphones key="2" className="size-6" />, t('مقدمو الخدمة', 'Service providers'), t('حالات مكتملة السياق، توجيه للقسم المناسب، ومهام تنسيق واضحة مع الجهات الأخرى.', 'Cases with full context, routing to the right department, and clear coordination tasks.')],
            [<Scale key="3" className="size-6" />, t('منصات الوساطة', 'Mediation platforms'), t('سجل موحد يوضح مسار الحالة، ونقل موثّق للمسؤولية بدل التنسيق اليدوي.', 'A unified record of the case path and documented handovers instead of manual coordination.')],
            [<ShieldCheck key="4" className="size-6" />, t('الجهة المنظمة', 'The regulator'), t('شفافية أعلى ومتابعة أداء الجهات، مع تصعيد تلقائي عند تجاوز المهل.', 'More transparency and oversight, with automatic escalation on missed deadlines.')],
          ].map(([icon, title, body], i) => (
            <article key={i} className="rounded-2xl bg-white p-6 text-ink">
              <span className="grid size-12 place-items-center rounded-xl bg-sky-50 text-teal-600" aria-hidden>{icon}</span>
              <h3 className="mt-4 text-xl font-bold text-navy">{title}</h3>
              <p className="mt-2 text-ink-muted">{body}</p>
            </article>
          ))}
        </div>
        <p className="mt-8 text-sm text-sky">{t('مؤشرات النجاح المقترحة (تُقاس خلال التطبيق التجريبي بعد قياس خط الأساس): انخفاض تكرار تواصل العميل، ارتفاع دقة التوجيه من أول مرة، تقليل زمن انتقال الحالات، انخفاض الحالات دون مسؤول أو تحديث.',
          'Proposed success indicators (measured during a pilot after a baseline): fewer repeat contacts, higher first-time routing accuracy, shorter handover time, fewer cases without an owner or update.')}</p>
      </Section>

      {/* ------------------------------------------------------- trust */}
      <Section id="trust" eyebrow={t('١٤ — الاستدامة والخصوصية', '14 — Sustainability & privacy')} title={t('طبقة تنسيق، لا بديل عن أنظمتكم', 'A coordination layer — not a replacement')}>
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="card p-6">
            <div className="mx-auto max-w-md text-center">
              <div className="rounded-2xl bg-navy p-4 text-white">
                <ShieldCheck className="mx-auto size-6 text-sky" aria-hidden />
                <p className="mt-1 font-bold">{t('جهة الإشراف المقترحة', 'Proposed supervisory authority')}</p>
                <p className="text-sm text-sky">{t('معايير المشاركة · متابعة الأداء · ضوابط تبادل المعلومات', 'Participation standards · performance follow-up · data-sharing controls')}</p>
              </div>
              <div className="mx-auto my-3 h-6 w-px border-s-2 border-dashed border-teal" aria-hidden />
              <div className="mx-auto grid size-28 place-items-center rounded-full border-2 border-teal bg-surface">
                <div><Symbol className="mx-auto h-9" /><p className="text-sm font-bold text-navy">{t('حلقة التنسيق', 'Coordination ring')}</p></div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2">
                {['أ', 'ب', 'ج'].map((x, i) => (
                  <div key={x} className="rounded-xl border border-line bg-canvas p-3">
                    <Database className="mx-auto size-5 text-navy" aria-hidden />
                    <p className="mt-1 text-sm font-bold text-navy">{t(`الشركة (${x})`, `Company (${'ABC'[i]})`)}</p>
                    <p className="flex items-center justify-center gap-1 text-xs text-ink-muted"><Lock className="size-3" aria-hidden />{t('بيانات مستقلة', 'Independent data')}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <ul className="space-y-3">
            {[
              [<Database key="1" className="size-5" />, t('كل جهة تحتفظ بأنظمتها وقواعد بياناتها المستقلة.', 'Each organization keeps its own independent systems and databases.')],
              [<Network key="2" className="size-5" />, t('تُشارك بيانات الحالة فقط — وفق صلاحيات محددة.', 'Only case data is shared — according to defined permissions.')],
              [<Lock key="3" className="size-5" />, t('لا وصول لقواعد بيانات الشركات الأخرى.', 'No access to other companies’ databases.')],
              [<BadgeCheck key="4" className="size-5" />, t('واجهات وإجراءات مخصصة لكل دور.', 'Role-specific views and actions.')],
              [<ClipboardCheck key="5" className="size-5" />, t('سجل أحداث واضح وغير قابل للتعديل لكل حالة.', 'A clear, append-only event history for every case.')],
            ].map(([icon, text], i) => (
              <li key={i} className="card flex items-center gap-3 p-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-600" aria-hidden>{icon}</span>
                <span className="font-semibold text-ink">{text}</span>
              </li>
            ))}
            <li className="text-sm text-ink-muted">{t('هذا نموذج أولي: صلاحيات الواجهة للعرض فقط وليست أمانًا بمستوى الإنتاج، ولا يتضمن بيانات شخصية حقيقية.', 'Prototype: front-end role restrictions are for demonstration only — not production-grade security — and no real personal data is used.')}</li>
          </ul>
        </div>
      </Section>

      {/* ---------------------------------------------------------- CTA */}
      <section className="bg-surface border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:px-6 py-14 md:flex-row md:items-center">
          <div>
            <h2 className="text-2xl md:text-3xl font-bold text-navy">{t('لديك مشكلة في خدمة اتصالات؟', 'Having a problem with a telecom service?')}</h2>
            <p className="mt-2 text-lg text-ink-muted">{t('اشرحها مرة واحدة فقط — ووصل يتابعها حتى الحل.', 'Explain it once — WASL follows it until it’s resolved.')}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <LinkButton to={startTo} size="lg" icon={<MessageSquare className="size-5" aria-hidden />}>{t('تحدّث مع مساعد وصل', 'Talk to the WASL Assistant')}</LinkButton>
            <LinkButton to={user?.role === 'customer' ? '/app/voice' : '/login'} size="lg" variant="outline" icon={<Mic className="size-5" aria-hidden />}>{t('المساعد الصوتي', 'Voice assistant')}</LinkButton>
          </div>
        </div>
        <div className="mx-auto max-w-7xl px-4 sm:px-6 pb-10 flex flex-wrap items-center gap-3 text-sm text-ink-muted">
          <Badge tone="neutral">{t('هل أنت جهة؟', 'Are you an organization?')}</Badge>
          <Link to="/org/login" className="font-semibold text-teal-600 underline-offset-4 hover:underline inline-flex items-center gap-1">{t('دخول مقدمي الخدمة ومنصات الوساطة', 'Providers & mediation sign-in')}{Arrow}</Link>
          <Link to="/regulator/login" className="font-semibold text-teal-600 underline-offset-4 hover:underline inline-flex items-center gap-1">{t('وصول الجهة المنظمة', 'Regulator access')}{Arrow}</Link>
        </div>
      </section>
    </>
  );
}
