import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  PersonStanding, Bell, ChevronDown, FileText, FlaskConical, Home, Inbox, Languages, LogOut,
  History, Settings, UserRound, ListChecks, MapPin, FilePlus2, BarChart3, Lock, Building2, Scale, Radar,
} from 'lucide-react';
import { homeFor, useAuth, usePrefs } from '../app/providers';
import { useAppState } from '../store/store';
import { Logo } from '../components/brand/Logo';
import { Avatar, Badge, IconButton } from '../components/ui';
import { useA11yUi } from '../components/a11y/AccessibilityPanel';
import { services } from '../services';
import { cn, fmtRelative } from '../lib/utils';
import type { Role } from '../types';
import { orgName } from '../services/mock/caseOps';
import { can, type Perm } from '../lib/permissions';
import { DEMO_ROLES, IS_DEMO, defaultRoleForPath, exitDemo, isDemoRole } from '../demo/demoMode';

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
    const h = document.querySelector<HTMLElement>('main h1, h1[data-page-title]');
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


/* --------------------------------------------------------------- Guards */
export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user } = useAuth();
  const loc = useLocation();
  // demo mode: open the fixed demo account for this portal instead of a sign-in page (never in normal mode)
  if (IS_DEMO && (!user || !roles.includes(user.role))) return <DemoSignIn roles={roles} />;
  if (!user) {
    const to = roles.includes('regulator') || roles.includes('operations') ? '/cst-portal' : roles.includes('customer') ? '/login' : roles.includes('government') ? '/government/login' : '/org/login';
    return <Navigate to={to} replace state={{ from: loc.pathname }} />;
  }
  // the government portal has its own sign-in: another role opening it is sent there, not to its own home
  if (!roles.includes(user.role)) return <Navigate to={roles.includes('government') ? '/government/login' : homeFor(user.role)} replace />;
  return <>{children}</>;
}

/** Demo mode only: signs in the fixed demo account for the requested portal (role key from the URL, or the portal default). */
function DemoSignIn({ roles }: { roles: Role[] }) {
  const { loginAsDemo } = useAuth();
  const { t } = usePrefs();
  const loc = useLocation();
  useEffect(() => {
    const asked = new URLSearchParams(loc.search).get('role');
    const key = isDemoRole(asked) && roles.includes(DEMO_ROLES[asked].role) ? asked : defaultRoleForPath(loc.pathname);
    if (key) loginAsDemo(DEMO_ROLES[key].email).catch(() => { /* demo account missing: stays on this notice */ });
  }, [loc.pathname, loc.search]); // eslint-disable-line react-hooks/exhaustive-deps
  return <p role="status" className="p-8 text-center text-sm text-ink-muted">{t('جارٍ فتح حساب العرض التجريبي…', 'Opening the demo account…')}</p>;
}

/** Route-level permission guard (hiding a link is never treated as authorization). */
export function RequirePerm({ perm, children }: { perm: Perm; children: ReactNode }) {
  const { user } = useAuth();
  if (!can(user, perm)) return <Navigate to={user ? homeFor(user.role) : '/'} replace />;
  return <>{children}</>;
}

/* --------------------------------------------------------------- Portal */
/** Event that opens the demo control panel (fired from the profile menu). */
export const DEMO_OPEN = 'wasl:demo-open';
interface NavItem { to: string; label: string; icon: ReactNode; end?: boolean; badge?: number }

function useUnread(recipients: string[]) {
  const s = useAppState();
  return useMemo(() => s.notifications.filter((n) => recipients.includes(n.recipient) && !n.read).length, [s.notifications, recipients.join()]); // eslint-disable-line
}

function UserMenu({ dark }: { dark?: boolean }) {
  const { user, logout } = useAuth();
  const { t, l, setPrefs } = usePrefs();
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
      <button type="button" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)} aria-label={t(`قائمة الحساب: ${user.name}`, `Account menu: ${user.name}`)}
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
            <>
              <Link to="/app/profile" onClick={() => setOpen(false)} className="flex min-h-11 items-center gap-2 rounded-lg px-3 hover:bg-sky-50">
                <UserRound className="size-4" aria-hidden />{t('الملف الشخصي', 'Profile')}
              </Link>
              <Link to="/app/settings" onClick={() => setOpen(false)} className="flex min-h-11 items-center gap-2 rounded-lg px-3 hover:bg-sky-50">
                <Settings className="size-4" aria-hidden />{t('الإعدادات', 'Settings')}
              </Link>
            </>
          )}
          <button type="button" onClick={() => { setOpen(false); setPrefs({ demoPanel: true }); window.dispatchEvent(new Event(DEMO_OPEN)); }}
            className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-high hover:bg-high-bg">
            <FlaskConical className="size-4" aria-hidden />{t('تحكم العرض التجريبي', 'Demo control')}
          </button>
          <button type="button" onClick={() => { if (IS_DEMO) { exitDemo(); return; } logout(); nav('/'); }} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-critical hover:bg-critical-bg">
            <LogOut className="size-4" aria-hidden />{IS_DEMO ? t('الخروج من العرض التجريبي', 'Exit demo') : t('تسجيل الخروج', 'Sign out')}
          </button>
        </div>
      )}
    </div>
  );
}

/** Header accessibility button: opens the full accessibility panel (no floating launcher inside the portals). */
function A11yHeaderButton() {
  const { t } = usePrefs();
  const ui = useA11yUi();
  return (
    <IconButton label={t('أدوات إمكانية الوصول', 'Accessibility tools')} aria-haspopup="dialog" aria-expanded={ui.open} onClick={ui.openPanel}>
      <PersonStanding className="size-5" aria-hidden />
    </IconButton>
  );
}

/** Bell with unread badge and a dropdown of the latest 5 notifications. */
function NotificationBell({ recipients, base, count, dark }: { recipients: string[]; base: string; count: number; dark?: boolean }) {
  const { t, l, prefs } = usePrefs();
  const s = useAppState();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const latest = useMemo(() => services.notifications.forRecipient(s, recipients).slice(0, 5), [s, recipients.join()]); // eslint-disable-line
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, [open]);
  const go = (to: string, caseId?: string) => { services.cases.markRead(recipients, caseId); setOpen(false); nav(to); };
  return (
    <div className="relative" ref={ref}>
      <button ref={btn} type="button" aria-expanded={open} aria-controls="bell-menu" onClick={() => setOpen((o) => !o)}
        className={cn('relative inline-flex size-11 items-center justify-center rounded-xl', dark ? 'hover:bg-white/10' : 'text-navy hover:bg-sky-50')}
        aria-label={count ? t(`الإشعارات، ${count} غير مقروءة`, `Notifications, ${count} unread`) : t('الإشعارات', 'Notifications')}>
        <Bell className="size-5" aria-hidden />
        {count > 0 && <span aria-hidden className="absolute top-1 end-1 grid h-5 min-w-5 place-items-center rounded-full bg-critical px-1 text-[11px] font-bold text-white num">{count > 9 ? '9+' : count}</span>}
      </button>
      {open && (
        <div id="bell-menu" className="absolute end-0 top-12 z-50 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-line bg-surface text-ink shadow-[var(--shadow-raised)]">
          <p className="border-b border-line px-4 py-3 font-bold text-navy">{t('الإشعارات', 'Notifications')}</p>
          {latest.length ? (
            <ul className="max-h-[min(24rem,60dvh)] divide-y divide-line overflow-y-auto">
              {latest.map((n) => (
                <li key={n.id}>
                  <button type="button" onClick={() => go(n.caseId ? `${base}/cases/${n.caseId}` : `${base}/notifications`, n.caseId)}
                    className={cn('flex w-full gap-3 px-4 py-3 text-start hover:bg-sky-50', !n.read && 'bg-teal-50/60')}>
                    <span aria-hidden className={cn('mt-2 size-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-teal')} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-navy">{l(n.title)}{!n.read && <span className="sr-only">{t(' — غير مقروء', ' — unread')}</span>}</span>
                      <span className="block truncate text-sm text-ink-muted">{l(n.body)}</span>
                      <span className="block text-xs text-ink-muted">{fmtRelative(n.at, prefs.lang)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="px-4 py-6 text-sm text-ink-muted">{t('لا توجد إشعارات.', 'No notifications.')}</p>}
          <Link to={`${base}/notifications`} onClick={() => setOpen(false)} className="block border-t border-line px-4 py-3 text-center text-sm font-semibold text-teal-600 hover:bg-sky-50">
            {t('عرض كل الإشعارات', 'View all notifications')}
          </Link>
        </div>
      )}
    </div>
  );
}

/** Keeps --portal-head equal to the sticky header height (used by sticky side panels). */
function useHeaderHeight() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const set = () => document.documentElement.style.setProperty('--portal-head', `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return ref;
}

function PortalShell({ nav, children, label, tone = 'light', recipients, base, bellCount, sub, footer }: { nav: NavItem[]; children: ReactNode; label: string; tone?: 'light' | 'dark'; recipients: string[]; base: string; bellCount: number; sub?: ReactNode; footer?: ReactNode }) {
  const { t } = usePrefs();
  useRouteFocus();
  const head = useHeaderHeight();
  const dark = tone === 'dark';
  return (
    <div className="min-h-dvh">
      <SkipLink />
      <header ref={head} className={cn('sticky top-0 z-40 border-b', dark ? 'border-navy-700 bg-navy text-white' : 'border-line bg-surface')}>
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link to={nav[0].to} aria-label={t('الرئيسية', 'Home')}>{dark ? <Logo variant="light" size="sm" /> : <Logo size="sm" />}</Link>
            {sub && <span className={cn('hidden sm:inline-block border-s ps-3 text-sm font-semibold', dark ? 'border-white/20 text-sky' : 'border-line text-ink-muted')}>{sub}</span>}
          </div>
          <div className={cn('flex items-center gap-0.5', dark && '[&>button]:text-white [&>div>button]:text-white [&>button:hover]:bg-white/10')}>
            <A11yHeaderButton />
            <LangToggle dark={dark} />
            <NotificationBell recipients={recipients} base={base} count={bellCount} dark={dark} />
            <UserMenu dark={dark} />
          </div>
        </div>
        <nav aria-label={label} className={cn('border-t', dark ? 'border-navy-700' : 'border-line')}>
          <ul className="mx-auto flex max-w-[1200px] gap-1 overflow-x-auto px-3 sm:px-5">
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
      <main id="main" className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6">{children}</main>
      {footer}
    </div>
  );
}

export function CustomerLayout() {
  const { t } = usePrefs();
  const { user } = useAuth();
  const unread = useUnread(user ? [user.id] : []);
  const nav: NavItem[] = [
    { to: '/app', end: true, label: t('الرئيسية', 'Home'), icon: <Home className="size-4" aria-hidden /> },
    // the written & voice assistants are reached only from the two cards on the home page
    { to: '/app/cases', end: true, label: t('الحالات النشطة', 'Active cases'), icon: <FileText className="size-4" aria-hidden /> },
    { to: '/app/cases/previous', label: t('الحالات السابقة', 'Previous cases'), icon: <History className="size-4" aria-hidden /> },
    { to: '/app/notifications', label: t('الإشعارات', 'Notifications'), icon: <Bell className="size-4" aria-hidden />, badge: unread },
    { to: '/app/profile', label: t('الملف الشخصي', 'Profile'), icon: <UserRound className="size-4" aria-hidden /> },
    { to: '/app/settings', label: t('الإعدادات', 'Settings'), icon: <Settings className="size-4" aria-hidden /> },
  ];
  return (
    <RequireRole roles={['customer']}>
      <PortalShell nav={nav} label={t('تنقل بوابة العميل', 'Customer navigation')} recipients={user ? [user.id] : []} base="/app" bellCount={unread} sub={t('بوابة العميل', 'Customer portal')}>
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
  // preventive requests waiting for this provider's next step (always visible: receiving them is not a premium feature)
  const coordOpen = (s.intelligence?.coordination ?? []).filter((r) => r.providerId === user?.orgId && ['sent', 'acknowledged', 'reviewing'].includes(r.status)).length || undefined;
  // notifications live in the header bell
  const nav: NavItem[] = [
    { to: '/org', end: true, label: t('الحالات', 'Cases'), icon: <Inbox className="size-4" aria-hidden /> },
    { to: '/org/tasks', label: t('مهام التعاون', 'Collaboration tasks'), icon: <ListChecks className="size-4" aria-hidden /> },
    { to: '/org/intelligence', label: t('الرصد الاستباقي', 'Proactive monitoring'), icon: <Radar className="size-4" aria-hidden />, badge: coordOpen },
  ];
  return (
    <RequireRole roles={['provider', 'intermediary']}>
      <PortalShell nav={nav} label={t('تنقل بوابة مقدمي الخدمة والمنصات', 'Providers & Platforms Portal navigation')} recipients={user?.orgId ? [user.orgId] : []} base="/org" bellCount={unread}
        sub={<span className="inline-flex items-center gap-2">{user?.orgId && l(orgName(s, user.orgId))}<Badge tone={isIntermediary ? 'info' : 'teal'}>{isIntermediary ? t('منصة وساطة', 'Mediation platform') : t('مقدم خدمة', 'Service provider')}</Badge></span>}>
        <Outlet />
      </PortalShell>
    </RequireRole>
  );
}

/** Per-route header of the oversight dashboard. Pages with their own <h1> (legacy tools) get a plain caption. */
function useRegulatorMeta() {
  const { t } = usePrefs();
  const { pathname } = useLocation();
  const p = pathname.replace(/\/+$/, '');
  const M: Record<string, [string, string]> = {
    '/regulator': [t('لوحة الرقابة · الجهة التنظيمية', 'Oversight dashboard · Regulator'), t('نظرة وطنية على أداء الجهات واستمرارية الخدمة', 'A national view of entity performance and service continuity')],
    '/regulator/map': [t('خريطة البلاغات', 'Reports map'), t('كثافة البلاغات المتكررة حسب المنطقة ونوع المشكلة والجهة', 'Density of recurring reports by region, issue type and entity')],
    '/regulator/alerts': [t('تنبيهات الرقابة', 'Oversight alerts'), t('تجاوز مهلة الحل، وتجاوز مهلة الاستلام، والارتفاعات غير الطبيعية فقط', 'Resolution overdue, acceptance overdue and abnormal spikes only')],
    '/regulator/ranking': [t('ترتيب أداء مقدمي الخدمة', 'Service provider performance ranking'), t('مقارنة أداء الجهات المرتبطة بمعايير موحدة', 'Comparing linked entities against unified criteria')],
    '/regulator/shared': [t('الحالات المشتركة', 'Shared cases'), t('حالات مقسّمة بين منصة وساطة ومزود خدمة مع حالة كل جزء بالتوازي', 'Cases split between a mediation platform and a provider, each part tracked in parallel')],
    '/regulator/reports': [t('التقارير', 'Reports'), t('تقارير شهرية وربعية جاهزة للتحميل', 'Monthly and quarterly reports ready to download')],
    '/regulator/intelligence': [t('مؤشرات الرصد الاستباقي', 'Proactive risk indicators'), t('تقييمات محسوبة من بيانات العرض — منفصلة عن الإحصاءات الوطنية الثابتة', 'Assessments calculated from the demo data — separate from the static national statistics')],
  };
  const m = M[p];
  return m ? { title: m[0], sub: m[1], h1: true } : { title: t('لوحة الرقابة والتشغيل', 'Oversight & operations'), sub: '', h1: false };
}

function RegulatorShell({ nav, tools, recipients, bellCount, children }: { nav: NavItem[]; tools: NavItem[]; recipients: string[]; bellCount: number; children: ReactNode }) {
  const { t } = usePrefs();
  useRouteFocus();
  const head = useHeaderHeight();
  const meta = useRegulatorMeta();
  const link = (n: NavItem) => (
    <li key={n.to}>
      <NavLink to={n.to} end={n.end}
        className={({ isActive }) => cn('flex min-h-11 items-center gap-3 whitespace-nowrap rounded-md px-3 text-sm font-semibold transition-colors',
          isActive ? 'bg-white/12 text-white' : 'text-brand-lteal hover:bg-white/6 hover:text-white')}>
        {({ isActive }) => (<>
          <span aria-hidden className={cn('size-1.5 shrink-0', isActive ? 'bg-brand-lteal' : 'bg-current opacity-50')} />
          <span className="flex-1">{n.label}</span>
          {!!n.badge && <span className="num rounded-full bg-critical px-1.5 text-xs text-white">{n.badge}</span>}
        </>)}
      </NavLink>
    </li>
  );
  return (
    <div className="min-h-dvh lg:flex">
      <SkipLink />
      <aside className="bg-brand-navy text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-64 lg:shrink-0 lg:flex-col">
        <div className="flex items-center gap-3 px-5 py-4 lg:block lg:py-6">
          <Link to="/regulator" aria-label={t('النظرة العامة', 'Overview')}><Logo variant="light" size="sm" /></Link>
          <p className="text-sm font-semibold text-brand-lteal lg:mt-3">{t('لوحة الرقابة والتشغيل', 'Oversight & operations')}</p>
        </div>
        <nav aria-label={t('تنقل لوحة الرقابة والتشغيل', 'Oversight & operations navigation')} className="px-3 pb-3 lg:flex-1 lg:overflow-y-auto">
          <ul className="flex gap-1 overflow-x-auto lg:block lg:space-y-1 lg:overflow-visible">{nav.map(link)}</ul>
          <p className="mt-6 hidden px-3 pb-2 text-xs font-semibold text-brand-lteal/80 lg:block">{t('أدوات التشغيل', 'Operations tools')}</p>
          <ul className="mt-1 flex gap-1 overflow-x-auto lg:block lg:space-y-1 lg:overflow-visible">{tools.map(link)}</ul>
        </nav>
        <p className="hidden border-t border-white/10 px-5 py-4 text-xs leading-relaxed text-brand-lteal lg:block">
          {t('بيانات مجمّعة ومجهولة الهوية · بدون أي بيانات شخصية للعملاء', 'Aggregated, anonymized data · no personal customer data')}
        </p>
      </aside>
      <div className="min-w-0 flex-1 bg-canvas">
        <header ref={head} className="sticky top-0 z-40 border-b border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-8">
            <div className="min-w-0">
              {meta.h1 ? <h1 data-page-title className="text-xl font-bold text-brand-navy">{meta.title}</h1> : <p className="text-xl font-bold text-brand-navy">{meta.title}</p>}
              {meta.sub && <p className="mt-0.5 text-sm text-ink-muted">{meta.sub}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <Badge tone="high" className="me-2">{t('بيانات تجريبية', 'Demo data')}</Badge>
              <A11yHeaderButton />
              <LangToggle />
              <NotificationBell recipients={recipients} base="/regulator" count={bellCount} />
              <UserMenu />
            </div>
          </div>
        </header>
        <main id="main" className="mx-auto max-w-[1400px] px-4 py-6 sm:px-8">{children}</main>
      </div>
    </div>
  );
}

/** Oversight & operations portal — shared components, separate permissions for WASL operations and regulatory reviewers. */
export function RegulatorLayout() {
  const { t } = usePrefs();
  const { user } = useAuth();
  const recipients = user?.orgId ? [user.orgId] : [];
  const unread = useUnread(recipients);
  const s = useAppState();
  const ops = can(user, 'routing.review');
  // badge = items this role can act on
  const pending = ops
    ? s.cases.filter((c) => c.status !== 'resolved' && (c.reviews ?? []).some((r) => r.status === 'pending')).length
    : s.cases.filter((c) => c.escalated && !c.escalationReviewed && c.status !== 'resolved').length;
  const nav: NavItem[] = [
    { to: '/regulator', end: true, label: t('النظرة العامة', 'Overview'), icon: null },
    { to: '/regulator/map', label: t('خريطة البلاغات', 'Reports map'), icon: null },
    { to: '/regulator/alerts', label: t('تنبيهات الرقابة', 'Oversight alerts'), icon: null },
    { to: '/regulator/ranking', label: t('ترتيب أداء مقدمي الخدمة', 'Provider performance ranking'), icon: null },
    { to: '/regulator/shared', label: t('الحالات المشتركة', 'Shared cases'), icon: null },
    { to: '/regulator/reports', label: t('التقارير', 'Reports'), icon: null },
    { to: '/regulator/intelligence', label: t('مؤشرات الرصد الاستباقي', 'Proactive risk indicators'), icon: null },
  ];
  const tools: NavItem[] = [
    { to: '/regulator/review', label: ops ? t('مراجعة طلبات إعادة الإسناد', 'Reassignment request review') : t('المراجعة والتصعيد', 'Review & escalation'), icon: null, badge: pending },
    { to: '/regulator/cases', label: t('سجل الحالات', 'Case records'), icon: null },
    { to: '/regulator/incidents', label: t('الأعطال المشتركة', 'Shared incidents'), icon: null },
  ];
  return (
    <RequireRole roles={['regulator', 'operations']}>
      <RegulatorShell nav={nav} tools={tools} recipients={recipients} bellCount={unread}>
        <Outlet />
      </RegulatorShell>
    </RequireRole>
  );
}

/** The note shown on the government sign-in page and in the portal footer. */
export function GovSecurityNote({ className }: { className?: string }) {
  const { t } = usePrefs();
  return (
    <p className={cn('flex items-center gap-2 text-sm font-medium text-navy', className)}>
      <Lock className="size-4 shrink-0" aria-hidden />
      {t('بيانات الجهة تظهر لحسابات الجهة فقط — في هذا النموذج الأولي تُطبَّق الصلاحيات داخل المتصفح لأغراض العرض، وليست حماية بمستوى الإنتاج.', 'Organization data is shown only to the organization’s accounts — in this prototype, permissions are enforced in the browser for demonstration, not as production-grade protection.')}
    </p>
  );
}

/** Government portal — IT teams of (fictional) government entities raise and follow connectivity cases for their sites. */
export function GovLayout() {
  const { t } = usePrefs();
  const { user } = useAuth();
  const s = useAppState();
  const recipients = user ? [user.id] : [];
  const unread = useUnread(recipients);
  const entity = (s.gov ?? []).find((e) => e.id === user?.orgId);
  const nav: NavItem[] = [
    { to: '/government', end: true, label: t('الرئيسية', 'Home'), icon: <Home className="size-4" aria-hidden /> },
    { to: '/government/sites', label: t('مواقع الجهة', 'Entity sites'), icon: <MapPin className="size-4" aria-hidden /> },
    { to: '/government/intelligence', label: t('الرصد الاستباقي', 'Proactive monitoring'), icon: <Radar className="size-4" aria-hidden /> },
    { to: '/government/new', label: t('رفع حالة', 'Raise a case'), icon: <FilePlus2 className="size-4" aria-hidden /> },
    { to: '/government/cases', label: t('حالاتي', 'My cases'), icon: <FileText className="size-4" aria-hidden /> },
    { to: '/government/providers', label: t('مقارنة المزودين', 'Provider comparison'), icon: <Scale className="size-4" aria-hidden /> },
    { to: '/government/reports', label: t('التقارير', 'Reports'), icon: <BarChart3 className="size-4" aria-hidden /> },
  ];
  return (
    <RequireRole roles={['government']}>
      <PortalShell nav={nav} label={t('تنقل بوابة المؤسسات والجهات الحكومية', 'Enterprise & Government Portal navigation')} recipients={recipients} base="/government" bellCount={unread}
        sub={<span className="inline-flex items-center gap-2"><Building2 className="size-4" aria-hidden />{entity ? t(entity.name.ar, entity.name.en) : t('بوابة المؤسسات والجهات الحكومية', 'Enterprise & Government Portal')}<Badge tone="teal">{t('فريق تقنية المعلومات', 'IT team')}</Badge></span>}
        footer={(
          <footer className="border-t border-line bg-surface">
            <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2 px-4 py-4 sm:px-6">
              <GovSecurityNote />
              <p className="text-xs text-ink-muted">{t('نموذج أولي — جميع الجهات والمواقع والعقود خيالية.', 'Prototype — all entities, sites and contracts are fictional.')}</p>
            </div>
          </footer>
        )}>
        <Outlet />
      </PortalShell>
    </RequireRole>
  );
}
