import { createContext, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ChevronLeft, PersonStanding, Ear, Eye, Menu, MessageCircleMore, Search, Send, UserRound, X, ZoomIn, ZoomOut,
} from 'lucide-react';
import { homeFor, useAuth, usePrefs } from '../../app/providers';
import { services } from '../../services';
import { Alert, Button, Field, Modal, TextArea } from '../../components/ui';
import { LangToggle, SkipLink } from '../../layouts/Layouts';
import { useA11yUi } from '../../components/a11y/AccessibilityPanel';
import { cn } from '../../lib/utils';
import logoUrl from '../../assets/brand/wasl-logo.png';
import symbolUrl from '../../assets/brand/wasl-symbol.png';

/* ------------------------------------------------------------------ context */
interface HomeUi {
  openChat: () => void;
  openA11y: () => void;
  openFeedback: () => void;
}
const HomeCtx = createContext<HomeUi | null>(null);
export const useHomeUi = () => useContext(HomeCtx)!;

const SIZES = [100, 110, 125, 150, 175] as const;

/* ----------------------------------------------------------------- shell */
export function HomeShell() {
  const { pathname, hash } = useLocation();
  const [chat, setChat] = useState(false);
  const [feedback, setFeedback] = useState(false);
  const a11yUi = useA11yUi();

  // scroll to #anchor (SPA) or to top on page change; stop reading on navigation
  useEffect(() => {
    if (hash) { requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })); return; }
    window.scrollTo({ top: 0 });
  }, [pathname, hash]); // eslint-disable-line react-hooks/exhaustive-deps

  const ui = useMemo<HomeUi>(() => ({
    openChat: () => setChat(true),
    openA11y: () => { setChat(false); a11yUi.openPanel(); },
    openFeedback: () => setFeedback(true),
  }), [a11yUi]);

  return (
    <HomeCtx.Provider value={ui}>
      <div className="flex min-h-dvh flex-col bg-brand-bg text-brand-navy">
        <SkipLink />
        <HomeHeader />
        <main id="main" className="flex-1" tabIndex={-1}><Outlet /></main>
        <HomeFooter />
        <HelpButton chatOpen={chat} setChat={setChat} />
        <FeedbackModal open={feedback} onClose={() => setFeedback(false)} />
      </div>
    </HomeCtx.Provider>
  );
}

/* ---------------------------------------------------------------- header */
const iconBtn = 'grid size-11 place-items-center rounded-lg text-brand-navy hover:bg-brand-bg';
/** Header controls use px so the fixed-height header row still fits at the largest accessibility text sizes. */
const hdrBtn = 'grid size-[44px] place-items-center rounded-lg text-brand-navy hover:bg-brand-bg';

function HomeHeader() {
  const { t } = usePrefs();
  const { user } = useAuth();
  const [drawer, setDrawer] = useState(false);
  const [search, setSearch] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-brand-border bg-white">
      <div className="relative mx-auto h-[72px] max-w-7xl md:h-[80px]">
        {/* Language switch (shared LangToggle): PHYSICAL left edge in both languages (left/pl, never start/end),
            so it never jumps when the page flips direction. The row below reserves its slot. */}
        <div dir="ltr" className="hdr-lang absolute left-2 top-1/2 flex w-[104px] -translate-y-1/2 justify-start sm:left-6"><LangToggle /></div>
        <div className="flex h-full items-center justify-between pl-[116px] pr-2 sm:pl-[140px] sm:pr-6">
          {/* start side — right in Arabic, left in English: menu + logo */}
          <div className="flex items-center gap-0.5 sm:gap-3">
            <button type="button" className={hdrBtn} aria-label={t('فتح القائمة', 'Open menu')} aria-expanded={drawer} aria-controls="home-drawer" onClick={() => setDrawer(true)}>
              <Menu className="size-[32px]" strokeWidth={1.8} aria-hidden />
            </button>
            <Link to="/" aria-label={t('وصل — الصفحة الرئيسية', 'WASL — home')}>
              <img src={logoUrl} alt={t('وصل', 'WASL')} data-a11y-keep className="h-[32px] w-auto sm:h-[40px] md:h-[48px]" />
            </Link>
          </div>
          {/* end side: account + search */}
          <div className="flex items-center gap-0.5 sm:gap-1">
            <Link to={user ? homeFor(user.role) : '/login'} className={hdrBtn} aria-label={user ? t('حسابي', 'My account') : t('تسجيل الدخول', 'Sign in')}>
              <UserRound className="size-[28px]" strokeWidth={1.8} aria-hidden />
            </Link>
            <button type="button" className={hdrBtn} aria-label={t('البحث', 'Search')} aria-expanded={search} onClick={() => setSearch((v) => !v)}>
              <Search className="size-[28px]" strokeWidth={1.8} aria-hidden />
            </button>
          </div>
        </div>
      </div>
      {search && <SearchPanel onClose={() => setSearch(false)} />}
      <MenuDrawer open={drawer} onClose={() => setDrawer(false)} />
    </header>
  );
}

function useLinks() {
  const { t } = usePrefs();
  return {
    portals: [
      { to: '/individuals', label: t('بوابة الأفراد', 'Individuals portal') },
      { to: '/entities-portal', label: t('بوابة مقدمي الخدمة والمنصات', 'Providers & Platforms Portal') },
      { to: '/government', label: t('بوابة المؤسسات والجهات الحكومية', 'Enterprise & Government Portal') },
    ],
    about: { to: '/#about', label: t('عن وصل', 'About WASL') },
    how: { to: '/journey', label: t('كيف تعمل وصل', 'How WASL works') },
    entities: { to: '/entities', label: t('الجهات المشاركة في وصل', 'Participating organizations') },
    journey: { to: '/journey', label: t('رحلة الدعم في وصل', 'The WASL support journey') },
  };
}

function SearchPanel({ onClose }: { onClose: () => void }) {
  const { t } = usePrefs();
  const L = useLinks();
  const [q, setQ] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  const items = [...L.portals, L.about, L.entities, L.journey, { to: '/#feedback', label: t('التعليقات والاقتراحات', 'Comments and suggestions') }];
  const nq = q.trim().toLowerCase();
  const results = nq ? items.filter((i) => i.label.toLowerCase().includes(nq)) : items;
  return (
    <div className="border-t border-brand-border bg-white" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="mx-auto max-w-3xl px-4 py-4">
        <label htmlFor="home-search" className="sr-only">{t('ابحث في وصل', 'Search WASL')}</label>
        <div className="flex gap-2">
          <input id="home-search" ref={ref} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('ابحث في وصل…', 'Search WASL…')}
            className="min-h-12 w-full rounded-lg border border-brand-border px-4 text-base text-brand-navy placeholder:text-brand-slate/80 focus-visible:outline-brand-teal" />
          <button type="button" onClick={onClose} className={iconBtn} aria-label={t('إغلاق البحث', 'Close search')}><X className="size-6" aria-hidden /></button>
        </div>
        <ul className="mt-3 divide-y divide-brand-border" aria-live="polite">
          {results.map((r) => (
            <li key={r.to + r.label}><Link to={r.to} onClick={onClose} className="flex min-h-12 items-center justify-between font-semibold text-brand-navy hover:text-brand-teal">
              {r.label}<ArrowLeft className="size-5 ltr:rotate-180" aria-hidden /></Link></li>
          ))}
          {!results.length && <li className="py-3 text-brand-slate">{t('لا توجد نتائج', 'No results')}</li>}
        </ul>
      </div>
    </div>
  );
}

function MenuDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = usePrefs();
  const { user } = useAuth();
  const ui = useHomeUi();
  const L = useLinks();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>('a,button')?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = ''; prev?.focus(); };
  }, [open, onClose]);
  if (!open) return null;
  const links = [
    ...L.portals,
    user ? { to: homeFor(user.role), label: t('لوحتي', 'My portal') } : { to: '/register', label: t('إنشاء حساب', 'Create an account') },
    L.about,
    { to: '/journey', label: t('رحلة الدعم', 'Support journey') },
    { to: '/entities', label: t('الجهات المشاركة', 'Participating organizations') },
  ];
  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-brand-deep/60" onClick={onClose} aria-hidden />
      <div id="home-drawer" ref={panel} role="dialog" aria-modal="true" aria-labelledby="home-drawer-title"
        className="drawer-in absolute inset-y-0 start-0 flex w-[min(22rem,88vw)] flex-col bg-white text-start shadow-sm">
        <div className="flex items-center justify-between border-b border-brand-border px-5 py-4">
          <h2 id="home-drawer-title" className="text-xl font-bold text-brand-navy">{t('بوابات وصل', 'WASL portals')}</h2>
          <button type="button" onClick={onClose} className={iconBtn} aria-label={t('إغلاق القائمة', 'Close menu')}><X className="size-6" aria-hidden /></button>
        </div>
        <nav aria-label={t('بوابات وصل', 'WASL portals')} className="flex-1 overflow-y-auto px-3 py-2">
          <ul>
            {links.map((l) => (
              <li key={l.label}><Link to={l.to} onClick={onClose} className="flex min-h-14 items-center justify-between rounded-lg px-3 text-lg font-medium text-brand-navy hover:bg-brand-bg">
                {l.label}<ChevronLeft className="size-5 text-brand-slate ltr:rotate-180" aria-hidden /></Link></li>
            ))}
            <li><button type="button" onClick={() => { onClose(); ui.openChat(); }} className="flex min-h-14 w-full items-center justify-between rounded-lg px-3 text-start text-lg font-medium text-brand-navy hover:bg-brand-bg">
              {t('الدعم والمساعدة', 'Support & help')}<ChevronLeft className="size-5 text-brand-slate ltr:rotate-180" aria-hidden /></button></li>
          </ul>
        </nav>
      </div>
    </div>
  );
}

/* ------------------------------------------------------ accessibility tools */
export function A11yTools() {
  const { t, prefs, setPrefs, announce } = usePrefs();
  const ui = useA11yUi();
  const idx = SIZES.indexOf(prefs.textScale);
  const step = (d: 1 | -1) => {
    const n = idx + d;
    if (n < 0 || n >= SIZES.length) { announce(d > 0 ? t('هذا أكبر حجم للنص', 'This is the largest text size') : t('هذا أصغر حجم للنص', 'This is the smallest text size')); return; }
    setPrefs({ textScale: SIZES[n] });
  };
  const tools = [
    { key: 'contrast', icon: Eye, label: t('وضع التباين العالي', 'High contrast mode'), pressed: prefs.contrast !== 'off', onClick: () => setPrefs({ contrast: prefs.contrast === 'off' ? 'light' : 'off' }) },
    { key: 'bigger', icon: ZoomIn, label: t('تكبير النص', 'Larger text'), onClick: () => step(1), disabled: idx === SIZES.length - 1 },
    { key: 'smaller', icon: ZoomOut, label: t('تصغير النص', 'Smaller text'), onClick: () => step(-1), disabled: idx === 0 },
    { key: 'read', icon: Ear, label: ui.speaking ? t('إيقاف القراءة الصوتية', 'Stop reading aloud') : t('القراءة الصوتية للصفحة', 'Read the page aloud'), pressed: ui.speaking, onClick: () => { if (ui.speaking) ui.stopReading(); else void ui.readPage(); }, disabled: !services.voice.synthesisSupported() },
  ];
  return (
    <div className="flex flex-wrap gap-3">
      {tools.map(({ key, icon: I, label, pressed, onClick, disabled }) => (
        <button key={key} type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} aria-pressed={pressed}
          className={cn('grid size-12 place-items-center rounded-lg border border-white/70 text-white transition-colors hover:bg-white/10 disabled:opacity-45', pressed && 'bg-white !text-brand-deep')}>
          <I className="size-6" strokeWidth={1.8} aria-hidden />
        </button>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- footer */
function FooterAccordion({ title, children, defaultOpen = false, id }: { title: string; children: ReactNode; defaultOpen?: boolean; id: string }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-white/25">
      <h3>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}
          className="flex min-h-16 w-full items-center justify-between gap-3 text-start text-lg font-semibold text-white">
          {title}<ChevronLeft className={cn('size-5 shrink-0 transition-transform', open ? '-rotate-90' : 'ltr:rotate-180')} aria-hidden />
        </button>
      </h3>
      <div id={id} hidden={!open} className="pb-5">{children}</div>
    </div>
  );
}

const footLink = 'inline-flex min-h-11 items-center text-white/85 hover:text-white hover:underline';

function HomeFooter() {
  const { t } = usePrefs();
  const ui = useHomeUi();
  const L = useLinks();
  return (
    <footer className="bg-brand-deep pb-48 md:pb-52 text-white">
      <div className="mx-auto max-w-7xl px-5 pt-10 sm:px-6">
        <div className="md:grid md:grid-cols-3 md:gap-x-10">
          <FooterAccordion id="f-overview" title={t('نظرة عامة', 'Overview')}>
            <ul>
              <li><Link to={L.about.to} className={footLink}>{L.about.label}</Link></li>
              <li><Link to={L.how.to} className={footLink}>{L.how.label}</Link></li>
              <li><button type="button" onClick={ui.openChat} className={footLink}>{t('الأسئلة الشائعة', 'FAQ')}</button></li>
            </ul>
          </FooterAccordion>
          <FooterAccordion id="f-links" title={t('روابط مهمة', 'Important links')}>
            <ul>
              <li><a href="https://www.cst.gov.sa" target="_blank" rel="noopener noreferrer" className={footLink}>{t('هيئة الاتصالات والفضاء والتقنية', 'Communications, Space & Technology Commission')}</a></li>
              <li><Link to="/individuals" className={footLink}>{t('بوابة الأفراد', 'Individuals portal')}</Link></li>
              <li><Link to="/entities-portal" className={footLink}>{t('بوابة مقدمي الخدمة والمنصات', 'Providers & Platforms Portal')}</Link></li>
              <li><Link to="/government" className={footLink}>{t('بوابة المؤسسات والجهات الحكومية', 'Enterprise & Government Portal')}</Link></li>
            </ul>
          </FooterAccordion>
          <FooterAccordion id="f-support" title={t('الدعم والمساعدة', 'Support & help')}>
            <ul>
              <li><button type="button" onClick={ui.openChat} className={footLink}>{t('تواصل معنا', 'Contact us')}</button></li>
              <li><button type="button" onClick={ui.openA11y} className={footLink}>{t('سهولة الوصول', 'Accessibility')}</button></li>
              <li><button type="button" onClick={ui.openFeedback} className={footLink}>{t('الإبلاغ عن مشكلة تقنية', 'Report a technical issue')}</button></li>
            </ul>
          </FooterAccordion>
        </div>

        <div className="md:mt-6 md:grid md:grid-cols-3 md:gap-x-10">
          <FooterAccordion id="f-contact" title={t('تواصل معنا', 'Contact us')} defaultOpen>
            <a href="#" onClick={(e) => e.preventDefault()} aria-label={t('وصل على منصة X', 'WASL on X')}
              className="grid size-12 place-items-center rounded-lg border border-white/70 hover:bg-white/10">
              <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden><path d="M17.75 3h3.07l-6.7 7.66L22 21h-6.17l-4.83-6.32L5.47 21H2.4l7.17-8.2L2 3h6.33l4.37 5.77L17.75 3Zm-1.08 16.17h1.7L7.4 4.73H5.58l11.09 14.44Z" /></svg>
            </a>
          </FooterAccordion>
          <section id="a11y-tools" tabIndex={-1} aria-labelledby="f-a11y" className="scroll-mt-28 border-b border-white/25 py-5 outline-none md:border-b-0">
            <h3 id="f-a11y" className="mb-4 flex items-center gap-2 text-lg font-semibold"><PersonStanding className="size-6" strokeWidth={1.8} aria-hidden />{t('أدوات الاتاحة والوصول', 'Accessibility tools')}</h3>
            <A11yTools />
          </section>
          <section aria-labelledby="f-apps" className="border-b border-white/25 py-5">
            <h3 id="f-apps" className="mb-4 text-lg font-semibold">{t('تطبيقاتنا', 'Our apps')}</h3>
            <div className="flex flex-wrap gap-3" dir="ltr">
              <StoreBadge kind="apple" />
              <StoreBadge kind="google" />
            </div>
          </section>
        </div>

        <nav aria-label={t('روابط قانونية', 'Legal links')} className="mt-8">
          <ul className="flex flex-wrap justify-center gap-x-8 gap-y-1">
            {[t('الخصوصية', 'Privacy'), t('شروط الاستخدام', 'Terms of use'), t('خريطة الموقع', 'Sitemap')].map((x) => (
              <li key={x}><a href="#" onClick={(e) => e.preventDefault()} className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-brand-lteal">{x}</a></li>
            ))}
          </ul>
        </nav>
        <p className="mt-4 text-center">{t('جميع الحقوق محفوظة لمنصة وصل', 'All rights reserved to the WASL platform')}</p>
        <p className="mt-1 text-center text-white/85">{t('حل تقني مستقل مقترح لقطاع الاتصالات', 'An independent technology solution proposed for the telecommunications sector')}</p>
      </div>
    </footer>
  );
}

/** Placeholder store badges (link "#"). */
function StoreBadge({ kind }: { kind: 'apple' | 'google' }) {
  const apple = kind === 'apple';
  return (
    <a href="#" onClick={(e) => e.preventDefault()} aria-label={apple ? 'Download on the App Store' : 'Get it on Google Play'}
      className="inline-flex h-14 items-center gap-2.5 rounded-lg border border-white/60 bg-black px-3.5 text-white hover:border-white">
      {apple ? (
        <svg viewBox="0 0 24 24" className="size-7 fill-current" aria-hidden><path d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9s-2-.9-3.4-.9C5.9 6.7 4.2 7.8 3.3 9.4c-1.9 3.3-.5 8.1 1.3 10.8.9 1.3 2 2.7 3.4 2.7 1.3-.1 1.9-.9 3.5-.9s2.1.9 3.5.8c1.4 0 2.3-1.3 3.2-2.6 1-1.5 1.4-2.9 1.4-3-.1 0-2.7-1-2.7-4.6ZM13.9 4.9c.7-.9 1.2-2.1 1.1-3.3-1 0-2.3.7-3 1.6-.7.8-1.3 2-1.1 3.2 1.1.1 2.3-.6 3-1.5Z" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" className="size-7" aria-hidden><path d="M3.6 2.3 13.4 12l-9.8 9.7c-.4-.2-.6-.6-.6-1.1V3.4c0-.5.2-.9.6-1.1Z" fill="#00d7fe" /><path d="m16.7 8.7-3.3 3.3-9.8-9.7c.3-.2.8-.2 1.2 0l11.9 6.4Z" fill="#00f076" /><path d="m16.7 15.3-11.9 6.4c-.4.2-.9.2-1.2 0l9.8-9.7 3.3 3.3Z" fill="#ff3a44" /><path d="m20.4 13.3-3.7 2-3.3-3.3 3.3-3.3 3.7 2c.9.5.9 2.1 0 2.6Z" fill="#ffd500" /></svg>
      )}
      <span className="flex flex-col text-start leading-tight">
        <span className="text-[0.65rem]">{apple ? 'Download on the' : 'GET IT ON'}</span>
        <span className="text-lg font-semibold">{apple ? 'App Store' : 'Google Play'}</span>
      </span>
    </a>
  );
}

/* ----------------------------------------------------------- help button */
/** Single floating help button (bottom corner): label tab + round chat button. */
function HelpButton({ chatOpen, setChat }: { chatOpen: boolean; setChat: (v: boolean) => void }) {
  const { t } = usePrefs();
  const nav = useNavigate();
  useEffect(() => {
    if (!chatOpen) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setChat(false); };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [chatOpen, setChat]);
  const go = (to: string) => { setChat(false); nav(to); };
  const toggle = () => setChat(!chatOpen);
  return (
    <>
      {/* physical right edge in both languages (the accessibility button owns the left edge) */}
      <div className="no-print fixed bottom-5 right-0 z-40 flex items-center" dir="rtl">
        <button type="button" onClick={toggle} tabIndex={-1} aria-hidden
          className="rounded-e-lg bg-brand-teal py-2.5 pe-10 ps-4 text-sm font-medium text-white">
          <span dir={t('rtl', 'ltr')}>{t('تحتاج مساعدة؟', 'Need help?')}</span>
        </button>
        <button type="button" onClick={toggle} aria-expanded={chatOpen} aria-controls="home-chat"
          aria-label={t('تحتاج مساعدة؟ افتح المحادثة', 'Need help? Open chat')}
          className="relative -ms-8 grid size-16 place-items-center rounded-full border border-brand-border bg-white shadow-sm md:size-[4.5rem]">
          <span className="grid size-11 place-items-center rounded-full bg-brand-teal text-white"><MessageCircleMore className="size-6" aria-hidden /></span>
          {!chatOpen && <span className="absolute -top-0.5 end-0.5 size-4 rounded-full border-2 border-white bg-[#e5484d]" aria-hidden />}
        </button>
      </div>
      {chatOpen && (
        <div id="home-chat" role="dialog" aria-labelledby="home-chat-title"
          className="fixed bottom-24 right-4 z-50 flex w-[min(21rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-brand-border bg-white shadow-sm anim-in md:bottom-28">
          <div className="flex items-center justify-between bg-brand-navy px-4 py-3 text-white">
            <span className="flex items-center gap-2"><img data-a11y-keep src={symbolUrl} alt="" className="size-8 rounded-lg bg-white p-1" /><h2 id="home-chat-title" className="font-bold">{t('مساعد وصل', 'WASL assistant')}</h2></span>
            <button type="button" onClick={() => setChat(false)} className="grid size-10 place-items-center rounded-lg hover:bg-white/10" aria-label={t('إغلاق المحادثة', 'Close chat')}><X className="size-5" aria-hidden /></button>
          </div>
          <div className="space-y-3 bg-brand-bg p-4">
            <p className="max-w-[85%] rounded-2xl rounded-ss-md border border-brand-border bg-white px-4 py-3 text-brand-navy">{t('مرحبا بك في وصل كيف اقدر اساعدك؟', 'Welcome to WASL — how can I help you?')}</p>
            <div className="flex flex-col items-end gap-2" role="group" aria-label={t('اختيارات سريعة', 'Quick options')}>
              {[
                { to: '/app/assistant', label: t('أبغى أرفع حالة جديدة', 'Raise a new case') },
                { to: '/app/cases', label: t('أبغى أتابع حالتي', 'Track my case') },
                { to: '/journey', label: t('كيف تعمل وصل؟', 'How does WASL work?') },
              ].map((o) => (
                <button key={o.to} type="button" onClick={() => go(o.to)}
                  className="rounded-lg border border-brand-teal bg-white px-4 py-2 text-sm font-medium text-brand-teal hover:bg-brand-mist">{o.label}</button>
              ))}
            </div>
          </div>
          <form className="flex gap-2 border-t border-brand-border p-3" onSubmit={(e: FormEvent) => { e.preventDefault(); go('/app/assistant'); }}>
            <label htmlFor="home-chat-input" className="sr-only">{t('اكتب رسالتك', 'Type your message')}</label>
            <input id="home-chat-input" placeholder={t('اكتب رسالتك…', 'Type your message…')} className="min-h-11 w-full rounded-lg border border-brand-border px-3 text-sm" />
            <button type="submit" className="grid size-11 shrink-0 place-items-center rounded-lg bg-brand-teal text-white" aria-label={t('إرسال', 'Send')}><Send className="size-5 rtl:-scale-x-100" aria-hidden /></button>
          </form>
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------ feedback */
function FeedbackModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, announce } = usePrefs();
  const [f, setF] = useState({ name: '', email: '', message: '' });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);
  const close = () => { onClose(); setSent(false); setErrs({}); };
  const submit = () => {
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = t('الاسم مطلوب', 'Name is required');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = t('أدخل بريدًا إلكترونيًا صحيحًا', 'Enter a valid email');
    if (!f.message.trim()) e.message = t('اكتب ملاحظتك', 'Write your message');
    setErrs(e);
    if (Object.keys(e).length) return;
    try {
      const list = JSON.parse(localStorage.getItem('wasl.home.feedback') ?? '[]');
      list.push({ ...f, at: new Date().toISOString() });
      localStorage.setItem('wasl.home.feedback', JSON.stringify(list));
    } catch { /* storage unavailable — still confirm */ }
    setF({ name: '', email: '', message: '' });
    setSent(true);
    announce(t('تم إرسال تعليقك، شكرًا لك', 'Your comment was sent, thank you'));
  };
  return (
    <Modal open={open} onClose={close} title={t('اضافة تعليق', 'Add a comment')}
      footer={sent
        ? <Button onClick={close} className="!bg-brand-teal hover:!bg-brand-navy">{t('إغلاق', 'Close')}</Button>
        : <><Button variant="ghost" onClick={close}>{t('إلغاء', 'Cancel')}</Button><Button onClick={submit} className="!bg-brand-teal hover:!bg-brand-navy">{t('إرسال', 'Send')}</Button></>}>
      {sent ? (
        <Alert tone="success" title={t('شكرًا لك', 'Thank you')}>{t('وصلنا تعليقك وسنراجعه.', 'We received your comment and will review it.')}</Alert>
      ) : (
        <div className="space-y-4">
          <Field label={t('الاسم', 'Name')} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} error={errs.name} autoComplete="name" />
          <Field label={t('البريد الإلكتروني', 'Email')} type="email" dir="ltr" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} error={errs.email} autoComplete="email" />
          <TextArea label={t('الرسالة', 'Message')} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} error={errs.message} />
        </div>
      )}
    </Modal>
  );
}
