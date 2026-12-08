import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, MessageSquareText } from 'lucide-react';
import { usePrefs } from '../app/providers';
import { useHomeUi } from './home/HomeShell';
import { CentralIcon, ShieldCheckIcon, SparkleIcon } from './home/HomeIcons';
import { cn } from '../lib/utils';
import { Hint, HINTS } from '../components/a11y/Hint';

/**
 * WASL homepage — follows the my.gov.sa section order with WASL's identity:
 * hero → three pillar cards → two blended photo bands → feedback (header/footer in HomeShell).
 */
export function Landing() {
  return (
    <>
      <Hero />
      <Pillars />
      <div className="h-14 md:h-20" aria-hidden />
      <BlendBand
        photo="/images/riyadh.jpg" photoSide="end" color="#053350" rgb="5 51 80" labelClass="text-brand-lteal"
        label={['تكامل رقمي', 'Digital integration']}
        title={['جهات متعددة، منظومة واحدة', 'Many organizations, one system']}
        text={['ربط مقدمي خدمات الاتصالات ومنصات الوساطة لتعزيز التكامل بين الجهات وضمان وضوح المسؤولية واستمرارية الحلول.', 'Connecting telecom service providers and mediation platforms to strengthen integration, keep responsibility clear and see every solution through.']}
        link={{ to: '/entities', label: ['تعرّف على الجهات المشاركة', 'Meet the participating organizations'] }}
      />
      <BlendBand
        photo="/images/customer.jpg" photoSide="start" color="#278797" rgb="39 135 151" labelClass="text-brand-mist"
        label={['تجربة رقمية متكاملة', 'An integrated digital experience']}
        title={['قصتك تُروى مرة واحدة', 'Tell your story once']}
        text={['رحلة دعم موحدة تنتقل فيها مشكلتك بين الجهات بكامل تفاصيلها، دون الحاجة إلى إعادة الشرح أو متابعة المسؤول عنها.', 'One support journey in which your problem moves between organizations with every detail, without explaining it again or chasing who is responsible.']}
        link={{ to: '/journey', label: ['تعرّف على رحلة الدعم', 'Explore the support journey'] }}
      />
      <Feedback />
    </>
  );
}

/* ------------------------------------------------------------------ hero */
function Hero() {
  const { t } = usePrefs();
  const [src, setSrc] = useState('/images/riyadh.jpg');
  const btn = 'flex min-h-14 w-full flex-1 items-center justify-center gap-2.5 rounded-lg bg-white px-3 text-base font-medium text-ink transition-colors hover:bg-brand-mist sm:gap-4 sm:px-6 sm:text-lg md:gap-3 md:px-4';
  const arrow = <ArrowLeft className="size-6 shrink-0 ltr:rotate-180" aria-hidden />;
  return (
    <section aria-labelledby="hero-title" className="relative isolate overflow-hidden bg-brand-navy">
      <img src={src} alt="" aria-hidden onError={() => setSrc('')}
        className={cn('absolute inset-0 -z-20 size-full object-cover', !src && 'hidden')} />
      <div className="absolute inset-0 -z-10 bg-brand-navy/90" aria-hidden />
      <div className="mx-auto max-w-5xl px-5 pb-36 pt-20 text-center md:pb-44 md:pt-28">
        <h1 id="hero-title" className="type-hero font-bold text-brand-lteal">{t('منظومة رقمية متكاملة', 'An Integrated Digital Ecosystem')}</h1>
        <p className="mx-auto mt-5 max-w-3xl text-lg leading-[1.7] text-white md:text-xl md:leading-[1.7]">
          {t('منظومة ذكية تربط مقدمي خدمات الاتصالات ومنصات الوساطة، لتسهيل متابعة حالات العملاء وتبادل المعلومات بين الجهات، حيث تروي قصتك مرة واحدة وتنتقل تفاصيلها بين الجهات المعنية حتى الوصول إلى الحل.',
            'An intelligent ecosystem connecting telecommunications service providers and intermediary platforms to simplify customer case tracking and information sharing. Tell your story once, and its details travel between the relevant entities until a resolution is reached.')}
        </p>
        {/* three portals: one row of equal buttons on desktop, two + one on tablets, stacked full width on phones (long names) */}
        <ul className="mx-auto mt-10 grid max-w-5xl grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 md:grid-cols-3">
          <li className="flex"><Hint block hint={HINTS.individuals}><Link to="/individuals" className={btn}>{t('بوابة الأفراد', 'Individuals Portal')}{arrow}</Link></Hint></li>
          <li className="flex"><Hint block hint={HINTS.entities}><Link to="/entities-portal" className={btn}>{t('بوابة مقدمي الخدمة والمنصات', 'Providers & Platforms Portal')}{arrow}</Link></Hint></li>
          <li className="flex sm:col-span-2 md:col-span-1">
            <Hint block hint={HINTS.government}><Link to="/government" className={btn}>{t('بوابة المؤسسات والجهات الحكومية', 'Enterprise & Government Portal')}{arrow}</Link></Hint>
          </li>
        </ul>
      </div>
    </section>
  );
}

/* --------------------------------------------------------------- pillars */
export function IconCard({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <li className="home-card flex flex-col items-center px-6 py-10 text-center md:px-8">
      {icon}
      <h3 className="type-section mt-6 font-bold text-brand-navy">{title}</h3>
      <p className="mt-3 text-base leading-[1.7] text-brand-slate md:text-lg">{text}</p>
    </li>
  );
}

function Pillars() {
  const { t } = usePrefs();
  return (
    <section id="about" aria-label={t('عن وصل', 'About WASL')} className="relative z-10 mx-auto -mt-20 max-w-6xl scroll-mt-28 px-4 md:-mt-24">
      <ul className="grid gap-5 md:grid-cols-3 md:gap-6">
        <IconCard icon={<SparkleIcon />} title={t('ذكية', 'Smart')}
          text={t('تفهم مشكلتك بكلماتك وتتاكد منها معك ثم توجهها للجهة المناسبة وترتب اولويتها حسب الحاجة', 'It understands your problem in your own words, confirms it with you, then routes it to the right organization and prioritizes it by need')} />
        <IconCard icon={<ShieldCheckIcon />} title={t('موثوقة', 'Trusted')}
          text={t('تحفظ بياناتك فلا تنتقل بين الجهات الا الحالة نفسها، مع دور مقترح للجهة المنظمة في متابعة الالتزام والتصعيد', 'It protects your data — only the case itself moves between organizations — with a proposed role for the regulator in monitoring compliance and escalations')} />
        <IconCard icon={<CentralIcon />} title={t('مركزية', 'Central')}
          text={t('نقطة دخول واحدة لكل خدمات الاتصالات ترفع منها حالتك وتتابعها من اي مكان وفي اي وقت', 'One entry point for all telecom services — raise your case and follow it from anywhere, at any time')} />
      </ul>
    </section>
  );
}

/* ---------------------------------------------------- blended photo bands */
type Pair = [string, string];
function BlendBand({ photo, photoSide, color, rgb, label, labelClass, title, text, link }: {
  photo: string; photoSide: 'start' | 'end'; color: string; rgb: string; labelClass: string;
  label: Pair; title: Pair; text: Pair; link: { to: string; label: Pair };
}) {
  const { t } = usePrefs();
  const vars = { '--c': color, '--c75': `rgb(${rgb} / 0.78)`, '--c6': `rgb(${rgb} / 0.6)`, '--c3': `rgb(${rgb} / 0.32)` } as CSSProperties;
  return (
    <section className="blend group relative isolate overflow-hidden text-white md:h-[520px]" data-photo={photoSide} style={vars}
      aria-labelledby={`band-${link.to.slice(1)}`}>
      <div className="blend-photo -z-20" style={{ backgroundImage: `url('${photo}')` }} aria-hidden />
      <div className="blend-shade -z-10" aria-hidden />
      <div className={cn('mx-auto flex h-full min-h-[460px] max-w-7xl items-center px-5 py-14 sm:px-8', photoSide === 'end' ? 'justify-start' : 'justify-end')}>
        <div className="w-[64%] md:w-[42%]">
          <p className={cn('text-lg font-semibold md:text-xl', labelClass)}>{t(...label)}</p>
          <h2 id={`band-${link.to.slice(1)}`} className="type-section mt-3 font-bold">{t(...title)}</h2>
          <p className="mt-4 text-base leading-[1.7] text-white md:text-lg">{t(...text)}</p>
          <Link to={link.to} className="blend-link mt-6 inline-flex min-h-11 items-center gap-2 text-lg font-semibold hover:underline md:text-xl">
            {t(...link.label)}<ArrowLeft className="blend-arrow size-5 shrink-0 ltr:rotate-180" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------- feedback */
const LIKE_BASE = 782;
const LIKE_KEY = 'wasl.home.likes';
const VOTE_KEY = 'wasl.home.voted';
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

function Feedback() {
  const { t } = usePrefs();
  const ui = useHomeUi();
  const [likes, setLikes] = useState(() => LIKE_BASE + (Number(read(LIKE_KEY)) || 0));
  const [voted, setVoted] = useState(() => read(VOTE_KEY));
  const vote = (v: 'yes' | 'no') => {
    if (v === 'yes') {
      const extra = (Number(read(LIKE_KEY)) || 0) + 1;
      write(LIKE_KEY, String(extra));
      setLikes(LIKE_BASE + extra);
    }
    write(VOTE_KEY, v);
    setVoted(v);
  };
  const d = new Date();
  const today = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  const tealBtn = 'inline-flex min-h-12 items-center justify-center rounded-lg bg-brand-teal px-8 text-base font-medium text-white transition-colors hover:bg-brand-navy disabled:opacity-60';
  return (
    <section id="feedback" aria-label={t('التعليقات والاقتراحات', 'Comments and suggestions')} className="mx-auto max-w-6xl scroll-mt-28 px-4 pb-10 pt-14">
      <div className="home-card p-6 md:p-8">
        <span className="grid size-20 place-items-center rounded-full bg-brand-mist text-brand-teal" aria-hidden><MessageSquareText className="size-10" strokeWidth={1.8} /></span>
        <h2 className="type-section mt-5 font-bold text-brand-teal">{t('التعليقات والاقتراحات', 'Comments and suggestions')}</h2>
        <p className="mt-3 text-lg text-ink">{t('لأي استفسارات أو ملاحظات، يرجى ملء المعلومات المطلوبة.', 'For any questions or comments, please fill in the required information.')}</p>
        <button type="button" onClick={ui.openFeedback} className={cn(tealBtn, 'mt-6')}>{t('اضافة تعليق', 'Add a comment')}</button>
      </div>

      <div className="home-card mt-6 p-6 md:p-8">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
          <h2 id="useful-q" className="text-xl font-medium text-ink">{t('هل كانت هذه الصفحة مفيدة؟', 'Was this page helpful?')}</h2>
          {voted ? (
            <p role="status" className="font-semibold text-brand-teal">{t('شكرًا لك على تقييمك', 'Thank you for your feedback')}</p>
          ) : (
            <div className="flex flex-wrap gap-4" role="group" aria-labelledby="useful-q">
              <button type="button" onClick={() => vote('yes')} className={cn(tealBtn, 'min-w-32')}>{t('نعم', 'Yes')}</button>
              <button type="button" onClick={() => vote('no')} className={cn(tealBtn, 'min-w-32')}>{t('لا', 'No')}</button>
            </div>
          )}
        </div>
        <p className="mt-5 text-lg text-brand-slate" aria-live="polite">
          <span className="num">{likes}</span> {t('من الزوّار للموقع أعجبهم محتوى هذه الصفحة', 'site visitors liked the content of this page')}
        </p>
      </div>

      <p className="mt-10 text-lg text-brand-slate">{t('تاريخ آخر تحديث لمحتوى الصفحة :', 'Page content last updated:')} <span className="num" dir="ltr">{today}</span></p>
    </section>
  );
}
