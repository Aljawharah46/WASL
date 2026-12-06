import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Accessibility, Bell, Building2, ChevronDown, ClipboardList, FileText, Gauge, Home, Inbox, Languages, LogOut, Menu,
  MessageCircle, Network, Settings, ShieldCheck, UserRound, X, Mic, ShieldAlert, ListChecks,
} from 'lucide-react';
import { homeFor, useAuth, usePrefs } from '../app/providers';
import { useAppState } from '../store/store';
import { Logo } from '../components/brand/Logo';
import { Avatar, Badge, IconButton } from '../components/ui';
import { cn } from '../lib/utils';
import type { Role } from '../types';
import { orgName } from '../services/mock/caseOps';

export function SkipLink() {
  const { t } = usePrefs();
  return (
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-[100] focus:rounded-xl focus:bg-navy focus:px-4 focus:py-3 focus:text-white">
      {t('انتقل إلى المحتوى الرئيسي', 'Skip to main content')}
    </a>
  );
}

/** Move focus to the main heading on route change (screen-reader friendly navigation). */
function useRouteFocus() {
  const { pathname } = useLocation();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const h = document.querySelector<HTMLElement>('main h1');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: false }); }
    window.scrollTo({ top: 0 });
  }, [pathname]);
}

export function LangToggle({ dark }: { dark?: boolean }) {
  const { prefs, setPrefs, t } = usePrefs();
  return (
    <button type="button" onClick={() => setPrefs({ lang: prefs.lang === 'ar' ? 'en' : 'ar' })}
      className={cn('inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors', dark ? 'text-white hover:bg-white/10' : 'text-navy hover:bg-sky-50')}
      aria-label={t('تبديل اللغة إلى الإنجليزية', 'Switch language to Arabic')}>
      <Languages className="size-5" aria-hidden />
      <span lang={prefs.lang === 'ar' ? 'en' : 'ar'}>{prefs.lang === 'ar' ? 'English' : 'العربية'}</span>
    </button>
  );
}

export function A11yQuick() {
  const { prefs, setPrefs, t } = usePrefs();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <IconButton label={t('إعدادات إمكانية الوصول', 'Accessibility settings')} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Accessibility className="size-5" aria-hidden />
      </IconButton>
      {open && (
        <div className="absolute end-0 top-12 z-50 w-72 rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-raised)]" role="group" aria-label={t('إمكانية الوصول', 'Accessibility')}>
          <p className="mb-2 text-sm font-bold text-navy">{t('حجم النص', 'Text size')}</p>
          <div className="mb-4 grid grid-cols-3 gap-1.5">
            {(['base', 'lg', 'xl'] as const).map((s, i) => (
              <button key={s} type="button" aria-pressed={prefs.textSize === s} onClick={() => setPrefs({ textSize: s })}
                className={cn('min-h-11 rounded-lg border font-bold', prefs.textSize === s ? 'border-navy bg-navy text-white' : 'border-line text-navy')}
                style={{ fontSize: `${0.9 + i * 0.15}rem` }}>
                {t(['عادي', 'كبير', 'أكبر'][i], ['Default', 'Large', 'Larger'][i])}
              </button>
            ))}
          </div>
          <Toggle label={t('تباين عالٍ', 'High contrast')} checked={prefs.highContrast} onChange={(v) => setPrefs({ highContrast: v })} />
          <Toggle label={t('تقليل الحركة', 'Reduce motion')} checked={prefs.reduceMotion} onChange={(v) => setPrefs({ reduceMotion: v })} />
        </div>
      )}
    </div>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 py-1">
      <span><span className="text-sm font-semibold text-ink">{label}</span>{hint && <span className="block text-xs text-ink-muted">{hint}</span>}</span>
      <span className="relative inline-flex">
        <input type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-7 w-12 rounded-full bg-line-strong transition-colors peer-checked:bg-teal-600 peer-focus-visible:outline peer-focus-visible:outline-3 peer-focus-visible:outline-teal peer-focus-visible:outline-offset-2" aria-hidden />
        <span className="absolute top-1 start-1 size-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5 rtl:peer-checked:-translate-x-5" aria-hidden />
      </span>
    </label>
  );
}

/* --------------------------------------------------------------- Public */
export function PublicLayout() {
  const { t } = usePrefs();
  const { user } = useAuth();
  const [menu, setMenu] = useState(false);
  useRouteFocus();
  const links = [
    { href: '/#problem', label: t('التحدي', 'The challenge') },
    { href: '/#how', label: t('كيف يعمل', 'How it works') },
    { href: '/#value', label: t('القيمة', 'Value') },
    { href: '/#trust', label: t('الخصوصية', 'Privacy') },
  ];
  return (
    <div className="min-h-dvh flex flex-col">
      <SkipLink />
      <header className="sticky top-0 z-40 border-b border-line bg-canvas/95 backdrop-blur supports-[backdrop-filter]:bg-canvas/85">
        <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 py-3">
          <Link to="/" aria-label={t('وصل — الصفحة الرئيسية', 'WASL — home')}><Logo size="md" /></Link>
          <nav aria-label={t('التنقل الرئيسي', 'Main navigation')} className="hidden lg:block">
            <ul className="flex items-center gap-1">
              {links.map((l) => <li key={l.href}><a href={l.href} className="rounded-lg px-3 py-2 font-semibold text-ink hover:text-teal-600">{l.label}</a></li>)}
            </ul>
          </nav>
          <div className="flex items-center gap-1">
            <A11yQuick />
            <LangToggle />
            {user ? (
              <Link to={homeFor(user.role)} className="hidden sm:inline-flex min-h-11 items-center rounded-xl bg-navy px-4 font-semibold text-white hover:bg-navy-700">{t('لوحتي', 'My portal')}</Link>
            ) : (
              <>
                <Link to="/login" className="hidden sm:inline-flex min-h-11 items-center rounded-xl px-4 font-semibold text-navy hover:bg-sky-50">{t('تسجيل الدخول', 'Sign in')}</Link>
                <Link to="/register" className="hidden sm:inline-flex min-h-11 items-center rounded-xl bg-navy px-4 font-semibold text-white hover:bg-navy-700">{t('إنشاء حساب', 'Register')}</Link>
              </>
            )}
            <IconButton className="lg:hidden" label={menu ? t('إغلاق القائمة', 'Close menu') : t('فتح القائمة', 'Open menu')} aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
              {menu ? <X className="size-6" aria-hidden /> : <Menu className="size-6" aria-hidden />}
            </IconButton>
          </div>
        </div>
        {menu && (
          <nav aria-label={t('القائمة', 'Menu')} className="border-t border-line bg-surface px-4 py-3 lg:hidden">
            <ul className="space-y-1">
              {links.map((l) => <li key={l.href}><a onClick={() => setMenu(false)} href={l.href} className="block rounded-lg px-3 py-3 font-semibold">{l.label}</a></li>)}
              <li><Link onClick={() => setMenu(false)} to="/login" className="block rounded-lg px-3 py-3 font-semibold text-teal-600">{t('دخول العملاء', 'Customer sign in')}</Link></li>
              <li><Link onClick={() => setMenu(false)} to="/org/login" className="block rounded-lg px-3 py-3 font-semibold text-teal-600">{t('بوابة الجهات', 'Organization portal')}</Link></li>
            </ul>
          </nav>
        )}
      </header>
      <main id="main" className="flex-1"><Outlet /></main>
      <footer className="bg-navy-900 text-sky">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 py-10 md:grid-cols-3">
          <div>
            <Logo variant="light" size="sm" />
            <p className="mt-3 text-sm leading-relaxed">{t('منظومة واحدة. رحلة متصلة. مسؤولية واضحة.', 'One ecosystem. A connected journey. Clear responsibility.')}</p>
          </div>
          <nav aria-label={t('بوابات الدخول', 'Portals')}>
            <p className="mb-2 font-bold text-white">{t('البوابات', 'Portals')}</p>
            <ul className="space-y-1.5 text-sm">
              <li><Link className="hover:text-white underline-offset-4 hover:underline" to="/login">{t('بوابة العملاء', 'Customer portal')}</Link></li>
              <li><Link className="hover:text-white underline-offset-4 hover:underline" to="/org/login">{t('بوابة مقدمي الخدمة ومنصات الوساطة', 'Providers & mediation platforms')}</Link></li>
              <li><Link className="hover:text-white underline-offset-4 hover:underline" to="/regulator/login">{t('وصول الجهة المنظمة (مصرّح فقط)', 'Regulator access (authorized only)')}</Link></li>
            </ul>
          </nav>
          <p className="text-sm leading-relaxed">
            {t('نموذج أولي لهاكاثون. جميع الأسماء والجهات والبيانات خيالية لأغراض العرض، ولا يمثل تكاملًا رسميًا أو اعتمادًا تنظيميًا.',
              'Hackathon prototype. All names, organizations and data are fictional for demonstration and do not represent official integration or regulatory approval.')}
          </p>
        </div>
      </footer>
    </div>
  );
}

/* --------------------------------------------------------------- Guards */
export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user } = useAuth();
  const loc = useLocation();
  if (!user) {
    const to = roles.includes('regulator') ? '/regulator/login' : roles.includes('customer') ? '/login' : '/org/login';
    return <Navigate to={to} replace state={{ from: loc.pathname }} />;
  }
  if (!roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return <>{children}</>;
}

/* --------------------------------------------------------------- Portal */
interface NavItem { to: string; label: string; icon: ReactNode; end?: boolean; badge?: number }

function useUnread(recipients: string[]) {
  const s = useAppState();
  return useMemo(() => s.notifications.filter((n) => recipients.includes(n.recipient) && !n.read).length, [s.notifications, recipients.join()]); // eslint-disable-line
}

function UserMenu({ dark }: { dark?: boolean }) {
  const { user, logout } = useAuth();
  const { t, l } = usePrefs();
  const s = useAppState();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, [open]);
  if (!user) return null;
  return (
    <div className="relative" ref={ref}>
      <button type="button" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}
        className={cn('flex min-h-11 items-center gap-2 rounded-xl px-2 transition-colors', dark ? 'hover:bg-white/10 text-white' : 'hover:bg-sky-50')}>
        <Avatar name={user.name} className="size-9" />
        <span className="hidden text-start md:block">
          <span className="block text-sm font-bold leading-tight">{user.name}</span>
          <span className={cn('block text-xs leading-tight', dark ? 'text-sky' : 'text-ink-muted')}>{user.orgId ? l(orgName(s, user.orgId)) : t('عميل', 'Customer')}</span>
        </span>
        <ChevronDown className="size-4" aria-hidden />
      </button>
      {open && (
        <div className="absolute end-0 top-13 z-50 w-60 rounded-2xl border border-line bg-surface p-2 text-ink shadow-[var(--shadow-raised)]">
          {user.role === 'customer' && (
            <Link to="/app/settings" onClick={() => setOpen(false)} className="flex min-h-11 items-center gap-2 rounded-lg px-3 hover:bg-sky-50">
              <Settings className="size-4" aria-hidden />{t('الملف الشخصي والإعدادات', 'Profile & settings')}
            </Link>
          )}
          <button type="button" onClick={() => { logout(); nav('/'); }} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-critical hover:bg-critical-bg">
            <LogOut className="size-4" aria-hidden />{t('تسجيل الخروج', 'Sign out')}
          </button>
        </div>
      )}
    </div>
  );
}

function PortalShell({ nav, children, label, tone = 'light', bellTo, bellCount, sub }: { nav: NavItem[]; children: ReactNode; label: string; tone?: 'light' | 'dark'; bellTo: string; bellCount: number; sub?: ReactNode }) {
  const { t } = usePrefs();
  useRouteFocus();
  const dark = tone === 'dark';
  return (
    <div className="min-h-dvh">
      <SkipLink />
      <header className={cn('sticky top-0 z-40 border-b', dark ? 'border-navy-700 bg-navy text-white' : 'border-line bg-surface')}>
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 py-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <Link to={nav[0].to} aria-label={t('الرئيسية', 'Home')}>{dark ? <Logo variant="light" size="sm" /> : <Logo size="sm" />}</Link>
            {sub && <span className={cn('hidden sm:inline-block border-s ps-3 text-sm font-semibold', dark ? 'border-white/20 text-sky' : 'border-line text-ink-muted')}>{sub}</span>}
          </div>
          <div className={cn('flex items-center gap-0.5', dark && '[&_button]:text-white [&_button:hover]:bg-white/10')}>
            <A11yQuick />
            <LangToggle dark={dark} />
            <Link to={bellTo} className={cn('relative inline-flex size-11 items-center justify-center rounded-xl', dark ? 'hover:bg-white/10' : 'text-navy hover:bg-sky-50')}
              aria-label={bellCount ? t(`الإشعارات، ${bellCount} غير مقروءة`, `Notifications, ${bellCount} unread`) : t('الإشعارات', 'Notifications')}>
              <Bell className="size-5" aria-hidden />
              {bellCount > 0 && <span aria-hidden className="absolute top-1.5 end-1.5 grid min-w-5 h-5 place-items-center rounded-full bg-critical px-1 text-[11px] font-bold text-white num">{bellCount}</span>}
            </Link>
            <UserMenu dark={dark} />
          </div>
        </div>
        <nav aria-label={label} className={cn('border-t', dark ? 'border-navy-700' : 'border-line')}>
          <ul className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-3 sm:px-5">
            {nav.map((n) => (
              <li key={n.to}>
                <NavLink to={n.to} end={n.end}
                  className={({ isActive }) => cn('relative flex min-h-12 items-center gap-2 whitespace-nowrap px-3 text-sm font-semibold transition-colors',
                    isActive ? (dark ? 'text-white after:bg-sky' : 'text-navy after:bg-teal') + ' after:absolute after:inset-x-2 after:bottom-0 after:h-[3px] after:rounded-full'
                      : dark ? 'text-sky/85 hover:text-white' : 'text-ink-muted hover:text-navy')}>
                  {n.icon}{n.label}
                  {!!n.badge && <span className="num rounded-full bg-critical px-1.5 text-xs text-white">{n.badge}</span>}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main id="main" className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8 pb-28">{children}</main>
    </div>
  );
}

export function CustomerLayout() {
  const { t } = usePrefs();
  const { user } = useAuth();
  const unread = useUnread(user ? [user.id] : []);
  const nav: NavItem[] = [
    { to: '/app', end: true, label: t('الرئيسية', 'Home'), icon: <Home className="size-4" aria-hidden /> },
    { to: '/app/assistant', label: t('مساعد وصل', 'WASL Assistant'), icon: <MessageCircle className="size-4" aria-hidden /> },
    { to: '/app/voice', label: t('المساعد الصوتي', 'Voice assistant'), icon: <Mic className="size-4" aria-hidden /> },
    { to: '/app/cases', label: t('حالاتي', 'My cases'), icon: <FileText className="size-4" aria-hidden /> },
    { to: '/app/notifications', label: t('الإشعارات', 'Notifications'), icon: <Bell className="size-4" aria-hidden />, badge: unread },
    { to: '/app/settings', label: t('الملف والإعدادات', 'Profile & settings'), icon: <UserRound className="size-4" aria-hidden /> },
  ];
  return (
    <RequireRole roles={['customer']}>
      <PortalShell nav={nav} label={t('تنقل بوابة العميل', 'Customer navigation')} bellTo="/app/notifications" bellCount={unread} sub={t('بوابة العميل', 'Customer portal')}>
        <Outlet />
      </PortalShell>
    </RequireRole>
  );
}

export function OrgLayout() {
  const { t, l } = usePrefs();
  const { user } = useAuth();
  const s = useAppState();
  const unread = useUnread(user?.orgId ? [user.orgId] : []);
  const isIntermediary = user?.role === 'intermediary';
  const nav: NavItem[] = [
    { to: '/org', end: true, label: t('صندوق الحالات', 'Case inbox'), icon: <Inbox className="size-4" aria-hidden /> },
    { to: '/org/tasks', label: t('مهام جهتي', 'Our tasks'), icon: <ListChecks className="size-4" aria-hidden /> },
    { to: '/org/incidents', label: t('الأعطال المشتركة والتوجيه', 'Shared outages & routing'), icon: <Network className="size-4" aria-hidden /> },
    { to: '/org/notifications', label: t('الإشعارات', 'Notifications'), icon: <Bell className="size-4" aria-hidden />, badge: unread },
  ];
  return (
    <RequireRole roles={['provider', 'intermediary']}>
      <PortalShell nav={nav} label={t('تنقل بوابة الجهات', 'Organization navigation')} bellTo="/org/notifications" bellCount={unread}
        sub={<span className="inline-flex items-center gap-2">{user?.orgId && l(orgName(s, user.orgId))}<Badge tone={isIntermediary ? 'info' : 'teal'}>{isIntermediary ? t('منصة وساطة', 'Mediation platform') : t('مقدم خدمة', 'Service provider')}</Badge></span>}>
        <Outlet />
      </PortalShell>
    </RequireRole>
  );
}

export function RegulatorLayout() {
  const { t } = usePrefs();
  const unread = useUnread(['regulator']);
  const s = useAppState();
  const pending = s.cases.filter((c) => c.escalated && !c.escalationReviewed && c.status !== 'resolved').length;
  const nav: NavItem[] = [
    { to: '/regulator', end: true, label: t('نظرة عامة', 'Overview'), icon: <Gauge className="size-4" aria-hidden /> },
    { to: '/regulator/escalations', label: t('مراجعة التصعيد', 'Escalation review'), icon: <ShieldAlert className="size-4" aria-hidden />, badge: pending },
    { to: '/regulator/providers', label: t('أداء الجهات', 'Organization performance'), icon: <Building2 className="size-4" aria-hidden /> },
    { to: '/regulator/cases', label: t('سجل الحالات', 'Case registry'), icon: <ClipboardList className="size-4" aria-hidden /> },
    { to: '/regulator/notifications', label: t('الإشعارات', 'Notifications'), icon: <Bell className="size-4" aria-hidden />, badge: unread },
  ];
  return (
    <RequireRole roles={['regulator']}>
      <PortalShell tone="dark" nav={nav} label={t('تنقل لوحة الجهة المنظمة', 'Regulator navigation')} bellTo="/regulator/notifications" bellCount={unread}
        sub={<span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-4" aria-hidden />{t('لوحة الجهة المنظمة', 'Regulator dashboard')}</span>}>
        <Outlet />
      </PortalShell>
    </RequireRole>
  );
}
