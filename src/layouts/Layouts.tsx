import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  PersonStanding, Bell, Building2, ChevronDown, ClipboardList, FileText, FlaskConical, Gauge, Home, Inbox, Languages, LogOut,
  MessageCircle, Network, Settings, ShieldCheck, UserRound, Mic, ShieldAlert, ListChecks,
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
  if (!user) {
    const to = roles.includes('regulator') || roles.includes('operations') ? '/cst-portal' : roles.includes('customer') ? '/login' : '/org/login';
    return <Navigate to={to} replace state={{ from: loc.pathname }} />;
  }
  if (!roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return <>{children}</>;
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
            <Link to="/app/settings" onClick={() => setOpen(false)} className="flex min-h-11 items-center gap-2 rounded-lg px-3 hover:bg-sky-50">
              <Settings className="size-4" aria-hidden />{t('الملف الشخصي والإعدادات', 'Profile & settings')}
            </Link>
          )}
          <button type="button" onClick={() => { setOpen(false); setPrefs({ demoPanel: true }); window.dispatchEvent(new Event(DEMO_OPEN)); }}
            className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-high hover:bg-high-bg">
            <FlaskConical className="size-4" aria-hidden />{t('تحكم العرض التجريبي', 'Demo control')}
          </button>
          <button type="button" onClick={() => { logout(); nav('/'); }} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-critical hover:bg-critical-bg">
            <LogOut className="size-4" aria-hidden />{t('تسجيل الخروج', 'Sign out')}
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

function PortalShell({ nav, children, label, tone = 'light', recipients, base, bellCount, sub }: { nav: NavItem[]; children: ReactNode; label: string; tone?: 'light' | 'dark'; recipients: string[]; base: string; bellCount: number; sub?: ReactNode }) {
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
  // two items only — notifications live in the header bell
  const nav: NavItem[] = [
    { to: '/org', end: true, label: t('الحالات', 'Cases'), icon: <Inbox className="size-4" aria-hidden /> },
    { to: '/org/tasks', label: t('مهام التعاون', 'Collaboration tasks'), icon: <ListChecks className="size-4" aria-hidden /> },
  ];
  return (
    <RequireRole roles={['provider', 'intermediary']}>
      <PortalShell nav={nav} label={t('تنقل بوابة الجهات', 'Organization navigation')} recipients={user?.orgId ? [user.orgId] : []} base="/org" bellCount={unread}
        sub={<span className="inline-flex items-center gap-2">{user?.orgId && l(orgName(s, user.orgId))}<Badge tone={isIntermediary ? 'info' : 'teal'}>{isIntermediary ? t('منصة وساطة', 'Mediation platform') : t('مقدم خدمة', 'Service provider')}</Badge></span>}>
        <Outlet />
      </PortalShell>
    </RequireRole>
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
    { to: '/regulator', end: true, label: t('نظرة عامة', 'Overview'), icon: <Gauge className="size-4" aria-hidden /> },
    { to: '/regulator/review', label: t('المراجعة والتصعيد', 'Review & escalation'), icon: <ShieldAlert className="size-4" aria-hidden />, badge: pending },
    { to: '/regulator/providers', label: t('أداء الجهات', 'Organization performance'), icon: <Building2 className="size-4" aria-hidden /> },
    { to: '/regulator/cases', label: t('الحالات', 'Cases'), icon: <ClipboardList className="size-4" aria-hidden /> },
    { to: '/regulator/incidents', label: t('الأعطال المشتركة', 'Shared incidents'), icon: <Network className="size-4" aria-hidden /> },
  ];
  return (
    <RequireRole roles={['regulator', 'operations']}>
      <PortalShell tone="dark" nav={nav} label={t('تنقل بوابة الرقابة والتشغيل', 'Oversight & operations navigation')} recipients={recipients} base="/regulator" bellCount={unread}
        sub={<span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-4" aria-hidden />{ops ? t('عمليات وصل — مراجعة الاختصاص', 'WASL operations — routing review') : t('مراجع تنظيمي — الرقابة والتصعيد', 'Regulatory reviewer — oversight & escalation')}</span>}>
        <Outlet />
      </PortalShell>
    </RequireRole>
  );
}
