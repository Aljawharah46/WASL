/**
 * DEMO MODE (recording / judging) — an isolated, fictional session.
 *
 * - Enabled by `?demo=1` on any URL; it then stays on for this browser tab (sessionStorage flag),
 *   so refreshes and in-app navigation keep it.
 * - Everything the app stores goes to sessionStorage under the `wasl.demo.` prefix: the normal
 *   prototype data, sign-in and preferences in localStorage are never read or written.
 * - The URL can only choose a ROLE KEY from the fixed table below. It can never name a user id,
 *   e-mail or organization: the account for each role is fixed in code and is always one of the
 *   existing fictional demo accounts.
 * - This is the prototype's mock sign-in (no real authentication exists in this prototype); demo
 *   mode does not touch the normal sign-in pages or their behaviour.
 */
import type { Role } from '../types';

export const DEMO_FLAG = 'wasl.demo.active';
const PREFIX = 'wasl.demo.';

export type DemoRole = 'customer' | 'provider' | 'intermediary' | 'infrastructure' | 'hospital-provider' | 'government' | 'operations' | 'regulator';

export interface DemoRoleDef { userId: string; email: string; role: Role; home: string; ar: string; en: string }

/** Fixed role → existing fictional demo account. The only accounts demo mode can open. */
export const DEMO_ROLES: Record<DemoRole, DemoRoleDef> = {
  customer: { userId: 'u-noura', email: 'customer@wasl.demo', role: 'customer', home: '/app', ar: 'الأفراد — نورة القحطاني', en: 'Individuals — Noura Al-Qahtani' },
  provider: { userId: 'u-khalid', email: 'ops@sahab.demo', role: 'provider', home: '/org', ar: 'مقدم الخدمة — سحاب للاتصالات', en: 'Provider — Sahab Telecom' },
  intermediary: { userId: 'u-abdullah', email: 'agent@rabet.demo', role: 'intermediary', home: '/org', ar: 'منصة الوساطة — رابط', en: 'Intermediary — Rabet' },
  infrastructure: { userId: 'u-layan', email: 'noc@nitaq.demo', role: 'provider', home: '/org', ar: 'البنية التحتية — ركيزة', en: 'Infrastructure — Rakeezah' },
  'hospital-provider': { userId: 'u-prov-a', email: 'noc@prov-a.demo', role: 'provider', home: '/org', ar: 'مزود الجهة الحكومية — شبكة الأفق', en: 'Institutional provider — Ofuq Network' },
  government: { userId: 'u-gov-it', email: 'it@gov-hospital.demo', role: 'government', home: '/government', ar: 'المنشآت والجهات الحكومية — المستشفى', en: 'Enterprise & government — the hospital' },
  operations: { userId: 'u-rayan', email: 'ops@wasl.demo', role: 'operations', home: '/regulator', ar: 'عمليات وصل', en: 'WASL operations' },
  regulator: { userId: 'u-hind', email: 'supervisor@regulator.demo', role: 'regulator', home: '/regulator', ar: 'الجهة التنظيمية', en: 'Regulator' },
};

export const isDemoRole = (v: string | null | undefined): v is DemoRole => !!v && Object.prototype.hasOwnProperty.call(DEMO_ROLES, v);
export const roleKeyOfUser = (userId: string | undefined | null): DemoRole | null =>
  (Object.keys(DEMO_ROLES) as DemoRole[]).find((k) => DEMO_ROLES[k].userId === userId) ?? null;

/** Default demo role for a portal path (used when the URL names none). */
export function defaultRoleForPath(path: string): DemoRole | null {
  if (path === '/app' || path.startsWith('/app/')) return 'customer';
  if (path === '/org' || path.startsWith('/org/')) return path.startsWith('/org/login') ? null : 'provider';
  if (path === '/government' || path.startsWith('/government/')) return path.startsWith('/government/login') ? null : 'government';
  if (path === '/regulator' || path.startsWith('/regulator/')) return 'regulator';
  return null;
}
/** Roles that may open a portal path. */
export function rolesForPath(path: string): Role[] | null {
  if (path === '/app' || path.startsWith('/app/')) return ['customer'];
  if (path === '/org' || path.startsWith('/org/')) return ['provider', 'intermediary'];
  if (path === '/government' || path.startsWith('/government/')) return ['government'];
  if (path === '/regulator' || path.startsWith('/regulator/')) return ['regulator', 'operations'];
  return null;
}

function ss(): Storage | null { try { return typeof window === 'undefined' ? null : window.sessionStorage; } catch { return null; } }

function detect(): boolean {
  if (typeof window === 'undefined') return false;
  const q = new URLSearchParams(window.location.search).get('demo');
  const store = ss();
  if (q === '1') { try { store?.setItem(DEMO_FLAG, '1'); } catch { /* blocked */ } return true; }
  return store?.getItem(DEMO_FLAG) === '1';
}

/** Evaluated once per page load, before the store and the session are read. */
export const IS_DEMO = detect();

/** Storage used by the app: sessionStorage (namespaced) in demo mode, localStorage otherwise. */
export const appStorage: Storage | undefined = (() => {
  try { return typeof window === 'undefined' ? undefined : IS_DEMO ? window.sessionStorage : window.localStorage; } catch { return undefined; }
})();
/** Storage key: demo keys never collide with the normal ones. */
export const appKey = (k: string) => (IS_DEMO ? PREFIX + k : k);

/**
 * Pick the demo account for this page load from the URL, BEFORE the first render, so a deep link
 * opened in a fresh browser never shows a sign-in page. Only role keys are accepted.
 */
function initialDemoSession() {
  if (!IS_DEMO || !appStorage) return;
  const url = new URL(window.location.href);
  const asked = url.searchParams.get('role');
  const key = appKey('wasl.prototype.session');
  const current = appStorage.getItem(key);
  const allowed = rolesForPath(url.pathname);
  let pick: DemoRole | null = isDemoRole(asked) ? asked : null;
  if (!pick && allowed) {
    const cur = roleKeyOfUser(current);
    pick = cur && allowed.includes(DEMO_ROLES[cur].role) ? cur : defaultRoleForPath(url.pathname);
  }
  if (pick && allowed && !allowed.includes(DEMO_ROLES[pick].role)) pick = defaultRoleForPath(url.pathname);
  if (pick) appStorage.setItem(key, DEMO_ROLES[pick].userId);
  const lang = url.searchParams.get('lang');
  if (lang === 'ar' || lang === 'en') {
    const pk = appKey('wasl.prototype.prefs');
    try { const p = JSON.parse(appStorage.getItem(pk) ?? '{}'); appStorage.setItem(pk, JSON.stringify({ ...p, lang })); } catch { /* ignore */ }
  }
}
initialDemoSession();

/** Leave demo mode: remove ONLY the demo keys of this tab, then open the normal homepage. */
export function exitDemo() {
  const store = ss();
  if (store) {
    for (const k of Object.keys(store)) if (k.startsWith(PREFIX)) store.removeItem(k);
    store.removeItem(DEMO_FLAG);
  }
  window.location.assign('/');
}

/** Remove the demo data of this tab (keeps demo mode on); the caller reloads. */
export function clearDemoData() {
  const store = ss();
  if (!store) return;
  for (const k of Object.keys(store)) if (k.startsWith(PREFIX) && k !== DEMO_FLAG) store.removeItem(k);
}

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
/**
 * Keep the recorded scenario "current": move every timestamp forward by the time elapsed since
 * the scenario was seeded. Relative times (ages, deadlines, forecast windows, the weather
 * simulation) stay exactly as they were, and actions taken during the demo are kept.
 */
export function rebaseTimestamps<T extends { seededAt: string }>(state: T, nowMs = Date.now()): boolean {
  const shift = nowMs - new Date(state.seededAt).getTime();
  if (!Number.isFinite(shift) || shift < 2 * 60_000) return false;
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return ISO.test(v) ? new Date(new Date(v).getTime() + shift).toISOString() : v;
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = walk(v[i]); return v; }
    if (v && typeof v === 'object') { for (const k of Object.keys(v)) (v as Record<string, unknown>)[k] = walk((v as Record<string, unknown>)[k]); return v; }
    return v;
  };
  walk(state);
  return true;
}
