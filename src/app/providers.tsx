import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { L, Lang, User } from '../types';
import { useAppState } from '../store/store';
import { services, type Actor } from '../services';

/* ------------------------------------------------------------ preferences */
export interface Prefs {
  lang: Lang;
  textSize: 'base' | 'lg' | 'xl';
  highContrast: boolean;
  reduceMotion: boolean;
  speechRate: number;
  speechPitch: number;
  /** chosen speech-synthesis voice per language ('' = automatic: best Saudi Arabic / English voice) */
  voiceAr: string;
  voiceEn: string;
  demoPanel: boolean; // judging controls visibility (hidden during presentation)
}
const PREFS_KEY = 'wasl.prototype.prefs';
const defaults: Prefs = { lang: 'ar', textSize: 'base', highContrast: false, reduceMotion: false, speechRate: 1, speechPitch: 1, voiceAr: '', voiceEn: '', demoPanel: true };

function loadPrefs(): Prefs {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') }; } catch { return defaults; }
}

interface Ctx {
  prefs: Prefs;
  setPrefs: (p: Partial<Prefs>) => void;
  t: (ar: string, en: string) => string;
  l: (x: L | undefined) => string;
  announce: (msg: string, assertive?: boolean) => void;
}
const PrefsCtx = createContext<Ctx | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, set] = useState<Prefs>(loadPrefs);
  const [polite, setPolite] = useState('');
  const [assertive, setAssertive] = useState('');
  const timer = useRef<number>(0);

  useEffect(() => {
    const h = document.documentElement;
    h.lang = prefs.lang;
    h.dir = prefs.lang === 'ar' ? 'rtl' : 'ltr';
    h.classList.toggle('hc', prefs.highContrast);
    h.classList.toggle('reduce-motion', prefs.reduceMotion);
    h.classList.toggle('text-lg-pref', prefs.textSize === 'lg');
    h.classList.toggle('text-xl-pref', prefs.textSize === 'xl');
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* ignore */ }
  }, [prefs]);

  // Ctrl+Shift+D toggles the judging demo controls
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && (e.key === 'D' || e.key === 'd')) { e.preventDefault(); set((p) => ({ ...p, demoPanel: !p.demoPanel })); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const announce = useCallback((msg: string, isAssertive = false) => {
    window.clearTimeout(timer.current);
    (isAssertive ? setAssertive : setPolite)('');
    timer.current = window.setTimeout(() => (isAssertive ? setAssertive : setPolite)(msg), 60);
  }, []);

  const value = useMemo<Ctx>(() => ({
    prefs,
    setPrefs: (p) => set((old) => ({ ...old, ...p })),
    t: (ar, en) => (prefs.lang === 'ar' ? ar : en),
    l: (x) => (x ? x[prefs.lang] : ''),
    announce,
  }), [prefs, announce]);

  return (
    <PrefsCtx.Provider value={value}>
      {children}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">{polite}</div>
      <div className="sr-only" role="alert" aria-live="assertive" aria-atomic="true">{assertive}</div>
    </PrefsCtx.Provider>
  );
}

export function usePrefs() {
  const c = useContext(PrefsCtx);
  if (!c) throw new Error('PrefsProvider missing');
  return c;
}

/* ------------------------------------------------------------------ auth */
interface AuthCtx {
  user: User | null;
  actor: Actor | null;
  login: (email: string, password: string) => Promise<User>;
  loginAsDemo: (email: string) => Promise<User>;
  register: (i: Parameters<typeof services.auth.register>[0]) => Promise<User>;
  logout: () => void;
}
const AuthContext = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const state = useAppState();
  const [uid, setUid] = useState<string | null>(() => services.auth.currentUserId());
  useEffect(() => {
    const h = (e: StorageEvent) => { if (e.key === 'wasl.prototype.session') setUid(e.newValue); };
    window.addEventListener('storage', h);
    return () => window.removeEventListener('storage', h);
  }, []);
  const user = useMemo(() => state.users.find((u) => u.id === uid) ?? null, [state.users, uid]);
  const value = useMemo<AuthCtx>(() => ({
    user,
    actor: user ? { userId: user.id, name: user.name, role: user.role, orgId: user.orgId } : null,
    login: async (e, p) => { const u = await services.auth.login(e, p); setUid(u.id); return u; },
    loginAsDemo: async (e) => { const u = await services.auth.loginAsDemo(e); setUid(u.id); return u; },
    register: async (i) => { const u = await services.auth.register(i); setUid(u.id); return u; },
    logout: () => { services.auth.logout(); setUid(null); },
  }), [user]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const c = useContext(AuthContext);
  if (!c) throw new Error('AuthProvider missing');
  return c;
}

export const homeFor = (role: User['role']) =>
  role === 'customer' ? '/app' : role === 'regulator' ? '/regulator' : '/org';
