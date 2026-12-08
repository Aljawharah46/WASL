/**
 * Preventive coordination UI (institution ↔ contracted provider). Separate from cases: these are
 * verification requests ahead of a FORECAST risk window — never outage reports.
 */
import { useState } from 'react';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { usePrefs } from '../../app/providers';
import { Alert, Badge, Button, Modal, TextArea } from '../ui';
import { cn, fmtDateTime } from '../../lib/utils';
import { GOV_SERVICES } from '../../lib/labels';
import { orgName, WaslError } from '../../services/mock/caseOps';
import { ASKS } from '../../services/mock/intelligenceOps';
import { services } from '../../services';
import { LevelBadge, windowText } from './IntelUI';
import type { RiskAssessment } from '../../services/intelligence/types';
import type { AppState, CoordinationAsk, CoordinationRequest, CoordinationStatus, GovSite, User } from '../../types';

export const COORD_STATUS: Record<CoordinationStatus, { ar: string; en: string; tone: 'info' | 'teal' | 'navy' | 'success' | 'neutral' }> = {
  sent: { ar: 'مُرسل', en: 'Sent', tone: 'info' },
  acknowledged: { ar: 'تم الاستلام', en: 'Acknowledged', tone: 'teal' },
  reviewing: { ar: 'قيد المراجعة', en: 'Under review', tone: 'navy' },
  action_reported: { ar: 'أفاد المزود بالإجراء', en: 'Provider reported', tone: 'success' },
  closed: { ar: 'مغلق', en: 'Closed', tone: 'neutral' },
};

const actorOf = (u: User) => ({ id: u.id, name: u.name, role: u.role, orgId: u.orgId });
const errText = (e: unknown, l: (x: { ar: string; en: string }) => string) => (e instanceof WaslError ? l(e.msg) : String(e));

/** Institution: send a preventive verification request about one forecast to one contracted provider. */
export function CoordinationDialog({ open, onClose, risk, site, user, s }: { open: boolean; onClose: () => void; risk: RiskAssessment; site: GovSite; user: User; s: AppState }) {
  const { t, l, prefs, announce } = usePrefs();
  const providers = [...new Set(site.services.filter((v) => risk.affected.serviceIds.length === 0 || risk.affected.serviceIds.includes(v.id) || risk.kind === 'institutional').map((v) => v.providerId))];
  const [providerId, setProviderId] = useState(providers[0] ?? '');
  const [asks, setAsks] = useState<CoordinationAsk[]>(['verify_route']);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [sentId, setSentId] = useState('');
  const toggle = (k: CoordinationAsk) => setAsks((xs) => (xs.includes(k) ? xs.filter((x) => x !== k) : [...xs, k]));
  const send = () => {
    try {
      const id = services.intelligence.requestCoordination(actorOf(user), { riskId: risk.id, siteId: site.id, providerId, asks, note }, risk);
      setSentId(id); setError(''); announce(t(`أُرسل طلب التحقق ${id}`, `Verification request ${id} sent`));
    } catch (e) { setError(errText(e, l)); }
  };
  const close = () => { setSentId(''); setError(''); onClose(); };
  return (
    <Modal open={open} onClose={close} wide title={t('طلب تحقق وقائي من المزود', 'Preventive verification request')}
      footer={sentId ? <Button onClick={close}>{t('تم', 'Done')}</Button> : (
        <><Button variant="ghost" onClick={close}>{t('إلغاء', 'Cancel')}</Button>
          <Button variant="secondary" onClick={send} disabled={!providerId || !asks.length}>{t('إرسال الطلب', 'Send request')}</Button></>
      )}>
      {sentId ? (
        <Alert tone="success" title={t(`أُرسل الطلب ${sentId}`, `Request ${sentId} sent`)}>
          {t('سيظهر للمزود في قسم الرصد الاستباقي. لم يُنشأ بلاغ عطل ولم تبدأ أي مهلة.', 'The provider will see it in their Intelligence section. No outage report was created and no deadline started.')}
        </Alert>
      ) : (
        <>
          <Alert tone="info">{t('هذا طلب تحقق قبل نافذة خطر متوقعة، وليس بلاغ عطل: لا تُنشأ حالة ولا تبدأ مهلة، ولا يُعتبر أي إجراء منفذًا إلا بإفادة المزود.', 'This is a check before a forecast risk window, not an outage report: no case or deadline is created, and nothing counts as done until the provider reports it.')}</Alert>
          <div className="rounded-xl border border-line p-3 text-sm">
            <p className="flex flex-wrap items-center gap-2 font-bold text-navy"><LevelBadge level={risk.level} />{l(risk.title)}</p>
            <p className="mt-1 text-xs text-ink-muted">{l(site.name)} · <span className="num">{windowText(risk.window, prefs.lang)}</span></p>
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-ink">{t('المزود المتعاقد معه', 'Contracted provider')}</legend>
            <div className="flex flex-wrap gap-2">
              {providers.map((p) => (
                <label key={p} className={cn('flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm', providerId === p ? 'border-teal-600 bg-teal-50' : 'border-line')}>
                  <input type="radio" name="coord-provider" checked={providerId === p} onChange={() => setProviderId(p)} />
                  {l(orgName(s, p))}
                  <span className="text-xs text-ink-muted">({site.services.filter((v) => v.providerId === p).map((v) => l(GOV_SERVICES[v.kind])).join(t('، ', ', '))})</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-ink">{t('المطلوب التحقق منه', 'What to verify')}</legend>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {(Object.keys(ASKS) as CoordinationAsk[]).map((k) => (
                <label key={k} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm hover:bg-sky-50">
                  <input type="checkbox" checked={asks.includes(k)} onChange={() => toggle(k)} />{l(ASKS[k])}
                </label>
              ))}
            </div>
          </fieldset>
          <TextArea label={t('ملاحظة للمزود (اختياري)', 'Note to the provider (optional)')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={600} />
          {error && <p role="alert" className="text-sm font-medium text-critical">{error}</p>}
        </>
      )}
    </Modal>
  );
}

/** List of requests for the institution (sent) or the provider (received), with the allowed next step. */
export function CoordinationList({ items, side, user, s }: { items: CoordinationRequest[]; side: 'institution' | 'provider'; user: User; s: AppState }) {
  const { t, l, prefs, announce } = usePrefs();
  const [reporting, setReporting] = useState<CoordinationRequest | null>(null);
  const [error, setError] = useState('');
  const act = (fn: () => void, msg: string) => { try { fn(); setError(''); announce(msg); } catch (e) { setError(errText(e, l)); } };
  const a = actorOf(user);
  if (!items.length) return <p className="text-sm text-ink-muted">{side === 'institution' ? t('لم تُرسل طلبات تحقق وقائية بعد.', 'No preventive verification requests sent yet.') : t('لا توجد طلبات تحقق وقائية من العملاء المؤسسيين.', 'No preventive verification requests from institutional customers.')}</p>;
  return (
    <>
      {error && <p role="alert" className="mb-2 text-sm font-medium text-critical">{error}</p>}
      <ul className="space-y-3">
        {items.map((r) => {
          const entity = (s.gov ?? []).find((e) => e.id === r.entityId);
          const site = entity?.sites.find((x) => x.id === r.siteId);
          const st = COORD_STATUS[r.status];
          return (
            <li key={r.id} className="rounded-xl border border-line p-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="num font-bold text-teal-600" dir="ltr">{r.id}</span>
                <Badge tone={st.tone}>{t(st.ar, st.en)}</Badge>
                <Badge tone="neutral" className="border-dashed">{t('طلب وقائي — ليس بلاغ عطل', 'Preventive — not an outage report')}</Badge>
                <span className="ms-auto text-xs text-ink-muted">{fmtDateTime(r.createdAt, prefs.lang)}</span>
              </div>
              <p className="mt-2 font-semibold text-navy">
                {side === 'provider' ? `${l(entity?.name)} — ` : `${l(orgName(s, r.providerId))} — `}{l(site?.name)}
                <span className="font-normal text-ink-muted"> · {r.serviceIds.map((id) => site?.services.find((v) => v.id === id)).filter(Boolean).map((v) => `${l(GOV_SERVICES[v!.kind])} (${v!.contractId})`).join(t('، ', ', '))}</span>
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                <LevelBadge level={r.risk.level as 'watch'} />{l(r.risk.title)} · <span className="num">{windowText(r.risk.window, prefs.lang)}</span>
                {r.risk.weatherSource === 'simulated' && <Badge tone="navy">{t('مبني على محاكاة', 'Based on a simulation')}</Badge>}
              </p>
              <ul className="mt-2 list-disc ps-5">{r.asks.map((k) => <li key={k}>{l(ASKS[k])}</li>)}</ul>
              {r.note && <p className="mt-2 rounded-lg bg-canvas px-3 py-2">{r.note}</p>}
              {r.report && (
                <div className="mt-3 rounded-lg border border-success/30 bg-success-bg/50 px-3 py-2">
                  <p className="flex items-center gap-1.5 font-semibold text-success"><ShieldCheck className="size-4" aria-hidden />
                    {r.report.outcome === 'action_taken' ? t('إفادة المزود: تم تنفيذ إجراء وقائي', 'Provider statement: preventive action taken') : t('إفادة المزود: لا حاجة لإجراء', 'Provider statement: no action needed')}</p>
                  <p className="mt-1">{r.report.text}</p>
                  <p className="mt-1 text-xs text-ink-muted">{r.report.by} · {fmtDateTime(r.report.at, prefs.lang)} · {t('إفادة من المزود، لم يتحقق منها وصل', 'Reported by the provider, not verified by WASL')}</p>
                </div>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {side === 'provider' && r.status === 'sent' && <Button size="sm" variant="secondary" onClick={() => act(() => services.intelligence.acknowledge(r.id, a), t('تم تأكيد الاستلام', 'Acknowledged'))}>{t('تأكيد الاستلام', 'Acknowledge')}</Button>}
                {side === 'provider' && r.status === 'acknowledged' && <Button size="sm" variant="secondary" onClick={() => act(() => services.intelligence.startReview(r.id, a), t('بدأت المراجعة', 'Review started'))}>{t('بدء المراجعة', 'Start review')}</Button>}
                {side === 'provider' && r.status === 'reviewing' && <Button size="sm" variant="secondary" onClick={() => setReporting(r)}>{t('الإفادة بالإجراء المتخذ', 'Report the action taken')}</Button>}
                {side === 'institution' && r.status === 'action_reported' && <Button size="sm" variant="outline" icon={<CheckCircle2 className="size-4" aria-hidden />} onClick={() => act(() => services.intelligence.close(r.id, a), t('أُغلق الطلب', 'Request closed'))}>{t('إغلاق الطلب', 'Close request')}</Button>}
              </div>
              <details className="mt-2 text-xs text-ink-muted">
                <summary className="cursor-pointer">{t('السجل', 'History')}</summary>
                <ol className="mt-1 space-y-0.5 ps-4">{r.history.map((h, i) => <li key={i}>{fmtDateTime(h.at, prefs.lang)} — {t(COORD_STATUS[h.status].ar, COORD_STATUS[h.status].en)} · {h.by}</li>)}</ol>
              </details>
            </li>
          );
        })}
      </ul>
      {reporting && <ReportDialog r={reporting} onClose={() => setReporting(null)} user={user} />}
    </>
  );
}

function ReportDialog({ r, onClose, user }: { r: CoordinationRequest; onClose: () => void; user: User }) {
  const { t, l, announce } = usePrefs();
  const [outcome, setOutcome] = useState<'action_taken' | 'no_action_needed'>('action_taken');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const submit = () => {
    try { services.intelligence.report(r.id, actorOf(user), outcome, text); announce(t('أُرسلت الإفادة', 'Statement sent')); onClose(); }
    catch (e) { setError(errText(e, l)); }
  };
  return (
    <Modal open onClose={onClose} title={t(`الإفادة عن الطلب ${r.id}`, `Report on ${r.id}`)}
      footer={<><Button variant="ghost" onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button variant="secondary" onClick={submit}>{t('إرسال الإفادة', 'Send statement')}</Button></>}>
      <p className="text-sm text-ink-muted">{t('اذكر ما نفّذه فريقك فعلًا. تُعرض إفادتك للجهة كما كتبتها، ولا يعتبر وصل أي إجراء منفذًا تلقائيًا.', 'State what your team actually did. Your statement is shown to the institution as written; WASL never marks an action as done automatically.')}</p>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">{t('النتيجة', 'Outcome')}</legend>
        {(['action_taken', 'no_action_needed'] as const).map((o) => (
          <label key={o} className={cn('flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm', outcome === o ? 'border-teal-600 bg-teal-50' : 'border-line')}>
            <input type="radio" name="coord-outcome" checked={outcome === o} onChange={() => setOutcome(o)} />
            {o === 'action_taken' ? t('تم تنفيذ إجراء وقائي', 'Preventive action taken') : t('لا حاجة لإجراء', 'No action needed')}
          </label>
        ))}
      </fieldset>
      <TextArea label={t('وصف الإجراء أو السبب', 'Describe the action or the reason')} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} required error={error || undefined} />
    </Modal>
  );
}
