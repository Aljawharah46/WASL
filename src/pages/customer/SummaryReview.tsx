import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Eye, FileText, Keyboard, MessageCircle, Mic, Pencil, Square, Volume2 } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { useAssistantSession } from '../../hooks/useAssistantSession';
import { useSpeech } from '../../hooks/useSpeech';
import { Alert, Button, Card, EmptyState, Field, KeyVal, LinkButton, Select, TextArea } from '../../components/ui';
import { services } from '../../services';
import { REGIONS, SERVICES } from '../../lib/labels';
import { useAppState } from '../../store/store';
import type { CaseSummary, Region, ServiceType } from '../../types';
import { cn } from '../../lib/utils';
import { Hint, HINTS } from '../../components/a11y/Hint';

export function SummaryReview() {
  const { t, l, announce } = usePrefs();
  const { user } = useAuth();
  const s = useAppState();
  const { draft } = useAssistantSession();
  const nav = useNavigate();
  const { speak: say } = useSpeech();
  const [form, setForm] = useState<CaseSummary | null>(draft?.summary ?? null);
  const [editing, setEditing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const providers = s.orgs.filter((o) => o.type === 'provider' && o.id !== 'nitaq');

  useEffect(() => { if (draft?.summary && !form) setForm(draft.summary); }, [draft?.summary, form]);
  useEffect(() => () => services.voice.cancel(), []);

  if (!form || !user) {
    return (
      <Card className="mx-auto max-w-xl">
        <EmptyState icon={<FileText className="size-6" />} title={t('لا يوجد ملخص للمراجعة بعد', 'No summary to review yet')}>
          <p>{t('ابدأ محادثة مع مساعد وصل، وسيُعدّ لك ملخصًا لتراجعه.', 'Start a conversation with the WASL Assistant and it will prepare a summary for you.')}</p>
          <LinkButton to="/app/assistant" className="mt-4">{t('بدء المحادثة', 'Start conversation')}</LinkButton>
        </EmptyState>
      </Card>
    );
  }

  const set = <K extends keyof CaseSummary>(k: K, v: CaseSummary[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const providerName = form.providerId ? l(s.orgs.find((o) => o.id === form.providerId)!.name) : t('لم يُحدَّد', 'Not identified');

  const spoken = [
    `${t('المشكلة', 'Problem')}: ${form.title}.`,
    `${t('الخدمة', 'Service')}: ${l(SERVICES[form.service])}. ${t('مقدم الخدمة', 'Provider')}: ${providerName}.`,
    `${t('بداية المشكلة', 'Started')}: ${form.startTime}. ${t('التكرار', 'Frequency')}: ${form.frequency}.`,
    `${t('الأثر', 'Impact')}: ${form.impact}. ${t('التواصل السابق', 'Previous contact')}: ${form.previousContact}.`,
    form.previousRef ? `${t('رقم البلاغ السابق', 'Previous reference')}: ${form.previousRef.split('').join(' ')}.` : '',
  ].join(' ');

  const listen = () => {
    if (speaking) { services.voice.cancel(); setSpeaking(false); return; }
    setSpeaking(true);
    say(spoken, () => setSpeaking(false));
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.title.trim()) e.title = t('عنوان المشكلة مطلوب', 'A problem title is required');
    if (!form.description.trim()) e.description = t('وصف المشكلة مطلوب', 'A description is required');
    setErrs(e);
    return !Object.keys(e).length;
  };

  const approve = () => {
    if (!validate()) { setEditing(true); announce(t('يرجى تصحيح الحقول المطلوبة', 'Please fix the required fields'), true); return; }
    setBusy(true);
    services.voice.cancel();
    const channel = draft?.messages.some((m) => m.from === 'customer' && m.channel === 'voice') ? 'voice' : 'text';
    const c = services.cases.createFromSummary({ customer: user, summary: form, conversation: draft?.messages ?? [], channel });
    announce(t(`تم إنشاء جواز الحالة ${c.id}`, `Case Passport ${c.id} created`), true);
    nav(`/app/cases/${c.id}?new=1`);
  };

  return (
    <div className="mx-auto max-w-4xl">
      <p className="eyebrow">{t('الخطوة ٢ — المراجعة والاعتماد', 'Step 2 — Review & approval')}</p>
      <h1 className="type-section font-bold text-navy">{t('راجع ملخص مشكلتك واعتمده', 'Review and approve your problem summary')}</h1>
      <p className="mt-1.5 max-w-2xl text-ink-muted">{t('هذا ما فهمه المساعد من محادثتك. صحّح أي معلومة غير دقيقة، ثم اعتمد الملخص. لن تُنشأ الحالة قبل اعتمادك.', 'This is what the assistant understood. Correct anything inaccurate, then approve. No case is created before your approval.')}</p>

      <ol className="my-6 flex flex-wrap items-center gap-2 text-sm" aria-label={t('خطوات الاعتماد', 'Approval steps')}>
        {[
          [<Eye key="a" className="size-4" />, t('مراجعة العميل', 'Customer review'), true],
          [<CheckCircle2 key="b" className="size-4" />, t('اعتماد الملخص', 'Approve summary'), false],
          [<FileText key="c" className="size-4" />, t('إنشاء الحالة', 'Create case'), false],
        ].map(([icon, label, cur], i) => (
          <li key={i} className={cn('flex items-center gap-2 rounded-xl px-3 py-2 font-semibold', cur ? 'bg-surface border border-line text-navy' : i === 1 ? 'bg-navy text-white' : 'bg-teal-600 text-white')} aria-current={cur ? 'step' : undefined}>
            <span aria-hidden>{icon}</span>{label}
          </li>
        ))}
      </ol>

      <section className="card" aria-labelledby="sum-h">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
          <h2 id="sum-h" className="flex items-center gap-2 text-xl font-bold text-navy"><FileText className="size-5 text-teal-600" aria-hidden />{t('ملخص المشكلة', 'Problem summary')}</h2>
          <span className="flex items-center gap-1 rounded-full bg-canvas px-3 py-1 text-xs text-ink-muted">
            {draft?.messages.some((m) => m.channel === 'voice') ? <Mic className="size-3.5" aria-hidden /> : <Keyboard className="size-3.5" aria-hidden />}
            {draft?.messages.some((m) => m.channel === 'voice') ? t('من محادثة صوتية', 'From a voice conversation') : t('من محادثة نصية', 'From a text conversation')}
          </span>
        </div>

        {!editing ? (
          <div className="p-5">
            <p className="text-sm text-ink-muted">{t('المشكلة', 'Problem')}</p>
            <p className="text-xl font-bold text-navy">{form.title}</p>
            <p className="mt-3 text-sm text-ink-muted">{t('وصف المشكلة بكلماتك', 'Description in your words')}</p>
            <blockquote className="mt-1 border-s-4 border-sky ps-3">“{form.description}”</blockquote>
            <dl className="mt-5 grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <KeyVal k={t('الخدمة المتأثرة', 'Affected service')} v={l(SERVICES[form.service])} />
              <KeyVal k={t('مقدم الخدمة', 'Service provider')} v={providerName} />
              <KeyVal k={t('بداية المشكلة', 'Problem started')} v={form.startTime} />
              <KeyVal k={t('التكرار والتوقيت', 'Frequency & timing')} v={form.frequency} />
              <KeyVal k={t('الأثر', 'Impact')} v={form.impact} />
              <KeyVal k={t('المنطقة', 'Region')} v={form.region ? l(REGIONS[form.region]) : t('لم تُحدَّد', 'Not specified')} />
              <KeyVal k={t('التواصل السابق', 'Previous support contact')} v={form.previousContact} />
              <KeyVal k={t('رقم البلاغ السابق', 'Previous complaint reference')} v={form.previousRef ? <span className="ltr-text num">{form.previousRef}</span> : t('غير متوفر', 'Not provided')} />
              <KeyVal className="sm:col-span-2" k={t('تفاصيل إضافية', 'Additional details')} v={form.additional} />
            </dl>
            <p className="mt-5 text-xs text-ink-muted">{t('المعلومات التي لم تذكرها تظهر كما هي («لم يحدده العميل») — لا يخمّن المساعد أي معلومة.', 'Anything you didn’t mention is shown as “not specified” — the assistant never guesses.')}</p>
          </div>
        ) : (
          <form className="grid gap-4 p-5 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); if (validate()) { setEditing(false); announce(t('تم حفظ التعديلات', 'Changes saved')); } }} noValidate>
            <Field className="sm:col-span-2" label={t('عنوان المشكلة', 'Problem title')} value={form.title} onChange={(e) => set('title', e.target.value)} error={errs.title} />
            <TextArea className="sm:col-span-2" label={t('وصف المشكلة', 'Problem description')} value={form.description} onChange={(e) => set('description', e.target.value)} error={errs.description} />
            <Select label={t('الخدمة المتأثرة', 'Affected service')} value={form.service} onChange={(e) => set('service', e.target.value as ServiceType)}>
              {(Object.keys(SERVICES) as ServiceType[]).map((k) => <option key={k} value={k}>{l(SERVICES[k])}</option>)}
            </Select>
            <Select label={t('مقدم الخدمة', 'Service provider')} value={form.providerId ?? ''} onChange={(e) => set('providerId', e.target.value || undefined)}>
              <option value="">{t('لا أعرف / غير محدد', 'Don’t know / not specified')}</option>
              {providers.map((p) => <option key={p.id} value={p.id}>{l(p.name)}</option>)}
            </Select>
            <Field label={t('بداية المشكلة', 'Problem started')} value={form.startTime} onChange={(e) => set('startTime', e.target.value)} />
            <Field label={t('التكرار والتوقيت', 'Frequency & timing')} value={form.frequency} onChange={(e) => set('frequency', e.target.value)} />
            <Field label={t('الأثر', 'Impact')} value={form.impact} onChange={(e) => set('impact', e.target.value)} />
            <Select label={t('المنطقة', 'Region')} value={form.region ?? ''} onChange={(e) => set('region', (e.target.value || undefined) as Region | undefined)}>
              <option value="">{t('غير محددة', 'Not specified')}</option>
              {(Object.keys(REGIONS) as Region[]).map((r) => <option key={r} value={r}>{l(REGIONS[r])}</option>)}
            </Select>
            <Field label={t('التواصل السابق', 'Previous contact')} value={form.previousContact} onChange={(e) => set('previousContact', e.target.value)} />
            <Field label={t('رقم البلاغ السابق (اختياري)', 'Previous reference (optional)')} dir="ltr" value={form.previousRef ?? ''} onChange={(e) => set('previousRef', e.target.value || undefined)} />
            <TextArea className="sm:col-span-2" label={t('تفاصيل إضافية', 'Additional details')} value={form.additional} onChange={(e) => set('additional', e.target.value)} />
            <div className="sm:col-span-2 flex justify-end"><Button type="submit" variant="secondary">{t('حفظ التعديلات', 'Save changes')}</Button></div>
          </form>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4">
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" icon={<Pencil className="size-4" aria-hidden />} onClick={() => setEditing((e) => !e)} aria-pressed={editing}>{editing ? t('إنهاء التعديل', 'Finish editing') : t('تعديل', 'Edit')}</Button>
            <Button variant="ghost" icon={speaking ? <Square className="size-4" aria-hidden /> : <Volume2 className="size-4" aria-hidden />} onClick={listen} disabled={!services.voice.synthesisSupported()}>
              {speaking ? t('إيقاف الاستماع', 'Stop listening') : t('استمع إلى الملخص', 'Listen to summary')}
            </Button>
            <LinkButton to="/app/assistant" variant="ghost" icon={<MessageCircle className="size-4" aria-hidden />}>{t('العودة إلى المحادثة', 'Back to conversation')}</LinkButton>
          </div>
          <Hint hint={HINTS.approve}><Button size="lg" onClick={approve} loading={busy} disabled={editing} icon={<CheckCircle2 className="size-5" aria-hidden />}>{t('اعتماد الملخص', 'Approve summary')}</Button></Hint>
        </div>
      </section>
      {!services.voice.synthesisSupported() && <Alert tone="info" className="mt-3">{t('الاستماع للملخص غير مدعوم في هذا المتصفح.', 'Listening to the summary is not supported in this browser.')}</Alert>}
      {editing && <p className="mt-3 text-sm text-ink-muted">{t('احفظ التعديلات أولًا لتتمكن من الاعتماد.', 'Save your changes first to enable approval.')}</p>}
    </div>
  );
}
