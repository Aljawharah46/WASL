import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, FileText, Keyboard, Loader2, Mic, MicOff, Pause, Phone, PhoneOff, Play, RotateCcw, Square, Volume2 } from 'lucide-react';
import { usePrefs } from '../../app/providers';
import { useAssistantSession } from '../../hooks/useAssistantSession';
import { useSpeech } from '../../hooks/useSpeech';
import { VoiceSettings } from '../../components/voice/VoiceSettings';
import { Alert, Badge, Button, Card } from '../../components/ui';
import { Symbol } from '../../components/brand/Logo';
import { services } from '../../services';
import { VoiceError } from '../../services/mock/voiceService';
import { StageBar } from './AssistantChat';
import { cn } from '../../lib/utils';

type VState = 'idle' | 'requesting' | 'listening' | 'processing' | 'speaking' | 'paused';

const mmss = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

export function VoiceAssistant() {
  const { t, prefs, setPrefs, l, announce } = usePrefs();
  const { draft, ensure, send, restart, stage, done } = useAssistantSession();
  const nav = useNavigate();
  const recSupported = services.voice.recognitionSupported();
  const ttsSupported = services.voice.synthesisSupported();
  const { lang, speak: say } = useSpeech(); // ar-SA recognition & synthesis in Arabic mode

  const [inSession, setInSession] = useState(false);
  const [vs, setVs] = useState<VState>('idle');
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const [handsFree, setHandsFree] = useState(true);
  const [levels, setLevels] = useState<number[]>(() => Array(28).fill(0.06));
  const [startedAt, setStartedAt] = useState<number>(0);
  const [typed, setTyped] = useState('');

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const stopListenRef = useRef<() => void>(() => {});
  const sessionRef = useRef(false);
  const handsFreeRef = useRef(handsFree);
  handsFreeRef.current = handsFree;

  useEffect(() => { ensure(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ----------------------------------------------------- audio levels */
  const startMeter = (stream: MediaStream) => {
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const src = ctx.createMediaStreamSource(stream);
      const an = ctx.createAnalyser(); an.fftSize = 64;
      src.connect(an);
      audioCtxRef.current = ctx;
      const data = new Uint8Array(an.frequencyBinCount);
      let last = 0;
      const tick = (ts: number) => {
        rafRef.current = requestAnimationFrame(tick);
        if (ts - last < 60) return; last = ts;
        an.getByteFrequencyData(data);
        setLevels(Array.from({ length: 28 }, (_, i) => Math.max(0.06, (data[i % data.length] ?? 0) / 255)));
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch { /* meter is optional */ }
  };
  const stopMeter = () => {
    cancelAnimationFrame(rafRef.current);
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    setLevels(Array(28).fill(0.06));
  };

  /* ---------------------------------------------------------- flow */
  const speak = useCallback((text: string, then?: () => void) => {
    if (!ttsSupported) { then?.(); return; }
    setVs('speaking');
    say(text, () => { if (sessionRef.current) setVs('idle'); then?.(); });
  }, [ttsSupported, say]);

  const listen = useCallback(() => {
    if (!sessionRef.current || !recSupported) return;
    setError(''); setInterim(''); setVs('listening');
    announce(t('أستمع إليك الآن', 'Listening now'));
    const { result, stop } = services.voice.listen({ lang, onInterim: setInterim });
    stopListenRef.current = stop;
    result.then(async (text) => {
      if (!sessionRef.current) return;
      setInterim(''); setVs('processing');
      const reply = await send(text, 'voice');
      if (!reply || !sessionRef.current) return;
      const finished = reply.done;
      speak(reply.text, () => { if (sessionRef.current && handsFreeRef.current && !finished) listen(); });
    }).catch((e: VoiceError) => {
      if (!sessionRef.current) return;
      setVs('idle');
      const msg = {
        'no-speech': t('لم أسمع صوتًا. اضغط «تحدّث الآن» وحاول مرة أخرى.', 'I didn’t hear anything. Press “Speak now” and try again.'),
        denied: t('تم رفض إذن الميكروفون. يمكنك السماح به من إعدادات المتصفح أو استخدام الكتابة.', 'Microphone permission was denied. Allow it in browser settings or use typing.'),
        'no-mic': t('لم يُعثر على ميكروفون متصل بالجهاز.', 'No microphone was found.'),
        network: t('تعذّر الوصول إلى خدمة التعرّف على الكلام في المتصفح (تحتاج اتصالًا بالإنترنت). استخدم الكتابة.', 'The browser speech service is unreachable (requires internet). Please type instead.'),
        aborted: '', unsupported: t('التعرّف على الكلام غير مدعوم في هذا المتصفح.', 'Speech recognition is not supported in this browser.'),
        other: t('حدث خطأ في التعرّف على الكلام. حاول مجددًا أو استخدم الكتابة.', 'A speech recognition error occurred. Try again or type instead.'),
      }[e?.code ?? 'other'];
      if (msg) { setError(msg); announce(msg, true); }
    });
  }, [recSupported, lang, send, speak, announce, t]);

  const startSession = async () => {
    setError('');
    if (!recSupported) { setError(t('التعرّف على الكلام غير مدعوم في هذا المتصفح. جرّب Chrome أو Edge، أو استخدم الكتابة بالأسفل.', 'Speech recognition isn’t supported in this browser. Try Chrome or Edge, or type below.')); return; }
    setVs('requesting');
    try {
      const stream = await services.voice.requestMicrophone();
      streamRef.current = stream;
      startMeter(stream);
    } catch (e) {
      setVs('idle');
      const code = (e as VoiceError).code;
      const msg = code === 'denied' ? t('لم يُمنح إذن الميكروفون. لن يتم تسجيل أي صوت. يمكنك السماح به من إعدادات المتصفح، أو متابعة المحادثة كتابةً.', 'Microphone permission was not granted. Nothing is recorded. Allow it in your browser settings, or continue by typing.')
        : code === 'no-mic' ? t('لم يُعثر على ميكروفون. تأكد من توصيله أو استخدم الكتابة.', 'No microphone found. Connect one or type instead.')
        : t('تعذّر تشغيل الميكروفون في هذا المتصفح.', 'Could not start the microphone in this browser.');
      setError(msg); announce(msg, true);
      return;
    }
    sessionRef.current = true;
    setInSession(true);
    setStartedAt(Date.now());
    const d = ensure();
    const last = [...d.messages].reverse().find((m) => m.from === 'assistant');
    const opener = d.engine.done
      ? t('ملخصك جاهز للمراجعة. تقدر تروح لصفحة المراجعة وتسمعه وتعتمده.', 'Your summary is ready. Go to the review page to listen to it and approve it.')
      : last?.text ?? '';
    speak(opener, () => { if (!d.engine.done) listen(); });
  };

  const endSession = useCallback(() => {
    sessionRef.current = false;
    setInSession(false);
    stopListenRef.current();
    services.voice.cancel();
    stopMeter();
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    setVs('idle'); setInterim('');
  }, []);
  useEffect(() => () => endSession(), [endSession]);

  const lastReply = [...(draft?.messages ?? [])].reverse().find((m) => m.from === 'assistant');
  const sendTyped = async (e: FormEvent) => {
    e.preventDefault();
    if (!typed.trim()) return;
    const v = typed; setTyped('');
    stopListenRef.current();
    setVs('processing');
    const reply = await send(v, 'text');
    if (reply) speak(reply.text, () => { if (sessionRef.current && handsFreeRef.current && !reply.done) listen(); });
    else setVs('idle');
  };

  const stateLabel: Record<VState, string> = {
    idle: inSession ? t('جاهز — اضغط «تحدّث الآن»', 'Ready — press “Speak now”') : t('المحادثة الصوتية متوقفة', 'Voice session not started'),
    requesting: t('بانتظار إذن الميكروفون…', 'Waiting for microphone permission…'),
    listening: t('أستمع إليك…', 'Listening…'),
    processing: t('أعالج ما قلته…', 'Processing…'),
    speaking: t('المساعد يتحدث…', 'Assistant speaking…'),
    paused: t('متوقف مؤقتًا', 'Paused'),
  };
  const msgs = draft?.messages ?? [];
  const questions = msgs.filter((m) => m.from === 'assistant').length - 1;
  const answers = msgs.filter((m) => m.from === 'customer').length;
  const t0 = msgs[0] ? new Date(msgs[0].at).getTime() : startedAt;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">{t('تفاعل صوتي كامل يسهّل الاستخدام على كبار السن والمكفوفين', 'Full voice interaction for elderly and blind users')}</p>
          <h1 className="text-2xl md:text-3xl font-bold text-navy">{t('المساعد الصوتي الذكي', 'Voice assistant')}</h1>
        </div>
        <Button variant="ghost" size="sm" icon={<RotateCcw className="size-4" aria-hidden />} onClick={() => { endSession(); restart(); setTimeout(ensure, 0); }}>{t('محادثة جديدة', 'New conversation')}</Button>
      </div>

      {!recSupported && (
        <Alert tone="warning" className="mb-4" title={t('التعرّف على الكلام غير مدعوم في هذا المتصفح', 'Speech recognition not supported in this browser')}>
          {t('لن نتظاهر بالتسجيل. يمكنك الكتابة بالأسفل', 'We won’t pretend to record. You can type below')}{ttsSupported ? t('، وسيقرأ المساعد الردود بصوت مسموع.', ' and the assistant will read replies aloud.') : '.'}
        </Alert>
      )}
      {!ttsSupported && <Alert tone="info" className="mb-4">{t('تحويل النص إلى كلام غير مدعوم هنا؛ ستظهر الردود نصيًا.', 'Text-to-speech is not supported here; replies are shown as text.')}</Alert>}

      <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        {/* -------------------------------------------- control panel */}
        <section aria-label={t('التحكم في المحادثة الصوتية', 'Voice session controls')} className="overflow-hidden rounded-[1.25rem] bg-navy text-white">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
            <span className="flex items-center gap-2 font-bold"><span className="grid size-8 place-items-center rounded-lg bg-white p-1"><Symbol className="h-full" /></span>{t('المساعد الصوتي · وصل', 'Voice assistant · WASL')}</span>
            <Badge tone={inSession ? 'success' : 'neutral'}>{inSession ? t('مكالمة جارية', 'Session live') : t('غير متصل', 'Not connected')}</Badge>
          </div>
          <div className="flex flex-col items-center px-5 py-8 text-center">
            <p className="text-lg font-bold" role="status" aria-live="polite">{stateLabel[vs]}</p>
            {/* level meter — reflects the real microphone signal only */}
            <div className="my-6 flex h-20 items-center gap-1" aria-hidden>
              {levels.map((v, i) => (
                <span key={i} className={cn('w-1.5 rounded-full transition-[height] duration-75', vs === 'listening' ? 'bg-sky' : vs === 'speaking' ? 'bg-teal' : 'bg-white/25')}
                  style={{ height: `${vs === 'speaking' ? 20 + ((i * 37) % 50) : Math.round(v * 100)}%` }} />
              ))}
            </div>
            {interim && <p className="mb-4 max-w-sm rounded-xl bg-white/10 px-3 py-2 text-sky" aria-live="off">“{interim}”</p>}

            {!inSession ? (
              <button type="button" onClick={startSession} disabled={vs === 'requesting'}
                className="flex min-h-20 w-full max-w-xs items-center justify-center gap-3 rounded-3xl bg-white px-6 text-xl font-bold text-navy hover:bg-sky disabled:opacity-70">
                {vs === 'requesting' ? <Loader2 className="size-7 animate-spin" aria-hidden /> : <Phone className="size-7" aria-hidden />}
                {t('ابدأ المحادثة الصوتية', 'Start voice conversation')}
              </button>
            ) : (
              <div className="grid w-full max-w-xs gap-3">
                {vs === 'listening' ? (
                  <button type="button" onClick={() => stopListenRef.current()} className="flex min-h-20 items-center justify-center gap-3 rounded-3xl bg-sky px-6 text-xl font-bold text-navy anim-pulse">
                    <MicOff className="size-7" aria-hidden />{t('انتهيت من الكلام', 'I’m done speaking')}
                  </button>
                ) : (
                  <button type="button" onClick={() => { services.voice.cancel(); listen(); }} disabled={vs === 'processing' || done}
                    className="flex min-h-20 items-center justify-center gap-3 rounded-3xl bg-white px-6 text-xl font-bold text-navy hover:bg-sky disabled:opacity-60">
                    <Mic className="size-7" aria-hidden />{t('تحدّث الآن', 'Speak now')}
                  </button>
                )}
                <button type="button" onClick={endSession} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-critical px-5 text-lg font-bold text-white hover:brightness-95">
                  <PhoneOff className="size-6" aria-hidden />{t('إنهاء المحادثة', 'End conversation')}
                </button>
              </div>
            )}
            {error && <p role="alert" className="mt-4 flex max-w-sm items-start gap-2 rounded-xl bg-white p-3 text-start text-sm font-semibold text-critical"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />{error}</p>}
          </div>

          {/* playback */}
          <div className="space-y-3 border-t border-white/10 px-5 py-4">
            <p className="text-sm font-bold text-sky">{t('التحكم في الصوت', 'Playback')}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="light" size="sm" disabled={!ttsSupported || !lastReply} icon={<Volume2 className="size-4" aria-hidden />} onClick={() => lastReply && speak(lastReply.text)}>{t('إعادة آخر رد', 'Replay last reply')}</Button>
              {vs === 'paused'
                ? <Button variant="light" size="sm" icon={<Play className="size-4" aria-hidden />} onClick={() => { services.voice.resume(); setVs('speaking'); }}>{t('متابعة', 'Resume')}</Button>
                : <Button variant="light" size="sm" disabled={vs !== 'speaking'} icon={<Pause className="size-4" aria-hidden />} onClick={() => { services.voice.pause(); setVs('paused'); }}>{t('إيقاف مؤقت', 'Pause')}</Button>}
              <Button variant="light" size="sm" disabled={vs !== 'speaking' && vs !== 'paused'} icon={<Square className="size-4" aria-hidden />} onClick={() => { services.voice.cancel(); setVs('idle'); }}>{t('إيقاف', 'Stop')}</Button>
            </div>
            <label className="block text-sm">
              <span className="flex justify-between"><span>{t('سرعة القراءة', 'Speech rate')}</span><span className="num">{prefs.speechRate.toFixed(2)}×</span></span>
              <input type="range" min={0.6} max={1.4} step={0.05} value={prefs.speechRate} onChange={(e) => setPrefs({ speechRate: Number(e.target.value) })} className="mt-1 w-full accent-sky" />
            </label>
            <VoiceSettings tone="dark" />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={handsFree} onChange={(e) => setHandsFree(e.target.checked)} className="size-5 accent-sky" />
              {t('الاستماع تلقائيًا بعد كل رد (دون استخدام اليدين)', 'Listen automatically after each reply (hands-free)')}
            </label>
          </div>
        </section>

        {/* -------------------------------------------- transcript */}
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <Card className="p-3"><p className="text-xs text-ink-muted">{t('أسئلة المساعد', 'Assistant questions')}</p><p className="num text-2xl font-bold text-navy">{Math.max(0, questions)}</p></Card>
            <Card className="p-3"><p className="text-xs text-ink-muted">{t('إجابات العميل', 'Your answers')}</p><p className="num text-2xl font-bold text-navy">{answers}</p></Card>
            <Card className="p-3"><p className="text-xs text-ink-muted">{t('اكتمال المحادثة', 'Completion')}</p><p className="num text-2xl font-bold text-navy">{done ? '100' : Math.min(90, stage * 30)}%</p></Card>
          </div>
          <Card>
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="font-bold text-navy">{t('نص المكالمة', 'Transcript')}</h2>
              <span className="text-xs text-ink-muted">{t('تحويل الصوت إلى نص', 'Speech to text')}</span>
            </div>
            <ol role="log" aria-live="polite" aria-label={t('نص المحادثة', 'Conversation transcript')} className="max-h-[26rem] space-y-2 overflow-y-auto p-3">
              {msgs.map((m) => (
                <li key={m.id} className={cn('flex items-start gap-3 rounded-xl border p-3', m.from === 'customer' ? 'border-line bg-surface' : 'border-transparent bg-canvas')}>
                  <span className={cn('shrink-0 text-sm font-bold', m.from === 'customer' ? 'text-navy' : 'text-teal-600')}>{m.from === 'customer' ? t('العميل', 'Customer') : t('مساعد وصل', 'WASL')}</span>
                  <span className="flex-1 text-[0.95rem]">{m.text}</span>
                  <span className="num shrink-0 text-xs text-ink-muted" aria-label={t('الوقت', 'time')}>{mmss(new Date(m.at).getTime() - t0)}</span>
                </li>
              ))}
            </ol>
            <div className="border-t border-line bg-canvas px-4 py-2.5"><StageBar stage={stage} /></div>
          </Card>

          {done ? (
            <Alert tone="success" title={t('ملخص المحادثة جاهز', 'Conversation summary ready')}>
              <p>{t('راجع الملخص واستمع إليه واعتمده قبل إنشاء الحالة.', 'Review, listen to and approve the summary before the case is created.')}</p>
              <Button className="mt-3" icon={<FileText className="size-5" aria-hidden />} onClick={() => { endSession(); nav('/app/review'); }}>{t('مراجعة الملخص', 'Review summary')}</Button>
            </Alert>
          ) : (
            <form onSubmit={sendTyped} className="card p-3">
              <label htmlFor="voice-typed" className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold"><Keyboard className="size-4" aria-hidden />{t('بديل نصي: اكتب إجابتك', 'Text fallback: type your answer')}</label>
              <div className="flex gap-2">
                <input id="voice-typed" value={typed} onChange={(e) => setTyped(e.target.value)} className="field-input" />
                <Button type="submit" disabled={vs === 'processing'}>{t('إرسال', 'Send')}</Button>
              </div>
            </form>
          )}
          <p className="text-xs text-ink-muted">{t('يستخدم هذا النموذج خدمة الكلام المدمجة في المتصفح (Web Speech API). قد يرسل بعض المتصفحات الصوت إلى خدمة التعرّف الخاصة بها. ', 'This prototype uses the browser’s built-in Web Speech API; some browsers send audio to their own recognition service. ')}{l(services.assistant.label)}</p>
        </div>
      </div>
    </div>
  );
}
