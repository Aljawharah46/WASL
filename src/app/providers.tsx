import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { L, Lang, User } from '../types';
import { useAppState } from '../store/store';
import { services, type Actor } from '../services';
import { SESSION_KEY } from '../services/mock/services';
import { IS_DEMO, appKey, appStorage } from '../demo/demoMode';

/* ------------------------------------------------------------ preferences */
export type TextScale = 100 | 110 | 125 | 150 | 175;
export type ContrastMode = 'off' | 'light' | 'dark';
export type SaturationMode = 'off' | 'low' | 'high' | 'gray';
export type AlignMode = 'off' | 'right' | 'center' | 'left';
export type Level = 0 | 1 | 2 | 3;

/** Settings owned by the accessibility panel ("وصول"). Reset restores exactly these. */
export interface A11yPrefs {
  contrast: ContrastMode;
  saturation: SaturationMode;
  textScale: TextScale;
  lineHeight: Level;
  letterSpacing: Level;
  wordSpacing: Level;
  align: AlignMode;
  highlightLinks: boolean;
  highlightHeadings: boolean;
  hideImages: boolean;
  reduceMotion: boolean;
  bigCursor: boolean;
  dyslexiaFont: boolean;
  textHints: boolean;
  panelLarge: boolean;
  panelLang: Lang;
}

const osReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const a11yDefaults = (): A11yPrefs => ({
  contrast: 'off', saturation: 'off', textScale: 100, lineHeight: 0, letterSpacing: 0, wordSpacing: 0, align: 'off',
  highlightLinks: false, highlightHeadings: false, hideImages: false,
  reduceMotion: osReducedMotion(), // respect the operating-system preference by default
  bigCursor: false, dyslexiaFont: false, textHints: false, panelLarge: false, panelLang: 'ar',
});

export interface Prefs extends A11yPrefs {
  lang: Lang;
  speechRate: number;
  speechPitch: number;
  /** chosen speech-synthesis voice per language ('' = automatic: best Saudi Arabic / English voice) */
  voiceAr: string;
  voiceEn: string;
  demoPanel: boolean; // judging controls visibility (hidden during presentation)
}
const PREFS_KEY = appKey('wasl.prototype.prefs');
const defaults = (): Prefs => ({ ...a11yDefaults(), lang: 'ar', speechRate: 1, speechPitch: 1, voiceAr: '', voiceEn: '', demoPanel: true });

function loadPrefs(): Prefs {
  try {
    const raw = JSON.parse(appStorage?.getItem(PREFS_KEY) ?? '{}') as Record<string, unknown>;
    // migrate settings saved by earlier versions (textSize / highContrast)
    if (typeof raw.textSize === 'string' && raw.textScale === undefined) raw.textScale = ({ lg: 110, xl: 125 } as Record<string, number>)[raw.textSize] ?? 100;
    if (raw.highContrast === true && raw.contrast === undefined) raw.contrast = 'light';
    delete raw.textSize; delete raw.highContrast;
    return { ...defaults(), ...(raw as Partial<Prefs>) };
  } catch { return defaults(); }
}

interface Ctx {
  prefs: Prefs;
  setPrefs: (p: Partial<Prefs>) => void;
  /** restore only the accessibility-panel settings (language, voice and demo settings are kept) */
  resetA11y: () => void;
  t: (ar: string, en: string) => string;
  l: (x: L | undefined) => string;
  announce: (msg: string, assertive?: boolean) => void;
}
const PrefsCtx = createContext<Ctx | null>(null);

/** Line-height presets: the site default is already 1.7, so the levels start above it. */
export const LINE_HEIGHTS = [1.85, 2.1, 2.35] as const;

/**
 * Reflect the accessibility settings on <html>: classes / data attributes drive the CSS in
 * index.css; colour filters go on the root element (which keeps position:fixed working).
 * The panel gets the inverse filter (--a11y-counter) so it stays legible.
 */
function applyA11y(h: HTMLElement, p: Prefs) {
  h.style.fontSize = p.textScale === 100 ? '' : `${p.textScale}%`;
  h.classList.toggle('hc', p.contrast !== 'off');
  h.classList.toggle('a11y-dark', p.contrast === 'dark');
  h.classList.toggle('reduce-motion', p.reduceMotion);
  h.classList.toggle('motion-ok', !p.reduceMotion && osReducedMotion());
  h.classList.toggle('a11y-links', p.highlightLinks);
  h.classList.toggle('a11y-headings', p.highlightHeadings);
  h.classList.toggle('a11y-noimg', p.hideImages);
  h.classList.toggle('a11y-cursor', p.bigCursor);
  h.classList.toggle('a11y-dyslexia', p.dyslexiaFont);
  const data: Record<string, string | null> = {
    a11yLh: p.lineHeight ? String(p.lineHeight) : null,
    a11yLs: p.letterSpacing ? String(p.letterSpacing) : null,
    a11yWs: p.wordSpacing ? String(p.wordSpacing) : null,
    a11yAlign: p.align !== 'off' ? p.align : null,
  };
  for (const [k, v] of Object.entries(data)) { if (v) h.dataset[k] = v; else delete h.dataset[k]; }
  if (p.lineHeight) h.style.setProperty('--a11y-lh', String(LINE_HEIGHTS[p.lineHeight - 1])); else h.style.removeProperty('--a11y-lh');
  const sat = { off: 1, low: 0.5, high: 1.6, gray: 0 }[p.saturation];
  const f: string[] = [], inv: string[] = [];
  if (p.contrast === 'dark') { f.push('invert(1)', 'hue-rotate(180deg)'); }
  if (sat !== 1) f.push(sat === 0 ? 'grayscale(1)' : `saturate(${sat})`);
  // inverse, in reverse order (grayscale cannot be undone: the panel shows states by fill + text too)
  if (sat !== 1 && sat !== 0) inv.push(`saturate(${1 / sat})`);
  if (p.contrast === 'dark') inv.push('hue-rotate(-180deg)', 'invert(1)');
  h.style.filter = f.join(' ');
  if (inv.length) h.style.setProperty('--a11y-counter', inv.join(' ')); else h.style.removeProperty('--a11y-counter');
}

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, set] = useState<Prefs>(loadPrefs);
  const [polite, setPolite] = useState('');
  const [assertive, setAssertive] = useState('');
  const timer = useRef<number>(0);

  useEffect(() => {
    const h = document.documentElement;
    h.lang = prefs.lang;
    h.dir = prefs.lang === 'ar' ? 'rtl' : 'ltr';
    applyA11y(h, prefs);
    try { appStorage?.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* ignore */ }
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
    resetA11y: () => set((old) => ({ ...old, ...a11yDefaults() })),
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
    const h = (e: StorageEvent) => { if (!IS_DEMO && e.key === SESSION_KEY && e.storageArea === appStorage) setUid(e.newValue); /* a demo tab never follows other windows */ };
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
  role === 'customer' ? '/app' : role === 'government' ? '/government' : role === 'regulator' || role === 'operations' ? '/regulator' : '/org';
