import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ALargeSmall, AlignCenter, BookOpenText, CirclePause, Contrast, Droplets, Heading, ImageOff, Link as LinkIcon, MessageSquareText,
  Mic, MousePointer2, MoveHorizontal, PersonStanding, RotateCcw, Square, UnfoldVertical, Volume2, WholeWord, X,
} from 'lucide-react';
import { LINE_HEIGHTS, usePrefs, type Prefs } from '../../app/providers';
import { services } from '../../services';
import { loadVoices, rankVoices } from '../../services/mock/voiceService';
import { cn } from '../../lib/utils';

/* =====================================================================
   Shared state: panel open/close + the page reader (text-to-speech)
   ===================================================================== */
type ReadResult = 'ok' | 'empty' | 'unsupported' | 'novoice';
interface A11yUi {
  open: boolean;
  openPanel: () => void;
  closePanel: () => void;
  speaking: boolean;
  readPage: () => Promise<ReadResult>;
  readText: (text: string) => Promise<ReadResult>;
  stopReading: () => void;
  /** text the user had selected on the page when the panel was opened */
  selection: string;
}
const A11yCtx = createContext<A11yUi | null>(null);
export const useA11yUi = () => {
  const c = useContext(A11yCtx);
  if (!c) throw new Error('AccessibilityProvider missing');
  return c;
};

const isArabic = (s: string) => /[؀-ۿ]/.test(s);

/** Visible reading content of <main>, excluding navigation, the panel, form fields and passwords. */
function mainText(): string {
  const main = document.querySelector('#root main');
  if (!main) return '';
  const skip = 'nav, header, footer, script, style, noscript, input, textarea, select, option, [aria-hidden="true"], [hidden], [data-a11y-skip], [role="dialog"]';
  const parts: string[] = [];
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => {
      const p = n.parentElement;
      if (!p || !n.textContent?.trim() || p.closest(skip)) return NodeFilter.FILTER_REJECT;
      const cs = getComputedStyle(p);
      if (cs.display === 'none' || cs.visibility === 'hidden') return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  let lastBlock: Element | null = null;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const block = n.parentElement!.closest('p, li, h1, h2, h3, h4, h5, h6, td, th, dd, dt, label, button, a, div');
    parts.push(block !== lastBlock ? '\n' : ' ', n.textContent!.trim());
    lastBlock = block;
  }
  return parts.join('').trim();
}

const chunk = (text: string) =>
  text.split(/\n+|(?<=[.!?؟،؛])\s+/).map((c) => c.trim()).filter((c) => c.length > 1);

/** Signed-in portals: the panel opens from the header button instead of the floating launcher. */
const PORTAL = /^\/(app|org|regulator)(\/|$)|^\/government(?!\/login)(\/|$)/;

export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const { prefs } = usePrefs();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [selection, setSelection] = useState('');
  const session = useRef(0);
  const launcher = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  const stopReading = useCallback(() => { session.current++; setSpeaking(false); services.voice.cancel(); }, []);

  const readText = useCallback(async (text: string): Promise<ReadResult> => {
    if (!services.voice.synthesisSupported()) return 'unsupported';
    const chunks = chunk(text);
    if (!chunks.length) return 'empty';
    await loadVoices();
    const id = ++session.current;
    setSpeaking(true);
    const next = (i: number) => {
      if (session.current !== id) return;
      if (i >= chunks.length) { setSpeaking(false); return; }
      const ar = isArabic(chunks[i]) || (!/[a-z]/i.test(chunks[i]) && prefs.lang === 'ar');
      services.voice.speak(chunks[i], {
        lang: ar ? 'ar-SA' : 'en-US', rate: prefs.speechRate, pitch: prefs.speechPitch,
        voiceURI: (ar ? prefs.voiceAr : prefs.voiceEn) || undefined, onEnd: () => next(i + 1),
      });
    };
    // Arabic content but no Arabic voice installed → explain instead of mispronouncing
    if (isArabic(text) && !rankVoices('ar-SA').length) { session.current++; setSpeaking(false); return 'novoice'; }
    next(0);
    return 'ok';
  }, [prefs.lang, prefs.speechRate, prefs.speechPitch, prefs.voiceAr, prefs.voiceEn]);

  const readPage = useCallback(() => readText(mainText()), [readText]);

  // stop speech when the page changes and when the app unmounts
  useEffect(() => { stopReading(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => services.voice.cancel(), []);

  const openPanel = useCallback(() => {
    const sel = window.getSelection();
    const active = document.activeElement;
    opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
    const inField = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
    setSelection(sel && !sel.isCollapsed && !inField ? sel.toString().trim() : '');
    setOpen(true);
  }, []);
  const closePanel = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => (opener.current?.isConnected ? opener.current : launcher.current)?.focus());
  }, []);

  // while open: background inactive + not scrollable
  useEffect(() => {
    const root = document.getElementById('root');
    if (!open || !root) return;
    root.setAttribute('inert', '');
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => { root.removeAttribute('inert'); document.documentElement.style.overflow = prev; };
  }, [open]);

  const value = useMemo<A11yUi>(() => ({ open, openPanel, closePanel, speaking, readPage, readText, stopReading, selection }),
    [open, openPanel, closePanel, speaking, readPage, readText, stopReading, selection]);

  return (
    <A11yCtx.Provider value={value}>
      {children}
      {createPortal(
        <div className="ap-root">
          {/* in the signed-in portals the panel opens from the header, so nothing floats over content */}
          {!PORTAL.test(pathname) && <Launcher ref={launcher} hidden={open} />}
          {open && <Panel />}
        </div>,
        document.body,
      )}
    </A11yCtx.Provider>
  );
}

/* =====================================================================
   Launcher — flush with the physical left edge; widens on hover/focus
   ===================================================================== */
function Launcher({ ref, hidden }: { ref: React.Ref<HTMLButtonElement>; hidden: boolean }) {
  const { t } = usePrefs();
  const ui = useA11yUi();
  const label = t('أدوات إمكانية الوصول', 'Accessibility Tools');
  return (
    <button ref={ref} type="button" dir="ltr" onClick={ui.openPanel} aria-haspopup="dialog" aria-expanded={ui.open} aria-label={label}
      className={cn('group no-print fixed bottom-28 left-0 z-40 flex h-14 items-center overflow-hidden rounded-r-lg bg-brand-navy text-white transition-colors hover:bg-brand-deep focus-visible:outline-offset-2 md:bottom-32', hidden && 'invisible')}>
      <span className="grid size-14 shrink-0 place-items-center"><PersonStanding className="size-8" strokeWidth={2} aria-hidden /></span>
      <span aria-hidden className="max-w-0 overflow-hidden whitespace-nowrap font-medium transition-[max-width] duration-300 ease-out [@media(hover:hover)]:group-hover:max-w-64 group-focus-visible:max-w-64">
        <span className="block pr-5" dir={t('rtl', 'ltr')}>{label}</span>
      </span>
    </button>
  );
}

/* =====================================================================
   Panel
   ===================================================================== */
type Pair = [string, string];
interface Tile {
  key: string;
  icon: typeof Contrast;
  label: Pair;
  tip?: Pair;
  /** multi-level: labels of the non-default levels */
  levels?: Pair[];
  get: (p: Prefs) => number; // 0 = default/off
  set: (i: number) => Partial<Prefs> | null;
}

const TEXT_SCALES = [100, 110, 125, 150, 175] as const;
const SAT = ['off', 'low', 'high', 'gray'] as const;
const CON = ['off', 'light', 'dark'] as const;
const ALIGN = ['off', 'right', 'center', 'left'] as const;
const SPACING: Pair[] = [['قليل', 'Small'], ['متوسط', 'Medium'], ['كبير', 'Large']];

function Panel() {
  const { prefs, setPrefs, resetA11y } = usePrefs();
  const ui = useA11yUi();
  const nav = useNavigate();
  const ar = prefs.panelLang === 'ar';
  const pt = (a: string, e: string) => (ar ? a : e);
  const num = (n: number) => new Intl.NumberFormat(ar ? 'ar-SA' : 'en-US', { maximumFractionDigits: 2 }).format(n);
  const pct = (n: number) => (ar ? `${num(n)}٪` : `${n}%`);

  const dialog = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [live, setLive] = useState('');
  const say = useCallback((m: string) => { setLive(''); window.setTimeout(() => setLive(m), 50); }, []);
  const [ttsOn, setTtsOn] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [cursorMsg, setCursorMsg] = useState('');

  useEffect(() => { title.current?.focus(); }, []);

  // Escape closes; Tab stays inside the dialog
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); ui.closePanel(); return; }
    if (e.key !== 'Tab' || !dialog.current) return;
    const f = [...dialog.current.querySelectorAll<HTMLElement>('button:not([disabled]), select, [href], [tabindex="0"]')].filter((el) => el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === title.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  const tiles: Tile[] = [
    { key: 'contrast', icon: Contrast, label: ['التباين', 'Contrast'], levels: [['تباين عالٍ فاتح', 'High contrast light'], ['تباين عالٍ داكن', 'High contrast dark']],
      get: (p) => CON.indexOf(p.contrast), set: (i) => ({ contrast: CON[i] }) },
    { key: 'saturation', icon: Droplets, label: ['تشبّع الألوان', 'Saturation'], levels: [['منخفض', 'Low'], ['مرتفع', 'High'], ['تدرّج رمادي', 'Grayscale']],
      get: (p) => SAT.indexOf(p.saturation), set: (i) => ({ saturation: SAT[i] }) },
    { key: 'text', icon: ALargeSmall, label: ['حجم النص', 'Text size'], levels: TEXT_SCALES.slice(1).map((v) => [pct(v), pct(v)] as Pair),
      get: (p) => TEXT_SCALES.indexOf(p.textScale), set: (i) => ({ textScale: TEXT_SCALES[i] }) },
    { key: 'lh', icon: UnfoldVertical, label: ['تباعد الأسطر', 'Line height'], levels: LINE_HEIGHTS.map((v) => [num(v), num(v)] as Pair),
      get: (p) => p.lineHeight, set: (i) => ({ lineHeight: i as Prefs['lineHeight'] }) },
    { key: 'ls', icon: MoveHorizontal, label: ['تباعد الحروف', 'Letter spacing'], levels: SPACING,
      tip: ['يُطبَّق على النصوص اللاتينية فقط، مثل الإنجليزية وأرقام الحالات، حتى تبقى الحروف العربية متصلة', 'Applies to Latin text only (English, case IDs) so Arabic letters stay joined'],
      get: (p) => p.letterSpacing, set: (i) => ({ letterSpacing: i as Prefs['letterSpacing'] }) },
    { key: 'ws', icon: WholeWord, label: ['تباعد الكلمات', 'Word spacing'], levels: SPACING,
      get: (p) => p.wordSpacing, set: (i) => ({ wordSpacing: i as Prefs['wordSpacing'] }) },
    { key: 'align', icon: AlignCenter, label: ['محاذاة النص', 'Text align'], levels: [['يمين', 'Right'], ['وسط', 'Center'], ['يسار', 'Left']],
      tip: ['يغيّر محاذاة العناوين والفقرات فقط', 'Changes the alignment of headings and paragraphs only'],
      get: (p) => ALIGN.indexOf(p.align), set: (i) => ({ align: ALIGN[i] }) },
    { key: 'links', icon: LinkIcon, label: ['تمييز الروابط', 'Highlight links'], get: (p) => +p.highlightLinks, set: (i) => ({ highlightLinks: !!i }) },
    { key: 'headings', icon: Heading, label: ['تمييز العناوين', 'Highlight headings'], get: (p) => +p.highlightHeadings, set: (i) => ({ highlightHeadings: !!i }) },
    { key: 'images', icon: ImageOff, label: ['إخفاء الصور', 'Hide images'], tip: ['يخفي الصور والخلفيات الزخرفية ويبقي الشعار والأيقونات', 'Hides photos and decorative backgrounds; keeps the logo and icons'],
      get: (p) => +p.hideImages, set: (i) => ({ hideImages: !!i }) },
    { key: 'motion', icon: CirclePause, label: ['إيقاف الحركة', 'Stop animations'], get: (p) => +p.reduceMotion, set: (i) => ({ reduceMotion: !!i }) },
    { key: 'cursor', icon: MousePointer2, label: ['مؤشر كبير', 'Big cursor'], get: (p) => +p.bigCursor,
      set: (i) => {
        if (i && !window.matchMedia('(any-pointer: fine)').matches) {
          const m = pt('يتطلب المؤشر الكبير فأرة أو لوحة لمس، ولا يعمل على شاشات اللمس فقط.', 'The big cursor needs a mouse or trackpad; it does not apply to touch-only screens.');
          setCursorMsg(m); say(m); return null;
        }
        setCursorMsg(''); return { bigCursor: !!i };
      } },
    { key: 'dyslexia', icon: BookOpenText, label: ['خط عسر القراءة', 'Readable font'], tip: ['خط عربي واضح الحروف مع مسافات مريحة', 'A clear Arabic typeface with comfortable spacing'],
      get: (p) => +p.dyslexiaFont, set: (i) => ({ dyslexiaFont: !!i }) },
    { key: 'tts', icon: Volume2, label: ['النص إلى صوت', 'Text to speech'], get: () => +ttsOn, set: (i) => { setTtsOn(!!i); if (!i) ui.stopReading(); return {}; } },
    { key: 'voice', icon: Mic, label: ['الأوامر الصوتية', 'Voice commands'], get: () => +voiceOn, set: (i) => { setVoiceOn(!!i); return {}; } },
    { key: 'hints', icon: MessageSquareText, label: ['تلميحات النص', 'Text hints'], tip: ['يعرض شرحًا قصيرًا لعناصر مثل بوابة مقدمي الخدمة والمنصات وجواز الحالة', 'Shows short explanations for items like the Organizations portal and Case Passport'],
      get: (p) => +p.textHints, set: (i) => ({ textHints: !!i }) },
  ];

  const stateText = (tile: Tile, i: number) =>
    tile.levels ? (i ? pt(tile.levels[i - 1][0], tile.levels[i - 1][1]) : pt('افتراضي', 'Default')) : i ? pt('مفعّل', 'On') : pt('متوقف', 'Off');

  const activate = (tile: Tile) => {
    const max = tile.levels ? tile.levels.length : 1;
    const cur = tile.get(prefs);
    const next = cur >= max ? 0 : cur + 1;
    const patch = tile.set(next);
    if (!patch) return;
    if (Object.keys(patch).length) setPrefs(patch);
    say(`${pt(tile.label[0], tile.label[1])}، ${stateText(tile, next)}`);
  };

  const reset = () => {
    ui.stopReading();
    setTtsOn(false); setVoiceOn(false); setCursorMsg('');
    resetA11y();
    say(pt('تمت إعادة تعيين إعدادات الوصول', 'Accessibility settings were reset'));
  };

  const renderTile = (tile: Tile) => {
    const i = tile.get(prefs);
    const Icon = tile.icon;
    const tipId = tile.tip ? `ap-tip-${tile.key}` : undefined;
    return (
      <button key={tile.key} type="button" className="ap-tile" data-active={i > 0} onClick={() => activate(tile)}
        aria-pressed={tile.levels ? undefined : i > 0} aria-describedby={tipId} title={tile.tip ? pt(tile.tip[0], tile.tip[1]) : undefined}>
        <Icon aria-hidden strokeWidth={1.8} />
        <span>{pt(tile.label[0], tile.label[1])}</span>
        {tile.levels && (
          <>
            <span className="sr-only">، {stateText(tile, i)}</span>
            <span className="ap-tile-state" aria-hidden>{i ? stateText(tile, i) : ''}</span>
            <span className="ap-dots" aria-hidden>
              {tile.levels.map((_, k) => <span key={k} className="ap-dot" data-on={k + 1 === i} />)}
            </span>
          </>
        )}
        {tipId && <span id={tipId} className="sr-only">{pt(tile.tip![0], tile.tip![1])}</span>}
      </button>
    );
  };

  return (
    <>
      <div className="ap-overlay" onClick={ui.closePanel} aria-hidden />
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="ap-title" dir={ar ? 'rtl' : 'ltr'} lang={prefs.panelLang}
        className={cn('ap', prefs.panelLarge && 'ap-lg')} onKeyDown={onKeyDown}>
        <div className="ap-head">
          <h2 id="ap-title" ref={title} tabIndex={-1} className="ap-title"><PersonStanding aria-hidden />{pt('وصول', 'Access')}</h2>
          <label htmlFor="ap-lang" className="sr-only">{pt('لغة اللوحة', 'Panel language')}</label>
          <select id="ap-lang" className="ap-lang" value={prefs.panelLang} onChange={(e) => setPrefs({ panelLang: e.target.value as Prefs['panelLang'] })}>
            <option value="ar" lang="ar">العربية</option>
            <option value="en" lang="en">English</option>
          </select>
          <button type="button" className="ap-iconbtn" onClick={ui.closePanel} aria-label={pt('إغلاق أدوات الوصول', 'Close accessibility tools')}><X aria-hidden /></button>
        </div>

        <div className="ap-switchrow">
          <span id="ap-large-l">{pt('تكبير هذه القائمة', 'Enlarge this menu')}</span>
          <button type="button" role="switch" className="ap-switch" aria-checked={prefs.panelLarge} aria-labelledby="ap-large-l"
            onClick={() => { setPrefs({ panelLarge: !prefs.panelLarge }); say(`${pt('تكبير هذه القائمة', 'Enlarge this menu')}، ${!prefs.panelLarge ? pt('مفعّل', 'on') : pt('متوقف', 'off')}`); }} />
        </div>

        <div className="ap-body">
          <div className="ap-grid">
            {tiles.slice(0, 12).map(renderTile)}
            {cursorMsg && <p className="ap-tool ap-msg" role="note">{cursorMsg}</p>}
            {tiles.slice(12, 14).map(renderTile)}
            {ttsOn && <TtsTool pt={pt} say={say} />}
            {tiles.slice(14, 16).map(renderTile)}
            {voiceOn && <VoiceTool pt={pt} say={say} panelLang={prefs.panelLang} nav={nav} />}
          </div>
        </div>

        <div className="ap-foot">
          <button type="button" className="ap-btn ap-btn-solid" onClick={reset}><RotateCcw aria-hidden />{pt('إعادة تعيين الإعدادات', 'Reset settings')}</button>
        </div>
        <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">{live}</div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------ text to speech */
function TtsTool({ pt, say }: { pt: (a: string, e: string) => string; say: (m: string) => void }) {
  const ui = useA11yUi();
  const [msg, setMsg] = useState('');
  const explain = (r: ReadResult) => {
    const m = {
      ok: '',
      empty: pt('لا يوجد نص للقراءة.', 'There is no text to read.'),
      unsupported: pt('هذا المتصفح لا يدعم القراءة الصوتية.', 'This browser does not support speech.'),
      novoice: pt('لا يتوفر صوت عربي في هذا المتصفح. جرّب متصفح Edge أو أضف صوتًا عربيًا من إعدادات النظام.', 'No Arabic voice is available in this browser. Try Edge or add an Arabic voice in system settings.'),
    }[r];
    setMsg(m);
    if (m) say(m);
  };
  return (
    <section className="ap-tool" aria-labelledby="ap-tts-h">
      <h3 id="ap-tts-h">{pt('النص إلى صوت', 'Text to speech')}</h3>
      <p>{pt('حدّد نصًا في الصفحة قبل فتح اللوحة لقراءته، أو اقرأ محتوى الصفحة كاملًا.', 'Select text on the page before opening the panel to read it, or read the whole page.')}</p>
      {ui.speaking ? (
        <button type="button" className="ap-btn ap-btn-solid" onClick={() => { ui.stopReading(); say(pt('تم إيقاف القراءة', 'Reading stopped')); }}>
          <Square aria-hidden />{pt('إيقاف القراءة', 'Stop reading')}
        </button>
      ) : (
        <>
          <button type="button" className="ap-btn" disabled={!ui.selection} onClick={async () => explain(await ui.readText(ui.selection))}
            aria-describedby={!ui.selection ? 'ap-nosel' : undefined}>
            <Volume2 aria-hidden />{pt('قراءة النص المحدد', 'Read selected text')}
          </button>
          {!ui.selection && <p id="ap-nosel">{pt('لم يتم تحديد نص.', 'No text is selected.')}</p>}
          <button type="button" className="ap-btn" onClick={async () => explain(await ui.readPage())}>
            <BookOpenText aria-hidden />{pt('قراءة محتوى الصفحة', 'Read page content')}
          </button>
        </>
      )}
      {msg && <p className="ap-msg" role="note">{msg}</p>}
    </section>
  );
}

/* ------------------------------------------------------------ voice commands */
interface SRResultList { length: number; [i: number]: { isFinal: boolean; [j: number]: { transcript: string } } }
interface SR {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: SRResultList }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
const SRCtor = () => {
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
const normAr = (s: string) => s.toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');

function VoiceTool({ pt, say, panelLang, nav }: { pt: (a: string, e: string) => string; say: (m: string) => void; panelLang: 'ar' | 'en'; nav: (to: string) => void }) {
  const ui = useA11yUi();
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState('');
  const [msg, setMsg] = useState('');
  const rec = useRef<SR | null>(null);

  // only navigation and closing — never submit, approve or change a case
  const commands = [
    { ar: 'الصفحة الرئيسية', en: 'Home page', match: /رئيسي|home/, run: () => nav('/') },
    { ar: 'افتح بوابة الأفراد', en: 'Open individuals portal', match: /افراد|individual/, run: () => nav('/login') },
    { ar: 'افتح بوابة مقدمي الخدمة والمنصات', en: 'Open providers & platforms portal', match: /مقدمي|مزود|منصات|provider|platform/, run: () => nav('/org/login') },
    { ar: 'افتح بوابة المؤسسات والجهات الحكومية', en: 'Open enterprise & government portal', match: /مؤسسات|جهات|حكومي|enterprise|government/, run: () => nav('/government/login') },
    { ar: 'أغلق لوحة الوصول', en: 'Close access panel', match: /(اغلق|سكر|قفل).*(لوح|وصول)|close/, run: () => ui.closePanel() },
  ];

  const stop = useCallback(() => { rec.current?.abort(); rec.current = null; setListening(false); }, []);
  useEffect(() => stop, [stop]); // panel closed → stop listening

  const handle = (text: string) => {
    const n = normAr(text);
    const c = commands.find((x) => x.match.test(n));
    if (!c) { const m = pt(`لم أتعرف على الأمر: «${text}»`, `Command not recognised: "${text}"`); setMsg(m); say(m); return; }
    setMsg('');
    say(pt(`تم تنفيذ: ${c.ar}`, `Done: ${c.en}`));
    c.run();
  };

  const start = async () => {
    setMsg(''); setHeard('');
    const C = SRCtor();
    if (!C) { const m = pt('هذا المتصفح لا يدعم التعرّف على الكلام. استخدم الأزرار أدناه، أو جرّب Chrome أو Edge.', 'This browser does not support speech recognition. Use the buttons below, or try Chrome or Edge.'); setMsg(m); say(m); return; }
    try { (await services.voice.requestMicrophone()).getTracks().forEach((t) => t.stop()); }
    catch { const m = pt('لم يُسمح باستخدام الميكروفون. اسمح بالوصول إليه من إعدادات المتصفح، أو استخدم الأزرار أدناه.', 'Microphone access was not allowed. Allow it in the browser settings, or use the buttons below.'); setMsg(m); say(m); return; }
    const r = new C();
    r.lang = panelLang === 'ar' ? 'ar-SA' : 'en-US';
    r.continuous = true; r.interimResults = false;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) { const t = e.results[i][0].transcript.trim(); setHeard(t); handle(t); }
    };
    r.onerror = (e) => {
      if (e.error === 'aborted' || e.error === 'no-speech') return;
      const m = e.error === 'not-allowed' || e.error === 'service-not-allowed'
        ? pt('لم يُسمح باستخدام الميكروفون.', 'Microphone access was not allowed.')
        : pt('تعذّر التعرّف على الكلام. حاول مرة أخرى أو استخدم الأزرار.', 'Speech could not be recognised. Try again or use the buttons.');
      setMsg(m); say(m);
    };
    r.onend = () => { rec.current = null; setListening(false); };
    rec.current = r;
    try { r.start(); setListening(true); say(pt('بدأ الاستماع', 'Listening started')); } catch { setListening(false); }
  };

  return (
    <section className="ap-tool" aria-labelledby="ap-voice-h">
      <h3 id="ap-voice-h">{pt('الأوامر الصوتية', 'Voice commands')}</h3>
      {listening ? (
        <>
          <p className="ap-listening" role="status">{pt('يستمع الآن…', 'Listening…')}</p>
          <button type="button" className="ap-btn ap-btn-solid" onClick={() => { stop(); say(pt('توقف الاستماع', 'Stopped listening')); }}><Square aria-hidden />{pt('إيقاف الاستماع', 'Stop listening')}</button>
        </>
      ) : (
        <button type="button" className="ap-btn ap-btn-solid" onClick={start}><Mic aria-hidden />{pt('ابدأ الاستماع', 'Start listening')}</button>
      )}
      {heard && <p>{pt('سمعت: ', 'Heard: ')}«{heard}»</p>}
      {msg && <p className="ap-msg" role="note">{msg}</p>}
      <p>{pt('الأوامر المدعومة (يمكنك أيضًا الضغط عليها):', 'Supported commands (you can also press them):')}</p>
      <div className="ap-cmds">
        {commands.map((c) => <button key={c.en} type="button" className="ap-btn" onClick={() => { say(pt(`تم تنفيذ: ${c.ar}`, `Done: ${c.en}`)); c.run(); }}>«{pt(c.ar, c.en)}»</button>)}
      </div>
    </section>
  );
}
