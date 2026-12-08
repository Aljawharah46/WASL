import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, FileText, Keyboard, Loader2, MessageSquareText, Mic, MicOff, Pause, Phone, PhoneOff, Play, RotateCcw, RotateCw, Square, Volume2, VolumeX } from 'lucide-react';
import { usePrefs } from '../../app/providers';
import { useAiStatus, useAssistantSession } from '../../hooks/useAssistantSession';
import { useSpeech } from '../../hooks/useSpeech';
import { VoiceSettings } from '../../components/voice/VoiceSettings';
import { AiNotice, FallbackNotice, engineLabel } from '../../components/ai/AiNotice';
import { Alert, Badge, Button, Card } from '../../components/ui';
import { Symbol } from '../../components/brand/Logo';
import { services } from '../../services';
import { VoiceError } from '../../services/mock/voiceService';
import { AiError, scriptedDemo, transcribe, type AiErrorCode } from '../../services/ai/client';
import { ScriptedConversation } from '../../demo/ScriptedConversation';
import { cloudRecordingSupported, recordUtterance, type PlayHandle } from '../../services/ai/speech';
import { LIMITS } from '../../../shared/complaint';
import { StageBar } from './AssistantChat';
import { cn } from '../../lib/utils';

type VState = 'disconnected' | 'connecting' | 'ready' | 'listening' | 'transcribing' | 'thinking' | 'speaking' | 'paused' | 'error';

const mmss = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000)); const p = (n: number) => String(n).padStart(2, '0');
  return s >= 3600 ? `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${p(Math.floor(s / 60))}:${p(s % 60)}`;
};

/**
 * Voice channel of the ONE shared assistant. Turn-based: record one finalized utterance →
 * transcribe (ElevenLabs, or the browser as fallback) → the same conversation engine as the
 * written chat → speak the reply (ElevenLabs, or the browser voice). The microphone never
 * records while a reply is playing, and partial fragments are never sent to the engine.
 */
export function VoiceAssistant() {
  const { t, prefs, setPrefs, l, announce } = usePrefs();
  const { draft, ensure, send, restart, stage, done, fallback } = useAssistantSession();
  const status = useAiStatus();
  const nav = useNavigate();
  const browserRec = services.voice.recognitionSupported();
  const ttsSupported = services.voice.synthesisSupported();
  const cloudRec = !!status?.stt && cloudRecordingSupported();
  const canListen = cloudRec || browserRec;
  const { lang, play } = useSpeech(); // ar-SA browser speech in Arabic mode

  const [inSession, setInSession] = useState(false);
  const [vs, setVs] = useState<VState>('disconnected');
  const [interim, setInterim] = useState('');
  const [heard, setHeard] = useState('');
  const [error, setError] = useState('');
  const [handsFree, setHandsFree] = useState(true);
  const [muted, setMuted] = useState(false);
  const [sttFallback, setSttFallback] = useState(false);
  const [ttsFallback, setTtsFallback] = useState(false);
  /** why ElevenLabs is not being used (quota, rate limit, key…) — shown in the fallback notice */
  const [cloudIssue, setCloudIssue] = useState<AiErrorCode | null>(null);
  /** assistant voice off: replies are shown as text only (also spends no voice credits) */
  const [voiceOff, setVoiceOff] = useState(false);
  /** something the user can retry without re-recording (the last clip that failed to transcribe) */
  const [retryable, setRetryable] = useState(false);
  const [levels, setLevels] = useState<number[]>(() => Array(28).fill(0.06));
  const [startedAt, setStartedAt] = useState<number>(0);
  const [typed, setTyped] = useState('');

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const stopListenRef = useRef<() => void>(() => {});
  const cancelListenRef = useRef<() => void>(() => {});
  const playingRef = useRef<PlayHandle | null>(null);
  const sessionRef = useRef(false);
  const handsFreeRef = useRef(handsFree);
  handsFreeRef.current = handsFree;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const sttFallbackRef = useRef(sttFallback);
  sttFallbackRef.current = sttFallback;
  const voiceOffRef = useRef(voiceOff);
  voiceOffRef.current = voiceOff;
  const lastClipRef = useRef<Blob | null>(null);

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

  const stopPlayback = () => { playingRef.current?.stop(); playingRef.current = null; services.voice.cancel(); };
  const idle = () => { if (sessionRef.current) setVs('ready'); };

  /* ---------------------------------------------------------- output */
  /** Speak a reply; resolves true only if it played to the end (then hands-free may listen). */
  const speak = useCallback(async (text: string): Promise<boolean> => {
    stopPlayback();
    if (!text || voiceOffRef.current) { idle(); return true; } // muted assistant: text only, no audio request
    const h = await play(text, { onPlaying: () => { if (sessionRef.current) setVs('speaking'); } });
    playingRef.current = h;
    setTtsFallback(!!status?.tts && h.source !== 'elevenlabs');
    if (h.fallbackReason) setCloudIssue(h.fallbackReason);
    if (h.source === 'none') { idle(); return true; }
    const r = await h.done;
    if (playingRef.current === h) playingRef.current = null;
    idle();
    return r !== 'stopped';
  }, [play, status?.tts]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------------------------------------------------------- input */
  const voiceErrorMsg = (code: string) => ({
    'no-speech': t('ما سمعت شي واضح. اضغط «تحدّث الآن» وحاول مرة ثانية.', 'I didn’t catch that. Press “Speak now” and try again.'),
    denied: t('لم يُمنح إذن الميكروفون. يمكنك السماح به من إعدادات المتصفح أو استخدام الكتابة.', 'Microphone permission was denied. Allow it in browser settings or use typing.'),
    'no-mic': t('لم يُعثر على ميكروفون متصل بالجهاز.', 'No microphone was found.'),
    network: t('تعذّر الوصول إلى خدمة التعرّف على الكلام في المتصفح (تحتاج اتصالًا بالإنترنت). استخدم الكتابة.', 'The browser speech service is unreachable (requires internet). Please type instead.'),
    aborted: '', unsupported: t('التعرّف على الكلام غير مدعوم في هذا المتصفح.', 'Speech recognition is not supported in this browser.'),
    other: t('حدث خطأ في التعرّف على الكلام. حاول مجددًا أو استخدم الكتابة.', 'A speech recognition error occurred. Try again or type instead.'),
  } as Record<string, string>)[code] ?? '';

  /** Plain-language reason for an ElevenLabs failure (never shows provider details). */
  const issueText = (code: AiErrorCode, stt: boolean) => {
    const what = stt ? t('تحويل كلامك إلى نص', 'transcribing your voice') : t('القراءة الصوتية', 'the spoken reply');
    switch (code) {
      case 'quota': return t(`رصيد خدمة الصوت (ElevenLabs) غير كافٍ حاليًا، فتعذّر ${what}. اكتب إجابتك أو استخدم خدمة المتصفح.`, `The voice service (ElevenLabs) is out of credits, so ${what} failed. Type your answer or use the browser service.`);
      case 'rate_limited': return t(`طلبات كثيرة خلال وقت قصير. انتظر لحظة ثم اضغط «إعادة المحاولة».`, 'Too many requests in a short time. Wait a moment, then press “Retry”.');
      case 'auth': case 'not_configured': case 'forbidden': return t(`خدمة الصوت (ElevenLabs) غير مهيأة بشكل صحيح على الخادم، فتعذّر ${what}. نستخدم خدمة المتصفح بدلًا منها.`, `The voice service (ElevenLabs) isn’t set up correctly on the server, so ${what} failed. The browser service is used instead.`);
      case 'timeout': case 'unreachable': return t(`انقطع الاتصال أثناء ${what}. اضغط «إعادة المحاولة» أو اكتب إجابتك.`, `The connection dropped while ${what}. Press “Retry” or type your answer.`);
      default: return t(`تعذّر ${what} الآن. اضغط «إعادة المحاولة» أو اكتب إجابتك.`, `${stt ? 'Transcription' : 'The spoken reply'} failed. Press “Retry” or type your answer.`);
    }
  };

  const showError = (msg: string) => { if (!msg) { idle(); return; } setError(msg); announce(msg, true); if (sessionRef.current) setVs('error'); };

  /** Record ONE finalized utterance and return its text ('' when nothing usable was heard). */
  const captureUtterance = async (): Promise<string> => {
    if (cloudRec && !sttFallbackRef.current && streamRef.current) {
      const rec = recordUtterance(streamRef.current, { maxMs: LIMITS.maxRecordMs });
      stopListenRef.current = rec.stop; cancelListenRef.current = rec.cancel;
      const blob = await rec.result;
      if (!sessionRef.current) throw new VoiceError('aborted');
      lastClipRef.current = blob; // kept in memory only, so "retry" does not need a new recording
      setVs('transcribing');
      try {
        const r = await transcribe(blob, prefs.lang); // the audio is not stored anywhere
        lastClipRef.current = null;
        return r.text.trim();
      } catch (e) {
        if (e instanceof AiError) setCloudIssue(e.code);
        // temporary failures (timeout, network, rate limit) → offer "retry" with the same clip
        const permanent = e instanceof AiError && ['quota', 'auth', 'not_configured', 'forbidden'].includes(e.code);
        if (!(e instanceof AiError) || !browserRec || !permanent) throw e;
        lastClipRef.current = null;
        setSttFallback(true); // ElevenLabs failed → browser recognition for the rest of the session
        announce(t('تعذّرت خدمة تحويل الكلام، نستخدم خدمة المتصفح. قل إجابتك مرة ثانية.', 'Speech service failed; using the browser instead. Please say your answer again.'), true);
        setVs('listening');
      }
    }
    const { result, stop } = services.voice.listen({ lang, onInterim: setInterim });
    stopListenRef.current = stop; cancelListenRef.current = stop;
    const text = await result;
    setInterim('');
    return text.trim();
  };

  const handleText = useCallback(async (text: string, channel: 'voice' | 'text') => {
    setHeard(channel === 'voice' ? text : '');
    setVs('thinking');
    const reply = await send(text, channel); // same engine, same validation as the written chat
    if (!reply || !sessionRef.current) { idle(); return; }
    const ended = await speak(reply.text);
    if (ended && sessionRef.current && handsFreeRef.current && !reply.done && !mutedRef.current) listenRef.current();
  }, [send, speak]); // eslint-disable-line react-hooks/exhaustive-deps

  const listen = useCallback(async () => {
    if (!sessionRef.current || mutedRef.current || !canListen) return;
    stopPlayback(); // never record while the assistant is talking
    setError(''); setRetryable(false); setInterim(''); setVs('listening');
    announce(t('أستمع إليك الآن', 'Listening now'));
    try {
      const text = await captureUtterance();
      if (!sessionRef.current) return;
      if (!text) { showError(voiceErrorMsg('no-speech')); return; } // nothing sent to the AI
      await handleText(text, 'voice');
    } catch (e) {
      if (!sessionRef.current) return;
      setInterim('');
      if (e instanceof AiError) { setRetryable(!!lastClipRef.current); showError(issueText(e.code, true)); }
      else showError(voiceErrorMsg((e as VoiceError)?.code ?? 'other'));
    }
  }, [canListen, handleText, announce, t]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Retry the last failed step: re-send the same clip (no new recording, no duplicate request) or listen again. */
  const retry = async () => {
    const clip = lastClipRef.current;
    setError(''); setRetryable(false);
    if (!clip || !sessionRef.current) { listenRef.current(); return; }
    setVs('transcribing');
    try {
      const r = await transcribe(clip, prefs.lang);
      lastClipRef.current = null;
      const text = r.text.trim();
      if (!text) { showError(voiceErrorMsg('no-speech')); return; }
      await handleText(text, 'voice');
    } catch (e) {
      const code = e instanceof AiError ? e.code : 'provider';
      setCloudIssue(code);
      const permanent = ['quota', 'auth', 'not_configured', 'forbidden'].includes(code);
      if (permanent) { lastClipRef.current = null; if (browserRec) setSttFallback(true); }
      setRetryable(!permanent);
      showError(issueText(code, true));
    }
  };

  const listenRef = useRef(listen);
  listenRef.current = listen;

  /* ---------------------------------------------------------- session */
  const startSession = async () => {
    setError('');
    if (!canListen) { setError(t('التعرّف على الكلام غير مدعوم في هذا المتصفح. جرّب Chrome أو Edge، أو استخدم الكتابة بالأسفل.', 'Speech recognition isn’t supported in this browser. Try Chrome or Edge, or type below.')); return; }
    setVs('connecting');
    try {
      const stream = await services.voice.requestMicrophone();
      streamRef.current = stream;
      startMeter(stream);
    } catch (e) {
      setVs('error');
      const code = (e as VoiceError).code;
      const msg = code === 'denied' ? t('لم يُمنح إذن الميكروفون. لن يتم تسجيل أي صوت. يمكنك السماح به من إعدادات المتصفح، أو متابعة المحادثة كتابةً.', 'Microphone permission was not granted. Nothing is recorded. Allow it in your browser settings, or continue by typing.')
        : code === 'no-mic' ? t('لم يُعثر على ميكروفون. تأكد من توصيله أو استخدم الكتابة.', 'No microphone found. Connect one or type instead.')
        : t('تعذّر تشغيل الميكروفون في هذا المتصفح.', 'Could not start the microphone in this browser.');
      setError(msg); announce(msg, true);
      return;
    }
    sessionRef.current = true;
    setInSession(true); setMuted(false);
    setStartedAt(Date.now());
    setVs('ready');
    const d = ensure();
    const last = [...d.messages].reverse().find((m) => m.from === 'assistant');
    const opener = d.engine.done
      ? t('ملخصك جاهز للمراجعة. تقدر تروح لصفحة المراجعة وتسمعه وتعتمده.', 'Your summary is ready. Go to the review page to listen to it and approve it.')
      : last?.text ?? '';
    const ended = await speak(opener);
    if (ended && !d.engine.done && sessionRef.current) listenRef.current();
  };

  const endSession = useCallback(() => {
    sessionRef.current = false;
    setInSession(false);
    cancelListenRef.current(); stopListenRef.current();
    cancelListenRef.current = () => {}; stopListenRef.current = () => {};
    playingRef.current?.stop(); playingRef.current = null;
    services.voice.cancel();
    stopMeter();
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    setVs('disconnected'); setInterim('');
  }, []);
  useEffect(() => () => endSession(), [endSession]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    streamRef.current?.getAudioTracks().forEach((tr) => { tr.enabled = !next; });
    if (next && (vs === 'listening')) { cancelListenRef.current(); setVs('ready'); }
    announce(next ? t('تم كتم الميكروفون', 'Microphone muted') : t('تم تشغيل الميكروفون', 'Microphone on'));
  };

  const switchToWritten = () => { endSession(); nav('/app/assistant'); };

  const lastReply = [...(draft?.messages ?? [])].reverse().find((m) => m.from === 'assistant');
  const sendTyped = async (e: FormEvent) => {
    e.preventDefault();
    const v = typed.trim();
    if (!v) return;
    setTyped('');
    cancelListenRef.current();
    stopPlayback();
    await handleText(v, 'text');
    if (!sessionRef.current) setVs('disconnected');
  };

  const stateLabel: Record<VState, string> = {
    disconnected: t('غير متصل — ابدأ المحادثة الصوتية', 'Disconnected — start the voice conversation'),
    connecting: t('جارٍ الاتصال بالميكروفون…', 'Connecting to the microphone…'),
    ready: muted ? t('الميكروفون مكتوم', 'Microphone muted') : t('جاهز — اضغط «تحدّث الآن»', 'Ready — press “Speak now”'),
    listening: t('أستمع إليك…', 'Listening…'),
    transcribing: t('أحوّل كلامك إلى نص…', 'Transcribing…'),
    thinking: t('أفكر في الرد…', 'Thinking…'),
    speaking: t('المساعد يتحدث…', 'Assistant speaking…'),
    paused: t('الصوت متوقف مؤقتًا', 'Playback paused'),
    error: t('حدث خطأ — حاول مرة ثانية أو اكتب', 'Something went wrong — try again or type'),
  };
  const busy = vs === 'transcribing' || vs === 'thinking' || vs === 'connecting';
  const msgs = draft?.messages ?? [];
  const questions = msgs.filter((m) => m.from === 'assistant').length - 1;
  const answers = msgs.filter((m) => m.from === 'customer').length;
  const t0 = msgs[0] ? new Date(msgs[0].at).getTime() : startedAt;
  const sttName = cloudRec && !sttFallback ? 'ElevenLabs Speech-to-Text' : t('خدمة الكلام في المتصفح', 'the browser speech service');
  const ttsName = scriptedDemo()
    ? t('ElevenLabs (مقاطع مسجّلة مسبقًا للمحادثة المُعدّة)', 'ElevenLabs (pre-recorded clips for the scripted conversation)')
    : status?.tts && !ttsFallback ? 'ElevenLabs Text-to-Speech' : t('صوت المتصفح', 'the browser voice');

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">{t('تفاعل صوتي كامل يسهّل الاستخدام على كبار السن والمكفوفين', 'Full voice interaction for elderly and blind users')}</p>
          <h1 className="type-section font-bold text-navy">{t('المساعد الصوتي الذكي', 'Voice assistant')}</h1>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" icon={<MessageSquareText className="size-4" aria-hidden />} onClick={switchToWritten}>{t('التبديل إلى الكتابة', 'Switch to written')}</Button>
          <Button variant="ghost" size="sm" icon={<RotateCcw className="size-4" aria-hidden />} onClick={() => { endSession(); restart(); setTimeout(ensure, 0); }}>{t('محادثة جديدة', 'New conversation')}</Button>
        </div>
      </div>

      <AiNotice status={status} voice className="mb-4" />
      {scriptedDemo() && <ScriptedConversation channel="voice" />}
      {!canListen && (
        <Alert tone="warning" className="mb-4" title={t('التعرّف على الكلام غير مدعوم في هذا المتصفح', 'Speech recognition not supported in this browser')}>
          {t('لن نتظاهر بالتسجيل. يمكنك الكتابة بالأسفل', 'We won’t pretend to record. You can type below')}{ttsSupported || status?.tts ? t('، وسيقرأ المساعد الردود بصوت مسموع.', ' and the assistant will read replies aloud.') : '.'}
        </Alert>
      )}
      {!ttsSupported && !status?.tts && <Alert tone="info" className="mb-4">{t('تحويل النص إلى كلام غير مدعوم هنا؛ ستظهر الردود نصيًا.', 'Text-to-speech is not supported here; replies are shown as text.')}</Alert>}
      {(sttFallback || ttsFallback) && (
        <Alert tone="info" className="mb-4">
          {cloudIssue === 'quota' ? t('رصيد ElevenLabs غير كافٍ — ', 'ElevenLabs is out of credits — ')
            : cloudIssue === 'auth' || cloudIssue === 'not_configured' ? t('مفتاح ElevenLabs غير مقبول على الخادم — ', 'The server’s ElevenLabs key was not accepted — ')
            : cloudIssue === 'rate_limited' ? t('تم بلوغ حدّ الطلبات مؤقتًا — ', 'Request limit reached for now — ') : t('خدمة ElevenLabs غير متاحة مؤقتًا — ', 'ElevenLabs is temporarily unavailable — ')}
          {t('وضع احتياطي: نستخدم خدمة الكلام في المتصفح. المحادثة والملخص لم يتغيرا.', 'Fallback mode: the browser speech service is used. Your conversation and summary are unchanged.')}
        </Alert>
      )}
      {fallback && <div className="mb-4"><FallbackNotice reason={fallback} /></div>}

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
                  style={{ height: `${vs === 'speaking' ? 20 + ((i * 37) % 50) : vs === 'listening' ? Math.round(v * 100) : 6}%` }} />
              ))}
            </div>
            {interim && <p className="mb-4 max-w-sm rounded-xl bg-white/10 px-3 py-2 text-sky" aria-live="off">“{interim}”</p>}
            {heard && !interim && vs !== 'listening' && (
              <p className="mb-4 max-w-sm rounded-xl bg-white/10 px-3 py-2 text-sm text-sky">
                <span className="font-semibold text-white">{t('فهمت منك: ', 'I heard: ')}</span>“{heard}”
              </p>
            )}

            {!inSession ? (
              <button type="button" onClick={startSession} disabled={vs === 'connecting'}
                className="flex min-h-20 w-full max-w-xs items-center justify-center gap-3 rounded-3xl bg-white px-6 text-xl font-bold text-navy hover:bg-sky disabled:opacity-70">
                {vs === 'connecting' ? <Loader2 className="size-7 animate-spin" aria-hidden /> : <Phone className="size-7" aria-hidden />}
                {t('ابدأ المحادثة الصوتية', 'Start voice conversation')}
              </button>
            ) : (
              <div className="grid w-full max-w-xs gap-3">
                {vs === 'listening' ? (
                  <button type="button" onClick={() => stopListenRef.current()} className="flex min-h-20 items-center justify-center gap-3 rounded-3xl bg-sky px-6 text-xl font-bold text-navy anim-pulse">
                    <Square className="size-7" aria-hidden />{t('انتهيت من الكلام', 'I’m done speaking')}
                  </button>
                ) : (
                  <button type="button" onClick={() => listen()} disabled={busy || done || muted}
                    className="flex min-h-20 items-center justify-center gap-3 rounded-3xl bg-white px-6 text-xl font-bold text-navy hover:bg-sky disabled:opacity-60">
                    {busy ? <Loader2 className="size-7 animate-spin" aria-hidden /> : <Mic className="size-7" aria-hidden />}{t('تحدّث الآن', 'Speak now')}
                  </button>
                )}
                <button type="button" onClick={toggleMute} aria-pressed={muted}
                  className={cn('flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 font-bold', muted ? 'bg-white text-navy' : 'bg-white/10 text-white hover:bg-white/20')}>
                  {muted ? <MicOff className="size-5" aria-hidden /> : <Mic className="size-5" aria-hidden />}
                  {muted ? t('إلغاء كتم الميكروفون', 'Unmute microphone') : t('كتم الميكروفون', 'Mute microphone')}
                </button>
                <button type="button" onClick={endSession} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-critical px-5 text-lg font-bold text-white hover:brightness-95">
                  <PhoneOff className="size-6" aria-hidden />{t('إنهاء المحادثة', 'End conversation')}
                </button>
              </div>
            )}
            {error && <p role="alert" className="mt-4 flex max-w-sm items-start gap-2 rounded-xl bg-white p-3 text-start text-sm font-semibold text-critical"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />{error}</p>}
            {error && inSession && (
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <Button variant="light" size="sm" disabled={busy} icon={<RotateCw className="size-4" aria-hidden />} onClick={retry}>
                  {retryable ? t('إعادة المحاولة', 'Retry') : t('حاول مرة ثانية', 'Try again')}
                </Button>
                <Button variant="light" size="sm" icon={<Keyboard className="size-4" aria-hidden />} onClick={() => { cancelListenRef.current(); setError(''); idle(); document.getElementById('voice-typed')?.focus(); }}>
                  {t('الكتابة بدلًا من الصوت', 'Type instead')}
                </Button>
              </div>
            )}
          </div>

          {/* playback */}
          <div className="space-y-3 border-t border-white/10 px-5 py-4">
            <p className="text-sm font-bold text-sky">{t('التحكم في الصوت', 'Playback')}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="light" size="sm" disabled={(!ttsSupported && !status?.tts) || voiceOff || !lastReply || vs === 'listening' || busy} icon={<Volume2 className="size-4" aria-hidden />}
                onClick={() => { if (lastReply) speak(lastReply.text); }}>{t('إعادة آخر رد', 'Repeat last reply')}</Button>
              {vs === 'paused'
                ? <Button variant="light" size="sm" icon={<Play className="size-4" aria-hidden />} onClick={() => { playingRef.current?.resume(); setVs('speaking'); }}>{t('متابعة', 'Resume')}</Button>
                : <Button variant="light" size="sm" disabled={vs !== 'speaking'} icon={<Pause className="size-4" aria-hidden />} onClick={() => { playingRef.current?.pause(); setVs('paused'); }}>{t('إيقاف مؤقت', 'Pause')}</Button>}
              <Button variant="light" size="sm" disabled={vs !== 'speaking' && vs !== 'paused'} icon={<Square className="size-4" aria-hidden />} onClick={() => { stopPlayback(); idle(); }}>{t('إيقاف الصوت', 'Stop playback')}</Button>
              <Button variant="light" size="sm" aria-pressed={voiceOff} icon={voiceOff ? <VolumeX className="size-4" aria-hidden /> : <Volume2 className="size-4" aria-hidden />}
                onClick={() => { const next = !voiceOff; setVoiceOff(next); if (next) { stopPlayback(); idle(); } announce(next ? t('تم كتم صوت المساعد، ستظهر الردود نصًا فقط', 'Assistant voice muted; replies are shown as text') : t('تم تشغيل صوت المساعد', 'Assistant voice on')); }}>
                {voiceOff ? t('تشغيل صوت المساعد', 'Unmute assistant') : t('كتم صوت المساعد', 'Mute assistant')}
              </Button>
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
                  <span className="flex-1 text-[0.95rem]">
                    {m.text}
                    {m.source === 'rules' && status?.ai && <span className="ms-1 text-xs text-ink-muted">· {t('وضع احتياطي (قواعد)', 'Fallback (rules)')}</span>}
                  </span>
                  <span className="num shrink-0 text-xs text-ink-muted" aria-label={t('الوقت', 'time')}>{mmss(new Date(m.at).getTime() - t0)}</span>
                </li>
              ))}
            </ol>
            <div className="border-t border-line bg-canvas px-4 py-2.5"><StageBar stage={stage} /></div>
          </Card>

          {done ? (
            <Alert tone="success" title={t('ملخص المحادثة جاهز', 'Conversation summary ready')}>
              <p>{t('راجع الملخص واستمع إليه واعتمده قبل إنشاء الحالة. يمكنك اعتماده بصوتك من صفحة المراجعة.', 'Review, listen to and approve the summary before the case is created. You can approve it by voice on the review page.')}</p>
              <Button className="mt-3" icon={<FileText className="size-5" aria-hidden />} onClick={() => { endSession(); nav('/app/review'); }}>{t('مراجعة الملخص', 'Review summary')}</Button>
            </Alert>
          ) : (
            <form onSubmit={sendTyped} className="card p-3">
              <label htmlFor="voice-typed" className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold"><Keyboard className="size-4" aria-hidden />{t('بديل نصي: اكتب إجابتك', 'Text fallback: type your answer')}</label>
              <div className="flex gap-2">
                <input id="voice-typed" value={typed} maxLength={LIMITS.maxMessageChars} onChange={(e) => setTyped(e.target.value)} className="field-input" />
                <Button type="submit" disabled={busy}>{t('إرسال', 'Send')}</Button>
              </div>
            </form>
          )}
          <p className="text-xs text-ink-muted">
            {t(`التعرّف على الكلام: ${sttName}. القراءة الصوتية: ${ttsName}. `, `Speech recognition: ${sttName}. Spoken replies: ${ttsName}. `)}
            {cloudRec && !sttFallback
              ? t('يُسجَّل كل رد كمقطع واحد بعد انتهائك من الكلام، ولا يُحفظ الصوت. ', 'Each answer is recorded as one clip after you finish speaking; audio is not stored. ')
              : t('قد يرسل بعض المتصفحات الصوت إلى خدمة التعرّف الخاصة بها. ', 'Some browsers send audio to their own recognition service. ')}
            {engineLabel(status, t, l)}
          </p>
        </div>
      </div>
    </div>
  );
}
