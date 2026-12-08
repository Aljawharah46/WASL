/**
 * JUDGING / DEMO CONTROL — not part of the product experience.
 * Role switching, overdue simulation, demo deadlines and reset.
 * Hide with the "Hide" button or Ctrl+Shift+D (also re-shows it). URL ?demo=off hides it too.
 * No floating button by default (it would cover content): open it from the profile menu in the portals,
 * or add ?demo=1 to any URL to show the floating button for this browser session.
 */
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { EyeOff, FlaskConical, RotateCcw, TimerOff, Users, X } from 'lucide-react';
import { homeFor, useAuth, usePrefs } from '../../app/providers';
import { store, useAppState } from '../../store/store';
import { services } from '../../services';
import { DEMO_ACCOUNTS } from '../../data/orgs';
import { Button } from '../ui';
import { cn } from '../../lib/utils';
import type { Priority } from '../../types';
import { DEMO_OPEN } from '../../layouts/Layouts';
import { DEMO_ROLES, IS_DEMO, exitDemo, type DemoRole } from '../../demo/demoMode';

/** Public pages with the floating help (right) and accessibility (left) buttons. */
const HOME_PATHS = ['/', '/entities', '/journey', '/login', '/register', '/org/login'];
const FLOAT_KEY = 'wasl.demo.float';

export function DemoControl() {
  const { pathname } = useLocation();
  const { prefs, setPrefs, t, announce } = usePrefs();
  const { loginAsDemo, logout, user } = useAuth();
  const s = useAppState();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [caseId, setCaseId] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [floatOk, setFloatOk] = useState(() => sessionStorage.getItem(FLOAT_KEY) === '1');

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('demo');
    if (q === 'off') setPrefs({ demoPanel: false });
    if (q === 'on') setPrefs({ demoPanel: true });
    // demo mode (?demo=1) has its own banner with the tools button, so no floating button there
    if (q === '1') { setPrefs({ demoPanel: true }); if (!IS_DEMO) { sessionStorage.setItem(FLOAT_KEY, '1'); setFloatOk(true); } }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const o = () => setOpen(true);
    window.addEventListener(DEMO_OPEN, o);
    return () => window.removeEventListener(DEMO_OPEN, o);
  }, []);

  const active = s.cases.filter((c) => c.status !== 'resolved').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  useEffect(() => { if (!active.find((c) => c.id === caseId)) setCaseId(active[0]?.id ?? ''); }, [active, caseId]);

  if (!prefs.demoPanel) return null;
  if (!open && !floatOk) return null;

  const roles = IS_DEMO ? Object.values(DEMO_ROLES).map((r) => ({ email: r.email, label: t(r.ar, r.en) })) : [
    { email: DEMO_ACCOUNTS.customer, label: t('العميل — نورة', 'Customer — Noura') },
    { email: DEMO_ACCOUNTS.provider, label: t('مقدم الخدمة — سحاب', 'Provider — Sahab') },
    { email: DEMO_ACCOUNTS.infrastructure, label: t('مقدم خدمة — ركيزة', 'Provider — Rakeezah') },
    { email: DEMO_ACCOUNTS.intermediary, label: t('منصة الوساطة — رابط', 'Mediation — Rabet') },
    { email: DEMO_ACCOUNTS.operations, label: t('عمليات وصل — مراجعة الاختصاص', 'WASL operations — routing review') },
    { email: DEMO_ACCOUNTS.regulator, label: t('مراجع تنظيمي', 'Regulatory reviewer') },
  ];
  const switchTo = async (email: string) => {
    // demo mode: the role key in the URL decides the account, so switch by navigating with the new key
    const key = IS_DEMO ? (Object.keys(DEMO_ROLES) as DemoRole[]).find((k) => DEMO_ROLES[k].email === email) : undefined;
    if (key) { announce(t(`تم التبديل إلى ${DEMO_ROLES[key].ar}`, `Switched to ${DEMO_ROLES[key].en}`)); nav(`${DEMO_ROLES[key].home}?demo=1&role=${key}`); return; }
    const u = await loginAsDemo(email);
    announce(t(`تم التبديل إلى ${u.name}`, `Switched to ${u.name}`));
    nav(homeFor(u.role));
  };

  return (
    <div className={cn('no-print fixed z-[60]', HOME_PATHS.includes(pathname) ? 'bottom-28 right-4 md:bottom-32' : 'bottom-4 start-4')}>
      {open ? (
        <section aria-label={t('لوحة التحكم التجريبية', 'Demo control panel')}
          className="w-[min(22rem,calc(100vw-2rem))] max-h-[80vh] overflow-y-auto rounded-2xl border-2 border-dashed border-high/60 bg-surface p-4 shadow-[var(--shadow-raised)]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-bold text-high"><FlaskConical className="size-5" aria-hidden />{t('تحكم العرض التجريبي', 'Demo control')}</h2>
            <div className="flex">
              <button type="button" className="grid size-10 place-items-center rounded-lg hover:bg-canvas" onClick={() => setPrefs({ demoPanel: false })} aria-label={t('إخفاء أدوات العرض (Ctrl+Shift+D)', 'Hide demo tools (Ctrl+Shift+D)')} title="Ctrl+Shift+D"><EyeOff className="size-5" aria-hidden /></button>
              <button type="button" className="grid size-10 place-items-center rounded-lg hover:bg-canvas" onClick={() => setOpen(false)} aria-label={t('طي اللوحة', 'Collapse panel')}><X className="size-5" aria-hidden /></button>
            </div>
          </div>
          <p className="mb-3 text-xs text-ink-muted">{t('لأغراض التحكيم فقط — ليست جزءًا من تجربة المستخدم. الدخول تجريبي وغير آمن.', 'For judging only — not part of the user experience. Demo sign-in is not secure.')}</p>

          <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-navy"><Users className="size-4" aria-hidden />{t('تبديل الدور', 'Switch role')}</h3>
          <ul className="mb-4 grid gap-1.5">
            {roles.map((r) => (
              <li key={r.email}>
                <button type="button" onClick={() => switchTo(r.email)}
                  className={cn('flex min-h-11 w-full items-center justify-between rounded-xl border px-3 text-sm font-semibold', user?.email === r.email ? 'border-navy bg-navy text-white' : 'border-line hover:bg-sky-50')}>
                  {r.label}{user?.email === r.email && <span className="text-xs">{t('الحالي', 'current')}</span>}
                </button>
              </li>
            ))}
            {user && <li><button type="button" className="min-h-10 w-full rounded-xl text-sm text-ink-muted hover:bg-canvas" onClick={() => { if (IS_DEMO) { exitDemo(); return; } logout(); nav('/'); }}>{IS_DEMO ? t('الخروج من العرض التجريبي', 'Exit demo') : t('تسجيل الخروج', 'Sign out')}</button></li>}
          </ul>

          <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-navy"><TimerOff className="size-4" aria-hidden />{t('محاكاة تجاوز المهلة', 'Simulate overdue')}</h3>
          <div className="mb-4 flex gap-2">
            <label className="sr-only" htmlFor="demo-case">{t('الحالة', 'Case')}</label>
            <select id="demo-case" className="field-input min-h-11 py-1" value={caseId} onChange={(e) => setCaseId(e.target.value)}>
              {active.map((c) => <option key={c.id} value={c.id}>{c.id}{c.overdue ? ' ⚠' : ''}</option>)}
            </select>
            <Button size="sm" variant="danger" disabled={!caseId} onClick={() => { services.cases.simulateOverdue(caseId); announce(t(`تمت محاكاة تجاوز المهلة للحالة ${caseId}`, `Simulated overdue for ${caseId}`), true); }}>
              {t('محاكاة', 'Simulate')}
            </Button>
          </div>

          <h3 className="mb-2 text-sm font-bold text-navy">{t('المهل التجريبية (بالساعات)', 'Demo deadlines (hours)')}</h3>
          <div className="mb-4 grid grid-cols-3 gap-2">
            {(['critical', 'high', 'normal'] as Priority[]).map((p) => (
              <label key={p} className="text-xs font-semibold text-ink-muted">
                {t({ critical: 'حرجة', high: 'مرتفعة', normal: 'اعتيادية' }[p], { critical: 'Critical', high: 'High', normal: 'Normal' }[p])}
                <input type="number" min={1} max={240} className="field-input mt-1 min-h-10 px-2 py-1 text-sm num" value={s.settings.deadlineHours[p]}
                  onChange={(e) => { const v = Math.max(1, Math.min(240, Number(e.target.value) || 1)); store.update((d) => { d.settings.deadlineHours[p] = v; }); }} />
              </label>
            ))}
          </div>
          <p className="mb-4 text-xs text-ink-muted">{t('تُطبّق على الحالات الجديدة والمحوّلة. ليست مهلًا تنظيمية رسمية.', 'Applied to new and transferred cases. Not official regulatory SLAs.')}</p>

          {confirmReset ? (
            <div className="rounded-xl bg-critical-bg p-3">
              <p className="mb-2 text-sm font-semibold">{t('إعادة جميع بيانات العرض إلى حالتها الأولى؟', 'Reset all demo data to its initial state?')}</p>
              <div className="flex gap-2">
                <Button size="sm" variant="danger" onClick={() => { store.reset(); setConfirmReset(false); announce(t('تمت إعادة ضبط العرض', 'Demo reset'), true); if (user) nav(homeFor(user.role)); }}>{t('نعم، إعادة الضبط', 'Yes, reset')}</Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmReset(false)}>{t('إلغاء', 'Cancel')}</Button>
              </div>
            </div>
          ) : (
            <Button size="sm" variant="outline" className="w-full" icon={<RotateCcw className="size-4" aria-hidden />} onClick={() => setConfirmReset(true)}>
              {t('إعادة ضبط العرض', 'Reset demo')}
            </Button>
          )}
        </section>
      ) : (
        <button type="button" onClick={() => setOpen(true)} aria-label={t('فتح تحكم العرض التجريبي', 'Open demo control')}
          className="flex min-h-12 items-center gap-2 rounded-full border-2 border-dashed border-high/60 bg-surface px-4 font-bold text-high shadow-[var(--shadow-raised)]">
          <FlaskConical className="size-5" aria-hidden /><span className="hidden sm:inline">{t('تحكم العرض', 'Demo')}</span>
        </button>
      )}
    </div>
  );
}
