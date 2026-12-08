/**
 * Demo mode wiring inside the router (renders nothing in normal mode, except noindex on /demo):
 *  - keeps `demo=1`, the role key and the language in the address bar on every page, so any URL
 *    can be copied and opened in a fresh browser;
 *  - switches the demo account when a link names another role key (fixed accounts only);
 *  - applies the demo-only view switches `plan=core|intelligence` and `weather=sim|live`;
 *  - shows the "fictional demo" banner with tools, reset and exit;
 *  - marks demo pages noindex.
 */
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FlaskConical, LogOut, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useAuth, usePrefs } from '../app/providers';
import { store } from '../store/store';
import { services } from '../services';
import { planOf, planTable } from '../services/intelligence/entitlements';
import { DEMO_OPEN } from '../layouts/Layouts';
import { DEMO_ROLES, IS_DEMO, clearDemoData, exitDemo, isDemoRole, roleKeyOfUser, rolesForPath } from './demoMode';

function setRobots(on: boolean) {
  let m = document.querySelector<HTMLMetaElement>('meta[name="robots"][data-demo]');
  if (on && !m) { m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex, nofollow'; m.dataset.demo = '1'; document.head.appendChild(m); }
  if (!on && m) m.remove();
}

/**
 * Deep links to expandable sections: `#<id>` opens the <details> with that id (or the ones around the
 * element), then scrolls to it. Content may render a moment later, so it retries briefly.
 */
function useHashSection(hash: string, path: string) {
  useEffect(() => {
    const id = decodeURIComponent(hash.replace(/^#/, ''));
    if (!id) return;
    let tries = 0;
    const tick = () => {
      const el = document.getElementById(id);
      if (!el) { if (++tries < 20) timer = window.setTimeout(tick, 150); return; }
      for (let d: HTMLElement | null = el; d; d = d.parentElement) if (d instanceof HTMLDetailsElement) d.open = true;
      el.scrollIntoView({ block: 'start' });
      // content above may still grow (weather, maps): keep the section aligned for a moment
      if (settle++ < 4) timer = window.setTimeout(tick, 450);
    };
    let settle = 0;
    let timer = window.setTimeout(tick, 60);
    return () => window.clearTimeout(timer);
  }, [hash, path]);
}

export function DemoSession() {
  const loc = useLocation();
  const nav = useNavigate();
  const { user, loginAsDemo } = useAuth();
  const { prefs } = usePrefs();

  useEffect(() => { setRobots(IS_DEMO || loc.pathname === '/demo'); }, [loc.pathname]);
  useHashSection(loc.hash, loc.pathname);

  // address bar ← session (role, language); URL role key → session (fixed accounts only)
  useEffect(() => {
    if (!IS_DEMO) return;
    const sp = new URLSearchParams(loc.search);
    const asked = sp.get('role');
    const allowed = rolesForPath(loc.pathname);
    if (isDemoRole(asked) && allowed?.includes(DEMO_ROLES[asked].role) && user?.id !== DEMO_ROLES[asked].userId) {
      loginAsDemo(DEMO_ROLES[asked].email).catch(() => { /* fixed account missing: keep the current one */ });
      return;
    }
    const next = new URLSearchParams(sp);
    next.set('demo', '1');
    const key = roleKeyOfUser(user?.id);
    if (key) next.set('role', key); else next.delete('role');
    next.set('lang', prefs.lang);
    if (next.toString() !== sp.toString()) nav({ pathname: loc.pathname, search: `?${next}`, hash: loc.hash }, { replace: true, state: loc.state, preventScrollReset: true });
  }, [loc.pathname, loc.search, user?.id, prefs.lang]); // eslint-disable-line react-hooks/exhaustive-deps

  // demo-only one-time switches (the same simulated actions as the on-page controls; own organization
  // only). Applied once, then removed from the address bar so later on-page changes stick on refresh.
  useEffect(() => {
    if (!IS_DEMO || !user) return;
    const sp = new URLSearchParams(loc.search);
    if (!sp.has('plan') && !sp.has('weather')) return;
    const asked = sp.get('role');
    if (isDemoRole(asked) && DEMO_ROLES[asked].userId !== user.id) return; // wait for the account switch
    const a = { id: user.id, name: user.name, role: user.role, orgId: user.orgId };
    const plan = sp.get('plan');
    if ((plan === 'core' || plan === 'intelligence') && user.orgId && ['government', 'provider', 'intermediary'].includes(user.role)
      && planOf(user.orgId, Date.now(), planTable(store.get())) !== plan) {
      try { services.intelligence.setDemoPlan(a, plan); } catch { /* not allowed for this account */ }
    }
    const w = sp.get('weather');
    if ((w === 'sim' || w === 'live') && ['government', 'operations', 'regulator'].includes(user.role)
      && !!store.get().intelligence?.weatherSimulation !== (w === 'sim')) {
      try { services.intelligence.setWeatherSimulation(a, w === 'sim'); } catch { /* not allowed for this account */ }
    }
    sp.delete('plan'); sp.delete('weather');
    nav({ pathname: loc.pathname, search: `?${sp}`, hash: loc.hash }, { replace: true, state: loc.state, preventScrollReset: true });
  }, [loc.search, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!IS_DEMO) return;
    const base = document.title.replace(/^\[[^\]]*\]\s*/, '');
    document.title = `${prefs.lang === 'ar' ? '[عرض تجريبي]' : '[Demo]'} ${base}`;
  });

  return IS_DEMO ? <DemoBanner /> : null;
}

function DemoBanner() {
  const { user } = useAuth();
  const { t, setPrefs } = usePrefs();
  const [confirm, setConfirm] = useState(false);
  const key = roleKeyOfUser(user?.id);
  return (
    <div role="region" aria-label={t('وضع العرض التجريبي', 'Demo mode')}
      className="no-print relative z-[61] border-b border-high/30 bg-high-bg text-high">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1.5 text-xs">
        <span className="inline-flex items-center gap-1.5 font-bold"><FlaskConical className="size-4" aria-hidden />{t('عرض تجريبي', 'Demo mode')}</span>
        <span className="hidden text-ink sm:inline">{t('نموذج أولي ببيانات وحسابات خيالية — ليس منصة حكومية رسمية', 'Prototype with fictional data and accounts — not an official government platform')}</span>
        <span className="text-ink sm:hidden">{t('بيانات خيالية — ليست منصة رسمية', 'Fictional data — not an official platform')}</span>
        {key && <span className="rounded-full bg-surface px-2 py-0.5 font-semibold text-navy">{t(DEMO_ROLES[key].ar, DEMO_ROLES[key].en)}</span>}
        <span className="ms-auto flex flex-wrap items-center gap-1">
          {confirm ? (
            <>
              <span className="font-semibold text-ink">{t('إعادة بيانات العرض إلى بدايتها؟', 'Reset the demo data?')}</span>
              <button type="button" className="min-h-9 rounded-lg bg-critical px-3 font-bold text-white" onClick={() => { clearDemoData(); window.location.reload(); }}>{t('نعم', 'Yes')}</button>
              <button type="button" className="min-h-9 rounded-lg px-3 font-semibold hover:bg-surface" onClick={() => setConfirm(false)}>{t('إلغاء', 'Cancel')}</button>
            </>
          ) : (
            <>
              <button type="button" className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 font-semibold hover:bg-surface" onClick={() => { setPrefs({ demoPanel: true }); window.dispatchEvent(new Event(DEMO_OPEN)); }}>
                <SlidersHorizontal className="size-4" aria-hidden />{t('أدوات العرض', 'Demo tools')}
              </button>
              <button type="button" className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 font-semibold hover:bg-surface" onClick={() => setConfirm(true)}>
                <RotateCcw className="size-4" aria-hidden />{t('إعادة الضبط', 'Reset')}
              </button>
              <button type="button" className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 font-semibold hover:bg-surface" onClick={exitDemo}>
                <LogOut className="size-4" aria-hidden />{t('خروج من العرض', 'Exit demo')}
              </button>
            </>
          )}
        </span>
      </div>
    </div>
  );
}
