import { Link } from 'react-router-dom';
import { ArrowLeft, MessageSquareText, Mic } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';

/**
 * Customer home — a personal greeting and exactly two ways to reach WASL:
 * the written assistant (/app/assistant) and the voice assistant (/app/voice).
 * These two cards are the only assistant entry points in the customer navigation;
 * cases, notifications, profile and settings live in the top navigation.
 */
export function CustomerHome() {
  const { t } = usePrefs();
  const { user } = useAuth();
  const first = user?.name.trim().split(/\s+/)[0];

  const cards = [
    {
      to: '/app/assistant', icon: MessageSquareText,
      title: t('المساعد الكتابي', 'Written assistant'),
      desc: t('اكتب مشكلتك، وسنساعدك في فهمها ومتابعة حلها.', 'Type your issue, and we’ll help you understand it and follow it through to a resolution.'),
      cta: t('ابدأ الكتابة', 'Start writing'),
    },
    {
      to: '/app/voice', icon: Mic,
      title: t('المساعد الصوتي', 'Voice assistant'),
      desc: t('تحدث عن مشكلتك بصوتك، وسنساعدك في فهمها ومتابعة حلها.', 'Describe your issue by voice, and we’ll help you understand it and follow it through to a resolution.'),
      cta: t('ابدأ التحدث', 'Start speaking'),
    },
  ];

  return (
    <div className="mx-auto max-w-4xl py-2 sm:py-8">
      <header>
        <h1 className="text-2xl font-bold text-navy sm:text-3xl">
          {first ? t(`أهلًا، ${first}`, `Hello, ${first}`) : t('أهلًا', 'Hello')} <span aria-hidden>👋</span>
        </h1>
        <p className="mt-3 text-xl font-semibold text-ink sm:text-2xl">{t('كيف نقدر نخدمك اليوم؟', 'How can we help you today?')}</p>
      </header>

      <section aria-labelledby="contact-h" className="mt-8">
        <h2 id="contact-h" className="text-base font-medium text-ink-muted">{t('اختر طريقة التواصل المناسبة لك:', 'Choose the way that suits you to reach us:')}</h2>
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 sm:gap-5">
          {cards.map(({ to, icon: Icon, title, desc, cta }) => (
            <li key={to}>
              <Link to={to}
                className="group flex h-full min-h-52 flex-col rounded-2xl border border-navy-700 bg-navy p-6 text-white transition-colors hover:border-teal hover:bg-navy-700 sm:p-7">
                <span className="grid size-14 place-items-center rounded-xl bg-teal text-white" aria-hidden><Icon className="size-7" /></span>
                <span className="mt-5 text-xl font-bold">{title}</span>
                <span className="mt-2 leading-relaxed text-sky">{desc}</span>
                <span className="mt-auto flex items-center gap-2 pt-5 text-sm font-semibold text-white">
                  {cta}
                  <ArrowLeft className="size-4 transition-transform ltr:rotate-180 motion-safe:group-hover:-translate-x-1 motion-safe:ltr:group-hover:translate-x-1" aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
