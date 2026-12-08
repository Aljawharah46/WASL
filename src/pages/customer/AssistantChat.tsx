import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, FileText, Info, Mic, Pause, Play, RotateCcw, Send, Volume2, VolumeX } from 'lucide-react';
import { usePrefs } from '../../app/providers';
import { useAiStatus, useAssistantSession } from '../../hooks/useAssistantSession';
import { AiNotice, FallbackNotice, engineLabel } from '../../components/ai/AiNotice';
import { LIMITS } from '../../../shared/complaint';
import type { PlayHandle } from '../../services/ai/speech';
import { useSpeech } from '../../hooks/useSpeech';
import { Badge, Button, LinkButton } from '../../components/ui';
import { Symbol } from '../../components/brand/Logo';
import { services } from '../../services';
import { cn, fmtDateTime } from '../../lib/utils';
import assistantGif from '../../assets/brand/wasl-assistant.gif';
import { scriptedDemo } from '../../services/ai/client';
import { ScriptedConversation } from '../../demo/ScriptedConversation';

/** Length of one loop of wasl-assistant.gif (54 frames × 100 ms). */
const GIF_LOOP_MS = 5400;

/**
 * Animated WASL Assistant welcome (the welcome message is part of the GIF itself).
 * Shown as a compact welcome card: up to 320px on phones, 360px from the sm breakpoint, 280px in compact
 * (floating) chats — aspect ratio kept, never stretched or cropped.
 * A pause button holds the current frame (WCAG 2.2.2); with "stop motion" on, it plays once and then holds.
 */
export function AssistantWelcome({ compact }: { compact?: boolean }) {
  const { t, prefs } = usePrefs();
  const img = useRef<HTMLImageElement>(null);
  const still = useRef<HTMLCanvasElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [paused, setPaused] = useState(false);

  const hold = () => {
    const i = img.current, c = still.current;
    if (!i || !c || !i.complete) return;
    c.width = i.naturalWidth; c.height = i.naturalHeight;
    c.getContext('2d')?.drawImage(i, 0, 0); // draws the frame showing right now
    setPaused(true);
  };
  useEffect(() => {
    if (!loaded || !prefs.reduceMotion) return;
    const id = window.setTimeout(hold, GIF_LOOP_MS - 150); // let the welcome play through once
    return () => window.clearTimeout(id);
  }, [loaded, prefs.reduceMotion]);

  return (
    <figure className={cn('relative mx-auto w-full', compact ? 'max-w-[280px]' : 'max-w-[320px] sm:max-w-[360px]')}>
      <img ref={img} src={assistantGif} width={800} height={419} data-a11y-keep onLoad={() => setLoaded(true)}
        alt={t('مرحبًا، أنا مساعد وصل. يسرّني مساعدتك في توجيه طلبك للجهة المختصة ومتابعته.', "Hello, I'm the WASL Assistant. I'm happy to help route your request to the right party and follow it up.")}
        className={cn('assistant-gif block h-auto w-full rounded-2xl', paused && 'invisible')} />
      <canvas ref={still} aria-hidden className={cn('assistant-gif absolute inset-0 h-full w-full rounded-2xl', !paused && 'hidden')} />
      {loaded && (
        <button type="button" onClick={() => (paused ? setPaused(false) : hold())} aria-pressed={paused}
          aria-label={paused ? t('تشغيل الرسوم المتحركة', 'Play animation') : t('إيقاف الرسوم المتحركة مؤقتًا', 'Pause animation')}
          className="absolute bottom-2 end-2 grid size-9 place-items-center rounded-full bg-white/90 text-navy shadow-sm hover:bg-white">
          {paused ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
        </button>
      )}
    </figure>
  );
}

const STARTERS = [
  { ar: 'الإنترنت في البيت ينقطع من أيام، وتواصلت مع الشركة ولم تُحل المشكلة.', en: 'My home internet keeps cutting out for days. I contacted the company and it wasn’t fixed.' },
  { ar: 'المكالمات تنقطع في الجوال داخل البيت.', en: 'Calls keep dropping on my mobile at home.' },
  { ar: 'وصلتني فاتورة فيها رسوم 120 ريال ما أعرف عنها.', en: 'My bill has a SAR 120 charge I don’t recognise.' },
];

export function StageBar({ stage }: { stage: number }) {
  const { t } = usePrefs();
  const items = [t('وصف عام', 'Overview'), t('أسئلة مخصصة', 'Tailored questions'), t('تفاصيل إضافية', 'More details'), t('ملخص للمراجعة', 'Summary for review')];
  return (
    <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs sm:text-sm" aria-label={t('مراحل المحادثة', 'Conversation stages')}>
      {items.map((it, i) => (
        <li key={i} className="flex items-center gap-1.5" aria-current={i === stage ? 'step' : undefined}>
          <span aria-hidden className={cn('size-2 rounded-full', i <= stage ? 'bg-teal' : 'bg-line-strong')} />
          <span className={cn(i === stage ? 'font-bold text-navy' : i < stage ? 'text-teal-700' : 'text-ink-muted')}>{it}</span>
          {i < items.length - 1 && <ChevronLeft className="size-3.5 text-ink-muted ltr:rotate-180" aria-hidden />}
        </li>
      ))}
    </ol>
  );
}

export function AssistantChat() {
  const { t, prefs, l, announce } = usePrefs();
  const { draft, ensure, send, restart, thinking, stage, done, fallback } = useAssistantSession();
  const status = useAiStatus();
  const playing = useRef<PlayHandle | null>(null);
  const [text, setText] = useState('');
  const [speak, setSpeak] = useState(false);
  const [err, setErr] = useState('');
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const nav = useNavigate();
  const canSpeak = services.voice.synthesisSupported();
  const { play } = useSpeech();

  useEffect(() => { ensure(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = logRef.current; if (!el) return;
    // Keep the welcome GIF fully in view until the conversation starts; afterwards follow the newest message.
    const atStart = (draft?.messages.length ?? 0) <= 1 && !thinking;
    el.scrollTo({ top: atStart ? 0 : el.scrollHeight, behavior: prefs.reduceMotion || atStart ? 'auto' : 'smooth' });
  }, [draft?.messages.length, thinking, prefs.reduceMotion]);
  useEffect(() => () => { playing.current?.stop(); services.voice.cancel(); }, []);

  const submit = async (e?: FormEvent, value?: string) => {
    e?.preventDefault();
    const v = (value ?? text).trim();
    if (!v) { setErr(t('اكتب رسالتك أولًا', 'Type your message first')); inputRef.current?.focus(); return; }
    setErr(''); setText('');
    const reply = await send(v, 'text');
    // Read-aloud only when the user turned it on (no autoplay in written mode).
    if (reply && speak) { playing.current?.stop(); playing.current = await play(reply.text); }
    inputRef.current?.focus();
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } };

  const messages = draft?.messages ?? [];
  const onlyGreeting = messages.length <= 1;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">{t('الخطوة ١ — فهم المشكلة', 'Step 1 — Understanding the problem')}</p>
          <h1 className="type-section font-bold text-navy">{t('مساعد وصل', 'WASL Assistant')}</h1>
          <p className="mt-1 text-ink-muted">{t('صف مشكلتك بكلماتك. سيسألك المساعد سؤالًا واحدًا في كل مرة.', 'Describe your problem in your own words. The assistant asks one question at a time.')}</p>
        </div>
        <div className="flex gap-2">
          <LinkButton to="/app/voice" variant="outline" size="sm" icon={<Mic className="size-4" aria-hidden />}>{t('التحدث صوتيًا', 'Use voice')}</LinkButton>
          <Button variant="ghost" size="sm" icon={<RotateCcw className="size-4" aria-hidden />} onClick={() => { restart(); setTimeout(ensure, 0); announce(t('بدأت محادثة جديدة', 'New conversation started')); }}>{t('محادثة جديدة', 'New conversation')}</Button>
        </div>
      </div>

      <AiNotice status={status} className="mb-3" />
      {scriptedDemo() && <ScriptedConversation channel="text" />}
      <section className="card overflow-hidden" aria-label={t('المحادثة مع مساعد وصل', 'Conversation with WASL Assistant')}>
        <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-full bg-canvas p-1.5"><Symbol className="h-full" /></span>
            <div>
              <p className="font-bold text-navy">{t('مساعد وصل', 'WASL Assistant')}</p>
              <p className="text-xs text-ink-muted">{thinking ? t('يكتب الآن…', 'Typing…') : t('متصل', 'Online')}</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {canSpeak && (
              <button type="button" aria-pressed={speak} onClick={() => { setSpeak((s) => !s); if (speak) { playing.current?.stop(); services.voice.cancel(); } }}
                className={cn('inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold', speak ? 'bg-teal-600 text-white' : 'bg-canvas text-navy')}>
                {speak ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}{t('قراءة الردود', 'Read replies aloud')}
              </button>
            )}
            <Link to="/app/voice" aria-label={t('التبديل إلى المساعد الصوتي', 'Switch to voice assistant')} className="grid size-10 place-items-center rounded-xl bg-canvas text-navy hover:bg-sky-50"><Mic className="size-4" aria-hidden /></Link>
          </div>
        </header>

        <div ref={logRef} role="log" aria-live="polite" aria-relevant="additions" aria-label={t('سجل المحادثة', 'Conversation log')} className="h-[min(56vh,32rem)] space-y-3 overflow-y-auto bg-surface px-4 py-5">
          {onlyGreeting && <AssistantWelcome />}
          {messages.map((m) => (
            <div key={m.id} className={cn('flex anim-in', m.from === 'customer' ? 'justify-start' : 'justify-end',
              /* The welcome GIF already carries the greeting visually; keep the text for screen readers only. */
              onlyGreeting && m.from === 'assistant' && 'sr-only')}>
              <div className={cn('max-w-[85%] rounded-2xl px-4 py-2.5 leading-relaxed',
                m.from === 'customer' ? 'rounded-ss-md bg-navy text-white' : 'rounded-se-md bg-canvas text-ink',
                m.from === 'assistant' && done && m === messages[messages.length - 1] && 'bg-teal-600 text-white')}>
                <span className="sr-only">{m.from === 'customer' ? t('أنت: ', 'You: ') : t('مساعد وصل: ', 'WASL Assistant: ')}</span>
                {m.text}
                <span className={cn('mt-1 flex items-center gap-1 text-[11px]', m.from === 'customer' ? 'text-sky' : 'text-ink-muted', done && m === messages[messages.length - 1] && 'text-white/80')}>
                  {m.channel === 'voice' && <Mic className="size-3" aria-label={t('صوتي', 'voice')} />}
                  <time dateTime={m.at}>{fmtDateTime(m.at, prefs.lang)}</time>
                  {m.source === 'rules' && status?.ai && <span>· {t('وضع احتياطي (قواعد)', 'Fallback (rules)')}</span>}
                </span>
              </div>
            </div>
          ))}
          {thinking && (
            <div className="flex justify-end" aria-label={t('المساعد يكتب', 'Assistant is typing')}>
              <div className="flex gap-1 rounded-2xl bg-canvas px-4 py-3.5" aria-hidden>
                <span className="typing-dot size-2 rounded-full bg-teal" /><span className="typing-dot size-2 rounded-full bg-teal" /><span className="typing-dot size-2 rounded-full bg-teal" />
              </div>
            </div>
          )}
          {onlyGreeting && !thinking && (
            <div className="pt-1" /* 12px log spacing + 4px = 16px below the welcome card */>
              <p className="mb-2 text-sm font-semibold text-ink-muted">{t('أمثلة للبدء (يمكنك الكتابة بأسلوبك):', 'Examples to start (or write your own):')}</p>
              <div className="flex flex-col gap-2">
                {STARTERS.map((s, i) => (
                  <button key={i} type="button" onClick={() => submit(undefined, l(s))} className="rounded-xl border border-line px-3 py-2.5 text-start text-sm hover:border-teal hover:bg-teal-50">{l(s)}</button>
                ))}
              </div>
            </div>
          )}
        </div>

        {done ? (
          <div className="border-t border-line bg-teal-50 p-4">
            <p className="font-bold text-navy">{t('ملخص مشكلتك جاهز للمراجعة', 'Your summary is ready to review')}</p>
            <p className="text-sm text-ink-muted">{t('لن تُنشأ الحالة قبل أن تراجع الملخص وتعتمده.', 'No case is created until you review and approve the summary.')}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="lg" icon={<FileText className="size-5" aria-hidden />} onClick={() => nav('/app/review')}>{t('مراجعة الملخص', 'Review summary')}<ArrowLeft className="size-5 ltr:rotate-180" aria-hidden /></Button>
            </div>
            <form onSubmit={submit} className="mt-3 flex gap-2">
              <label htmlFor="chat-extra" className="sr-only">{t('إضافة معلومة', 'Add information')}</label>
              <input id="chat-extra" value={text} onChange={(e) => setText(e.target.value)} maxLength={LIMITS.maxMessageChars} className="field-input min-h-11" placeholder={t('أضف معلومة إن رغبت…', 'Add anything else…')} />
              <Button type="submit" variant="outline" size="sm" disabled={thinking}>{t('إضافة', 'Add')}</Button>
            </form>
          </div>
        ) : (
          <form onSubmit={submit} className="border-t border-line p-3">
            <div className="flex items-end gap-2">
              <label htmlFor="chat-input" className="sr-only">{t('اكتب رسالتك إلى مساعد وصل', 'Write your message to the WASL Assistant')}</label>
              <textarea id="chat-input" ref={inputRef} rows={2} value={text} onChange={(e) => { setText(e.target.value); if (err) setErr(''); }} onKeyDown={onKey}
                maxLength={LIMITS.maxMessageChars} className="field-input min-h-14 resize-none" placeholder={t('اكتب هنا… (Enter للإرسال)', 'Type here… (Enter to send)')}
                aria-invalid={!!err || undefined} aria-describedby={err ? 'chat-err' : 'chat-help'} disabled={thinking} />
              <Button type="submit" size="lg" className="shrink-0 px-4" disabled={thinking} aria-label={t('إرسال', 'Send')}>
                <Send className="size-5 rtl:-scale-x-100" aria-hidden />
              </Button>
            </div>
            {err ? <p id="chat-err" role="alert" className="mt-1.5 text-sm font-medium text-critical">{err}</p>
              : <p id="chat-help" className="mt-1.5 text-xs text-ink-muted">{t('Shift+Enter لسطر جديد', 'Shift+Enter for a new line')}</p>}
          </form>
        )}
        {fallback && <div className="border-t border-line px-4 py-2"><FallbackNotice reason={fallback} /></div>}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-canvas px-4 py-2.5">
          <StageBar stage={stage} />
          <Badge tone="neutral" icon={<Info className="size-3.5" aria-hidden />} className="border-dashed">{engineLabel(status, t, l)}</Badge>
        </div>
      </section>
    </div>
  );
}
