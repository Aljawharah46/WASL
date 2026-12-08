/**
 * DEMO RECORDING ONLY (?demo=1&script=1): plays a prepared conversation for Noura so the assistant
 * can be recorded without a microphone and without spending Gemini / ElevenLabs credits.
 * - the customer's lines are SYNTHETIC input typed by the script (shown as such);
 * - replies come from the local rule engine (aiStatus() reports AI off in this mode);
 * - in the voice channel replies are read by the project's ElevenLabs Saudi Arabic voice from clips
 *   PRE-RECORDED once (public/demo-audio, see scripts/generate-demo-audio.mjs) — no API call at play time.
 *   A line without a clip is read by the browser voice, and the panel labels it as a fallback.
 * Nothing starts on page load: the presenter presses "Play".
 */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clapperboard, FileText, Play, Square } from 'lucide-react';
import { useAuth, usePrefs } from '../app/providers';
import { store } from '../store/store';
import { useAssistantSession } from '../hooks/useAssistantSession';
import { useSpeech } from '../hooks/useSpeech';
import { Button } from '../components/ui';
import type { PlayHandle } from '../services/ai/speech';

type Ask = 'service' | 'timing' | 'symptom' | 'location' | 'charge' | 'details' | 'provider' | 'providerName' | 'contact' | 'contactDetail';

const OPENING = {
  ar: 'السلام عليكم، الإنترنت في البيت ينقطع كل مساء من أربعة أيام بعد ما رقّيت باقة الألياف، وتواصلت مع الشركة وما انحلت.',
  en: 'Hello, my home internet has been cutting out every evening for four days since I upgraded my fiber plan. I contacted the company and it wasn’t fixed.',
};
/** Answer to whatever the assistant just asked — so the script stays correct whatever order it asks in. */
const ANSWERS: Record<Ask, { ar: string; en: string }> = {
  service: { ar: 'إنترنت البيت', en: 'Home internet' },
  timing: { ar: 'بدأت قبل أربعة أيام', en: 'It started four days ago' },
  symptom: { ar: 'تقطع وترجع، خصوصًا في المساء', en: 'It comes and goes, mostly in the evening' },
  location: { ar: 'في الرياض', en: 'In Riyadh' },
  charge: { ar: 'رسوم ترقية الباقة 99 ريال انخصمت مرتين', en: 'The SAR 99 upgrade fee was charged twice' },
  details: { ar: 'الإنترنت يفصل كل مساء ويرجع بعد ربع ساعة تقريبًا', en: 'The internet drops every evening and comes back after about 15 minutes' },
  provider: { ar: 'نعم، الخدمة مع سحاب للاتصالات', en: 'Yes, the service is with Sahab Telecom' },
  providerName: { ar: 'سحاب للاتصالات', en: 'Sahab Telecom' },
  contact: { ar: 'نعم، تواصلت معهم قبل يومين', en: 'Yes, I contacted them two days ago' },
  contactDetail: { ar: 'تواصلت معهم قبل يومين، ورقم البلاغ 771045', en: 'I contacted them two days ago; the ticket number is 771045' },
};
/** What each question sentence in the reply asks (the app may append its own question, so the engine's lastAsked can lag). */
const QUESTION: [RegExp, Ask][] = [
  [/مدينة|city/i, 'location'],
  [/رقم البلاغ|ticket|reference|complaint number/i, 'contactDetail'],
  [/تواصلت|contacted/i, 'contact'],
  [/مقدم الخدمة|الخدمة؟|هذي الخدمة|this service|that service/i, 'provider'],
  [/أي شركة|which company|which provider|your provider/i, 'providerName'],
  [/من متى|متى بدأت|when did/i, 'timing'],
  [/ينقطع|بطيء|تقطع|cut out|slow|come and go/i, 'symptom'],
  [/المبلغ|الرسوم|charge|amount/i, 'charge'],
  [/وضّح|describe/i, 'details'],
  [/إنترنت البيت|شبكة الجوال|home internet|mobile network/i, 'service'],
];
function nextLine(reply: string, lastAsked: Ask | undefined, lang: 'ar' | 'en') {
  // every question SENTENCE in the reply, answered together (e.g. "which company? and which city?")
  const asks = reply.split(/(?<=[.!؟?\n])/).filter((x) => /[؟?]\s*$/.test(x))
    .map((q) => QUESTION.find(([re]) => re.test(q))?.[1]).filter((a): a is Ask => !!a);
  let list = [...new Set(asks.length ? asks : lastAsked ? [lastAsked] : [])];
  if (list.includes('contactDetail')) list = list.filter((a) => a !== 'contact'); // its answer already covers it
  if (list.includes('provider')) list = list.filter((a) => a !== 'providerName');
  return list.length ? list.map((a) => ANSWERS[a][lang]).join(lang === 'ar' ? '، ' : ', ') : DONT_KNOW[lang];
}
const DONT_KNOW = { ar: 'لا أعرف', en: 'I don’t know' };
const MAX_TURNS = 10;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function ScriptedConversation({ channel }: { channel: 'text' | 'voice' }) {
  const { t, prefs } = usePrefs();
  const { user } = useAuth();
  const { send, restart, ensure } = useAssistantSession();
  const { play, clip } = useSpeech();
  const [running, setRunning] = useState(false);
  const [typing, setTyping] = useState('');
  const [finished, setFinished] = useState(false);
  const [browserFallback, setBrowserFallback] = useState(false);
  const stop = useRef(false);
  const speaking = useRef<PlayHandle | null>(null);
  const lang = prefs.lang;

  const run = async () => {
    if (!user || running) return;
    stop.current = false; setRunning(true); setFinished(false); setBrowserFallback(false);
    restart(); await wait(50);
    const greeting = ensure().messages[0]?.text;
    /** recorded ElevenLabs clip; the browser voice only when a line has no clip (labelled in the panel) */
    const say = async (text: string) => {
      let h = await clip(text);
      if (!h) { setBrowserFallback(true); h = await play(text, { preferCloud: false }); }
      speaking.current = h;
      await h.done;
    };
    try {
      if (channel === 'voice' && greeting) { await wait(400); if (!stop.current) await say(greeting); }
      let line = OPENING[lang];
      for (let turn = 0; turn < MAX_TURNS && !stop.current; turn++) {
        setTyping(line);
        await wait(1400);
        if (stop.current) break;
        setTyping('');
        const reply = await send(line, channel);
        if (!reply) break;
        if (channel === 'voice' && !stop.current) {
          await say(reply.text);
        } else await wait(1200);
        if (reply.done) { setFinished(true); break; }
        line = nextLine(reply.text, store.get().drafts[user.id]?.engine.lastAsked as Ask | undefined, lang);
      }
    } finally { setTyping(''); setRunning(false); speaking.current = null; }
  };
  const halt = () => { stop.current = true; speaking.current?.stop(); };

  return (
    <section aria-label={t('محادثة مُعدّة مسبقًا للتسجيل', 'Scripted conversation for recording')}
      className="mb-4 rounded-2xl border-2 border-dashed border-high/50 bg-high-bg p-4 text-sm">
      <p className="flex items-center gap-2 font-bold text-high"><Clapperboard className="size-5" aria-hidden />{t('محادثة مُعدّة مسبقًا — وضع التسجيل', 'Scripted conversation — recording mode')}</p>
      <p className="mt-1 text-ink">
        {t('رسائل العميلة هنا إدخال اصطناعي مكتوب مسبقًا، والردود من محرك القواعد المحلي (وليس Gemini)',
          'The customer’s messages here are pre-written synthetic input, and replies come from the local rule engine (not Gemini)')}
        {channel === 'voice' ? t('، وتُقرأ الردود بصوت ElevenLabs السعودي المعتمد للمشروع من مقاطع مسجّلة مسبقًا (دون اتصال مباشر بالخدمة). لا يُستخدم الميكروفون.',
          ', read aloud in the project’s ElevenLabs Saudi Arabic voice from pre-recorded clips (no live service call). The microphone is not used.') : '.'}
      </p>
      {browserFallback && (
        <p className="mt-2 font-semibold text-high" role="status">
          {t('بديل: بعض الردود قُرئت بصوت المتصفح لعدم توفر مقطع مسجّل لها.', 'Fallback: some replies were read by the browser voice because no recorded clip exists for them.')}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {running
          ? <Button size="sm" variant="outline" icon={<Square className="size-4" aria-hidden />} onClick={halt}>{t('إيقاف', 'Stop')}</Button>
          : <Button size="sm" icon={<Play className="size-4" aria-hidden />} onClick={run}>{t('تشغيل المحادثة المُعدّة', 'Play scripted conversation')}</Button>}
        {finished && (
          <Link to="/app/review" className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 font-semibold text-teal-700 underline-offset-4 hover:underline">
            <FileText className="size-4" aria-hidden />{t('مراجعة الملخص واعتماده', 'Review and approve the summary')}
          </Link>
        )}
      </div>
      {typing && (
        <p className="mt-3 rounded-xl bg-surface px-3 py-2 text-ink" aria-live="polite">
          <span className="me-1 text-xs font-semibold text-high">{t('إدخال اصطناعي:', 'Synthetic input:')}</span>{typing}
        </p>
      )}
    </section>
  );
}

/**
 * Direct link to the summary step (/app/review?demo=1&script=1): when there is no summary yet, the
 * same scripted conversation is run instantly with the local rule engine (no AI or voice calls),
 * so the review page opens ready to record. Does nothing outside scripted demo mode.
 */
export function ScriptedSummaryLoader() {
  const { prefs } = usePrefs();
  const { user } = useAuth();
  const { draft, send, restart, ensure } = useAssistantSession();
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !user || draft?.summary) return;
    started.current = true;
    (async () => {
      restart(); await wait(0); ensure();
      let line = OPENING[prefs.lang];
      for (let turn = 0; turn < MAX_TURNS; turn++) {
        const reply = await send(line, 'text');
        if (!reply || reply.done) break;
        line = nextLine(reply.text, store.get().drafts[user.id]?.engine.lastAsked as Ask | undefined, prefs.lang);
      }
    })();
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
