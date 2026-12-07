import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Bot, CheckCircle2, MapPin, PencilLine, Send, ShieldCheck } from 'lucide-react';
import { usePrefs } from '../../app/providers';
import { Alert, Badge, Button, Card, PageHeader, PriorityBadge, TextArea } from '../../components/ui';
import { services, WaslError } from '../../services';
import { govCaseDraft, siteStatus } from '../../services/mock/govOps';
import { govPriority } from '../../services/mock/priorityRouting';
import { orgName } from '../../services/mock/caseOps';
import { GOV_SERVICES, REGIONS, arHours } from '../../lib/labels';
import { cn, uid } from '../../lib/utils';
import type { ChatMessage, GovCaseMeta } from '../../types';
import { SiteBadge, useGov } from './GovPages';

type Q = 'outage' | 'since' | 'backup' | 'affected';
interface Answers { outage?: GovCaseMeta['outage']; since?: string; backup?: GovCaseMeta['backup']; affected?: number }

/* ------------------------------------------------- understanding free text */
const FULL = /كامل|تام|مقطوع|توقف|متوقف|لا يوجد اتصال|ما فيه|ما في اتصال|\bfull\b|\bdown\b|no connection|total/i;
const PARTIAL = /جزئي|بطء|بطيء|متقطع|ضعيف|يفصل|partial|slow|intermittent|degraded/i;
function parseOutage(v: string): GovCaseMeta['outage'] | undefined { return PARTIAL.test(v) ? 'partial' : FULL.test(v) ? 'full' : undefined; }
function parseBackup(v: string): GovCaseMeta['backup'] | undefined {
  if (/لا يوجد|ما عندنا|ليس لدينا|\bnone\b|no backup/i.test(v)) return 'none';
  if (/لا يعمل|ما يشتغل|متوقف|معطل|\bnot\b|\bno\b|down/i.test(v)) return 'no';
  if (/يعمل|شغال|يشتغل|نعم|\byes\b|working/i.test(v)) return 'yes';
  if (/لا أعرف|ما أدري|غير معروف|don.?t know|unknown|not sure/i.test(v)) return 'unknown';
  return undefined;
}
const toLatin = (v: string) => v.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
function parseCount(v: string): number | undefined { const m = toLatin(v).match(/\d[\d,]*/); const n = m ? Number(m[0].replace(/,/g, '')) : NaN; return n > 0 ? Math.min(100000, n) : undefined; }
function parseSince(v: string) { const m = v.match(/(منذ|من)\s+[^،.\n]{2,40}|since\s+[^,.\n]{2,40}/i); return m?.[0].trim(); }

/**
 * رفع حالة — choose a site → a service → describe the issue; the guided assistant then asks only the
 * follow-ups it still needs, shows "تقصد كذا؟" and, on confirmation, issues the Case Passport.
 * The assistant here is rule-based (no AI model call) so it works offline and with no keys.
 */
export function GovNewCase() {
  const { t, l, prefs, announce } = usePrefs();
  const { s, user, entity } = useGov();
  const nav = useNavigate();
  const lang = prefs.lang;
  const [siteId, setSiteId] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [desc, setDesc] = useState('');
  const [descErr, setDescErr] = useState('');
  const [phase, setPhase] = useState<'form' | 'chat' | 'review'>('form');
  const [answers, setAnswers] = useState<Answers>({});
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [asking, setAsking] = useState<Q | undefined>();
  const [input, setInput] = useState('');
  const [inputErr, setInputErr] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const reviewRef = useRef<HTMLHeadingElement>(null);

  const site = entity?.sites.find((x) => x.id === siteId);
  const svc = site?.services.find((x) => x.id === serviceId);
  const hasBackup = !!site?.services.some((x) => x.kind === 'backup');

  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' }); }, [messages]);
  useEffect(() => { if (phase === 'review') reviewRef.current?.focus(); }, [phase]);

  const msg = (from: ChatMessage['from'], text: string): ChatMessage => ({ id: uid('m'), from, text, at: new Date().toISOString(), channel: 'text', source: from === 'assistant' ? 'app' : undefined });

  const QUESTION: Record<Q, string> = {
    outage: t('هل الانقطاع كامل أم جزئي؟', 'Is the outage full or partial?'),
    since: t('منذ متى بدأ؟', 'When did it start?'),
    backup: t('هل الخط الاحتياطي يعمل؟', 'Is the backup line working?'),
    affected: t('كم عدد المستخدمين المتأثرين تقريبًا؟', 'Roughly how many users are affected?'),
  };

  /** The next follow-up still missing, or undefined when everything is known. */
  const nextQ = (a: Answers): Q | undefined => (['outage', 'since', 'backup', 'affected'] as Q[]).find((q) => (q === 'affected' ? a.affected === undefined : a[q] === undefined));

  const startChat = (e: FormEvent) => {
    e.preventDefault();
    if (!desc.trim()) { setDescErr(t('صف المشكلة باختصار', 'Briefly describe the problem')); return; }
    setDescErr('');
    // understand what the description already says, so it is not asked again
    const a: Answers = { outage: parseOutage(desc), since: parseSince(desc), affected: parseCount(desc) };
    if (!hasBackup) a.backup = 'none';
    else if (svc?.kind === 'backup') a.backup = 'no';
    else a.backup = /احتياط|backup/i.test(desc) ? parseBackup(desc) : undefined;
    const known: string[] = [];
    if (a.outage) known.push(a.outage === 'full' ? t('الانقطاع كامل', 'the outage is full') : t('الانقطاع جزئي', 'the outage is partial'));
    if (a.since) known.push(t(`بدأ ${a.since}`, `it started ${a.since}`));
    if (a.affected) known.push(t(`نحو ${a.affected} مستخدم متأثر`, `about ${a.affected} users are affected`));
    if (!hasBackup) known.push(t('لا يوجد خط احتياطي في هذا الموقع حسب سجلات الجهة', 'the site has no backup line in the entity’s records'));
    const q = nextQ(a);
    const intro = t(`استلمت وصفك لمشكلة ${l(GOV_SERVICES[svc!.kind])} في ${l(site!.name)}.`, `Got your description of the ${l(GOV_SERVICES[svc!.kind]).toLowerCase()} problem at ${l(site!.name)}.`)
      + (known.length ? ' ' + t(`فهمت أن ${known.join('، ')}.`, `I understood that ${known.join(', ')}.`) : '');
    setAnswers(a);
    setMessages([msg('customer', desc.trim()), msg('assistant', q ? `${intro} ${QUESTION[q]}` : intro)]);
    setAsking(q);
    setPhase(q ? 'chat' : 'review');
  };

  const answer = (q: Q, raw: string, value?: Answers[Q]) => {
    const v = raw.trim();
    let parsed: Answers[Q] | undefined = value;
    if (parsed === undefined) {
      if (q === 'outage') parsed = parseOutage(v);
      else if (q === 'backup') parsed = parseBackup(v);
      else if (q === 'affected') parsed = parseCount(v);
      else parsed = v.length >= 2 ? v : undefined;
    }
    if (parsed === undefined) {
      setInputErr(q === 'affected' ? t('اكتب رقمًا تقريبيًا، مثل 200', 'Type a rough number, e.g. 200') : t('اختر أحد الخيارات أو اكتب إجابة أوضح', 'Choose an option or type a clearer answer'));
      return;
    }
    setInputErr(''); setInput('');
    const a = { ...answers, [q]: parsed } as Answers;
    const n = nextQ(a);
    const ack = t('شكرًا.', 'Thank you.');
    setAnswers(a);
    setMessages((m) => [...m, msg('customer', v), msg('assistant', n ? `${ack} ${QUESTION[n]}` : t('شكرًا، وصلتني كل المعلومات. راجع الملخص أدناه.', 'Thank you, I have everything. Review the summary below.'))]);
    setAsking(n);
    if (!n) { setPhase('review'); announce(t('الملخص جاهز للمراجعة', 'The summary is ready for review')); }
  };

  const chips: Record<Q, { label: string; value: Answers[Q] }[]> = {
    outage: [{ label: t('كامل', 'Full'), value: 'full' }, { label: t('جزئي', 'Partial'), value: 'partial' }],
    since: [t('منذ أقل من ساعة', 'Less than an hour ago'), t('منذ ساعة إلى 3 ساعات', '1–3 hours ago'), t('منذ أكثر من 3 ساعات', 'More than 3 hours ago'), t('منذ بداية الدوام', 'Since the start of the shift')].map((x) => ({ label: x, value: x })),
    backup: [{ label: t('يعمل', 'Working'), value: 'yes' }, { label: t('لا يعمل', 'Not working'), value: 'no' }, { label: t('لا أعرف', 'Not sure'), value: 'unknown' }],
    affected: site ? [Math.round(site.users * 0.1), Math.round(site.users * 0.5), site.users].map((n, i) => ({
      label: i === 2 ? t(`كل مستخدمي الموقع (${n})`, `All site users (${n})`) : t(`نحو ${n}`, `About ${n}`), value: n,
    })) : [],
  };

  /* --------------------------------------------- review ("تقصد كذا؟") */
  const draft = useMemo(() => {
    if (phase !== 'review' || !entity || !site || !svc) return null;
    try {
      return govCaseDraft(s, { entityId: entity.id, siteId: site.id, serviceId: svc.id, description: desc, outage: answers.outage!, since: answers.since ?? '', backup: answers.backup ?? 'unknown', affectedUsers: answers.affected ?? 1, lang });
    } catch { return null; }
  }, [phase, s, entity, site, svc, desc, answers, lang]);
  const priority = draft ? govPriority(draft.meta, undefined, s) : null;

  const confirm = () => {
    if (!user || !entity || !site || !svc || busy) return;
    setBusy(true); setError('');
    try {
      const c = services.cases.createGovCase({
        userId: user.id, entityId: entity.id, siteId: site.id, serviceId: svc.id, description: desc,
        outage: answers.outage!, since: answers.since ?? '', backup: answers.backup ?? 'unknown', affectedUsers: answers.affected ?? 1,
        conversation: messages, lang,
      });
      announce(t(`تم إصدار جواز الحالة ${c.id}`, `Case Passport ${c.id} issued`));
      nav(`/government/cases/${c.id}?new=1`);
    } catch (e) {
      setError(e instanceof WaslError ? l(e.msg) : t('تعذّر رفع الحالة', 'Could not raise the case'));
      setBusy(false);
    }
  };

  const edit = () => {
    const a: Answers = { backup: !hasBackup ? 'none' : svc?.kind === 'backup' ? 'no' : undefined };
    setAnswers(a); setPhase('chat'); const q = nextQ(a); setAsking(q);
    setMessages((m) => [...m, msg('assistant', `${t('لنصحح المعلومات.', 'Let’s correct the details.')} ${QUESTION[q!]}`)]);
  };

  if (!entity) return null;
  const backupTxt = { yes: t('الخط الاحتياطي يعمل', 'Backup line working'), no: t('الخط الاحتياطي لا يعمل', 'Backup line down'), none: t('لا يوجد خط احتياطي', 'No backup line'), unknown: t('حالة الخط الاحتياطي غير معروفة', 'Backup line status unknown') };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader eyebrow={l(entity.name)} title={t('رفع حالة', 'Raise a case')}
        sub={t('اختر الموقع والخدمة وصف المشكلة، وسيسألك المساعد عن التفاصيل الناقصة فقط.', 'Choose the site and service and describe the problem; the assistant asks only for what is missing.')} />

      {/* step 1–3: site → service → description */}
      <Card className="p-5">
        <form onSubmit={startChat} noValidate className="space-y-6">
          <fieldset disabled={phase !== 'form'}>
            <legend className="mb-3 font-bold text-navy">{t('1. اختر الموقع', '1. Choose the site')}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {entity.sites.map((x) => (
                <label key={x.id} className={cn('flex min-h-14 cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-teal',
                  siteId === x.id ? 'border-teal bg-teal-50' : 'border-line hover:bg-sky-50')}>
                  <input type="radio" name="site" value={x.id} checked={siteId === x.id} onChange={() => { setSiteId(x.id); setServiceId(''); }} className="sr-only" />
                  <span><span className="block font-bold text-navy">{l(x.name)}</span><span className="text-sm text-ink-muted"><MapPin className="me-1 inline size-3.5" aria-hidden />{l(REGIONS[x.region])}</span></span>
                  <SiteBadge status={siteStatus(s, entity.id, x).status} />
                </label>
              ))}
            </div>
          </fieldset>

          {site && (
            <fieldset disabled={phase !== 'form'}>
              <legend className="mb-3 font-bold text-navy">{t('2. اختر الخدمة', '2. Choose the service')}</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {site.services.map((v) => (
                  <label key={v.id} className={cn('flex min-h-14 cursor-pointer flex-col justify-center rounded-xl border px-3 py-2.5 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-teal',
                    serviceId === v.id ? 'border-teal bg-teal-50' : 'border-line hover:bg-sky-50')}>
                    <input type="radio" name="service" value={v.id} checked={serviceId === v.id} onChange={() => setServiceId(v.id)} className="sr-only" />
                    <span className="font-bold text-navy">{l(GOV_SERVICES[v.kind])}</span>
                    <span className="text-sm text-ink-muted">{l(orgName(s, v.providerId))}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {svc && (
            <div className="space-y-3">
              <TextArea label={t('3. صف المشكلة', '3. Describe the problem')} hint={t('مثال: انقطاع كامل في الألياف منذ الساعة 8 صباحًا ويتأثر نحو 300 موظف', 'Example: full fiber outage since 8 am, about 300 staff affected')}
                value={desc} onChange={(e) => setDesc(e.target.value)} error={descErr} rows={3} dir="auto" maxLength={1000} readOnly={phase !== 'form'} />
              {phase === 'form' && <Button type="submit" icon={<ArrowLeft className="size-5 ltr:rotate-180" aria-hidden />}>{t('متابعة مع المساعد', 'Continue with the assistant')}</Button>}
            </div>
          )}
        </form>
      </Card>

      {/* guided follow-ups */}
      {phase !== 'form' && (
        <Card className="overflow-hidden">
          <header className="flex items-center gap-2 border-b border-line px-5 py-3">
            <span className="grid size-9 place-items-center rounded-xl bg-teal-50 text-teal-600" aria-hidden><Bot className="size-5" /></span>
            <span><span className="block font-bold text-navy">{t('المساعد الموجّه', 'Guided assistant')}</span>
              <span className="block text-xs text-ink-muted">{t('أسئلة متابعة محددة — لا يُنشأ أي شيء قبل اعتمادك', 'Set follow-up questions — nothing is created before you confirm')}</span></span>
          </header>
          <div ref={logRef} role="log" aria-live="polite" aria-label={t('سجل المحادثة', 'Conversation log')} className="max-h-[24rem] space-y-3 overflow-y-auto px-4 py-4">
            {messages.map((m) => (
              <div key={m.id} className={cn('flex', m.from === 'customer' ? 'justify-start' : 'justify-end')}>
                <p className={cn('max-w-[85%] rounded-2xl px-4 py-2.5 leading-relaxed', m.from === 'customer' ? 'rounded-ss-md bg-navy text-white' : 'rounded-se-md bg-canvas text-ink')} dir="auto">
                  <span className="sr-only">{m.from === 'customer' ? t('أنت: ', 'You: ') : t('المساعد: ', 'Assistant: ')}</span>{m.text}
                </p>
              </div>
            ))}
          </div>
          {phase === 'chat' && asking && (
            <div className="space-y-3 border-t border-line px-4 py-4">
              <div className="flex flex-wrap gap-2" role="group" aria-label={t('إجابات سريعة', 'Quick answers')}>
                {chips[asking].map((c) => (
                  <button key={c.label} type="button" onClick={() => answer(asking, c.label, c.value)} className="min-h-11 rounded-full border border-teal/40 bg-teal-50 px-4 text-sm font-semibold text-teal-700 hover:bg-teal-100">{c.label}</button>
                ))}
              </div>
              <form onSubmit={(e) => { e.preventDefault(); answer(asking, input); }} noValidate className="flex items-start gap-2">
                <div className="flex-1">
                  <label htmlFor="gov-answer" className="sr-only">{QUESTION[asking]}</label>
                  <input id="gov-answer" value={input} onChange={(e) => setInput(e.target.value)} dir="auto" maxLength={200} autoComplete="off"
                    inputMode={asking === 'affected' ? 'numeric' : undefined} placeholder={t('أو اكتب إجابتك', 'Or type your answer')}
                    aria-invalid={!!inputErr} aria-describedby={inputErr ? 'gov-answer-err' : undefined} className="field-input min-h-11" />
                  {inputErr && <p id="gov-answer-err" className="mt-1 text-sm font-semibold text-critical" role="alert">{inputErr}</p>}
                </div>
                <Button type="submit" aria-label={t('إرسال الإجابة', 'Send answer')} icon={<Send className="size-4 ltr:rotate-180" aria-hidden />}>{t('إرسال', 'Send')}</Button>
              </form>
            </div>
          )}
        </Card>
      )}

      {/* "تقصد كذا؟" */}
      {phase === 'review' && draft && priority && (
        <Card className="space-y-4 p-5">
          <h2 ref={reviewRef} tabIndex={-1} className="text-xl font-bold text-navy">{t('تقصد كذا؟', 'Is this what you mean?')}</h2>
          <p className="rounded-xl bg-sky-50 p-4 leading-relaxed text-ink">
            {t(`${answers.outage === 'full' ? 'انقطاع كامل' : 'انقطاع جزئي'} في ${l(GOV_SERVICES[svc!.kind])} ${l(site!.name)} (${l(REGIONS[site!.region])}) ${draft.summary.startTime === 'لم يحدده الفريق' ? '' : draft.summary.startTime}، ${backupTxt[answers.backup ?? 'unknown']}، ونحو ${answers.affected} مستخدم متأثر.`,
              `${answers.outage === 'full' ? 'Full' : 'Partial'} ${l(GOV_SERVICES[svc!.kind]).toLowerCase()} outage at ${l(site!.name)} (${l(REGIONS[site!.region])}), ${draft.summary.startTime}; ${backupTxt[answers.backup ?? 'unknown'].toLowerCase()}; about ${answers.affected} users affected.`)}
          </p>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-ink-muted">{t('المزود', 'Provider')}</dt><dd className="font-bold text-navy">{l(orgName(s, svc!.providerId))}</dd></div>
            <div><dt className="text-ink-muted">{t('رقم العقد', 'Contract No.')}</dt><dd className="ltr-text num font-bold text-navy" dir="ltr">{draft.contract.id}</dd></div>
            <div><dt className="text-ink-muted">{t('مستوى الخدمة المتفق عليه', 'Agreed service level')}</dt><dd className="font-bold text-navy">{t(`إصلاح خلال ${arHours(draft.contract.slaHours)}`, `Repair within ${draft.contract.slaHours} hours`)}</dd></div>
            <div><dt className="text-ink-muted">{t('الأولوية المتوقعة', 'Expected priority')}</dt><dd className="flex flex-wrap items-center gap-2"><PriorityBadge level={priority.level} />{draft.meta.critical && <Badge tone="critical">{t('خدمة حرجة', 'Critical service')}</Badge>}</dd></div>
          </dl>
          <p className="flex items-start gap-2 text-sm text-ink-muted"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-teal-600" aria-hidden />
            {t('تُحدَّد الأولوية حسب شدة الانقطاع وعدد المتأثرين وأهمية الخدمة — ولا تتأثر بقيمة العقد أو الدفع.', 'Priority follows outage severity, affected users and service criticality — never contract value or payment.')}</p>
          {error && <Alert tone="critical">{error}</Alert>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={confirm} loading={busy} icon={<CheckCircle2 className="size-5" aria-hidden />}>{t('نعم، اعتمد وأصدر جواز الحالة', 'Yes, confirm and issue the Case Passport')}</Button>
            <Button variant="outline" onClick={edit} disabled={busy} icon={<PencilLine className="size-5" aria-hidden />}>{t('لا، أريد التعديل', 'No, let me correct it')}</Button>
          </div>
        </Card>
      )}
    </div>
  );
}
