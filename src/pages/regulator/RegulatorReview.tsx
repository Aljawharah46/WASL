import { useMemo, useState } from 'react';
import { useUrlParam } from '../../demo/useUrlParam';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronLeft, FileWarning, Lock, Scale, ShieldAlert, Sparkles } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { services, WaslError } from '../../services';
import { Alert, Badge, Button, Card, DeadlineChip, EmptyState, Modal, PageHeader, PriorityBadge, Select, Tabs, TextArea } from '../../components/ui';
import { SummaryBlock, Timeline } from '../../components/case/CaseParts';
import { can } from '../../lib/permissions';
import { isCaseOrg } from '../../data/orgs';
import { orgName, REVIEW_KIND } from '../../services/mock/caseOps';
import { fmtDateTime } from '../../lib/utils';
import type { CaseRecord, EventType, ReviewDecision, RoutingReview } from '../../types';

const TAB_IDS = ['routing', 'escalation', 'reviewed'] as const;
type TabId = (typeof TAB_IDS)[number];
type Sel = { kind: 'routing'; c: CaseRecord; r: RoutingReview } | { kind: 'escalation'; c: CaseRecord };
const ROUTING_EVENTS: EventType[] = ['routed', 'rejected', 'scope_review_requested', 'routing_review_opened', 'routing_decision', 'reassignment_proposed', 'reassignment_declined', 'info_requested', 'info_provided', 'transferred', 'accepted', 'cooperation_requested'];

/**
 * Unified review: routing review (WASL operations) and regulatory escalation (regulatory reviewers)
 * share one page but keep separate causes, permissions and actions.
 */
export function RegulatorReview() {
  const { t, l, prefs } = usePrefs();
  const { user } = useAuth();
  const s = useAppState();
  const ops = can(user, 'routing.review');
  const [tab, setTab] = useUrlParam<TabId>('tab', TAB_IDS, ops ? 'routing' : 'escalation'); // deep-linkable: ?tab=reviewed
  const [sel, setSel] = useState<Sel | null>(null);

  const routing = useMemo(() => s.cases.filter((c) => c.status !== 'resolved').flatMap((c) => (c.reviews ?? []).filter((r) => r.status === 'pending').map((r) => ({ c, r })))
    .sort((a, b) => a.c.deadline.localeCompare(b.c.deadline)), [s.cases]);
  const escalation = s.cases.filter((c) => c.escalated && !c.escalationReviewed && c.status !== 'resolved').sort((a, b) => a.deadline.localeCompare(b.deadline));
  const reviewed = useMemo(() => [
    ...s.cases.flatMap((c) => (c.reviews ?? []).flatMap((r) => r.decisions.filter((d) => d.outcome !== 'info').map((d) => ({ at: d.at, c, label: REVIEW_KIND[r.kind], by: d.by, note: d.justification, orgId: d.orgId, outcome: d.outcome as ReviewDecision['outcome'] | 'escalation' })))),
    ...s.cases.filter((c) => c.escalationReviewed).map((c) => ({ at: c.escalationReviewed!.at, c, label: { ar: 'مراجعة تصعيد', en: 'Escalation review' }, by: c.escalationReviewed!.by, note: c.escalationReviewed!.note, orgId: undefined, outcome: 'escalation' as const })),
  ].sort((a, b) => b.at.localeCompare(a.at)), [s.cases]);

  // deep link ?open=<case id>: opens that pending review (only items listed on this page can be opened)
  const [openId, setOpenId] = useUrlParam('open', [...routing.map((x) => x.c.id), ...escalation.map((c) => c.id)], null);
  const [handled, setHandled] = useState<string | null>(null);
  if (!sel && openId && handled !== openId) {
    setHandled(openId);
    const rt = ops ? routing.find((x) => x.c.id === openId) : undefined;
    const es = escalation.find((c) => c.id === openId);
    const pick: Sel | null = rt ? { kind: 'routing', c: rt.c, r: rt.r } : es ? { kind: 'escalation', c: es } : null;
    if (pick) setSel(pick);
  }

  // keep the open item in sync with the store
  const live = sel && s.cases.find((c) => c.id === sel.c.id);
  const liveSel: Sel | null = !sel || !live ? null : sel.kind === 'routing' ? { kind: 'routing', c: live, r: (live.reviews ?? []).find((r) => r.id === sel.r.id) ?? sel.r } : { kind: 'escalation', c: live };

  const owner = (c: CaseRecord) => c.responsibleOrgId === 'wasl-ops'
    ? <Badge tone="info">{t('مسؤولية مراجعة مؤقتة — عمليات وصل', 'Temporary review ownership — WASL ops')}</Badge>
    : <b className="text-ink">{l(orgName(s, c.responsibleOrgId))}</b>;

  return (
    <div>
      <PageHeader title={t('المراجعة والتصعيد', 'Review & escalation')}
        sub={t('مراجعة الاختصاص من صلاحية فريق عمليات وصل، والتصعيد التنظيمي من صلاحية المراجع التنظيمي. اكتمال المراجعة لا يعني حل الحالة.', 'Routing review belongs to WASL operations; regulatory escalation to regulatory reviewers. Completing a review does not resolve the case.')} />
      <Card className="p-4">
        <Tabs label={t('أنواع المراجعة', 'Review types')} value={tab} onChange={setTab} items={[
          { id: 'routing', label: t('مراجعة الاختصاص', 'Routing review'), count: routing.length },
          { id: 'escalation', label: t('التصعيد', 'Escalation'), count: escalation.length },
          { id: 'reviewed', label: t('تمت المراجعة', 'Reviewed'), count: reviewed.length },
        ]} />
        <div role="tabpanel" className="mt-4">
          {tab === 'routing' && (
            <>
              {!ops && <p className="mb-3 flex items-center gap-1.5 text-sm text-ink-muted"><Lock className="size-4" aria-hidden />{t('للاطلاع فقط — قرارات التوجيه من صلاحية فريق عمليات وصل.', 'Read-only — routing decisions belong to WASL operations.')}</p>}
              {!routing.length ? <EmptyState icon={<Scale className="size-6" />} title={t('لا توجد طلبات مراجعة اختصاص', 'No routing reviews')} /> : (
                <ul className="divide-y divide-line rounded-xl border border-line">
                  {routing.map(({ c, r }) => (
                    <li key={r.id}>
                      <button type="button" onClick={() => setSel({ kind: 'routing', c, r })} className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-start hover:bg-sky-50">
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-navy"><span className="ltr-text num text-teal-600">{c.id}</span> — {c.summary.title}</p>
                          <p className="mt-0.5 text-sm text-ink-muted">{t('المسؤول الحالي: ', 'Accountable: ')}{owner(c)}</p>
                          <p className="mt-0.5 text-sm"><Badge tone={r.kind === 'loop' || r.kind === 'dispute' ? 'critical' : 'high'}>{l(REVIEW_KIND[r.kind])}</Badge> <span className="text-ink-muted">{r.reason}</span></p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5"><PriorityBadge level={c.priority.level} /><DeadlineChip c={c} /><ChevronLeft className="size-4 text-ink-muted ltr:rotate-180" aria-hidden /></div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          {tab === 'escalation' && (
            <>
              {ops && <p className="mb-3 flex items-center gap-1.5 text-sm text-ink-muted"><Lock className="size-4" aria-hidden />{t('للاطلاع فقط — مراجعة التصعيد من صلاحية المراجع التنظيمي.', 'Read-only — escalation review belongs to regulatory reviewers.')}</p>}
              {!escalation.length ? <EmptyState icon={<ShieldAlert className="size-6" />} title={t('لا توجد حالات مصعّدة بانتظار المراجعة', 'No escalations awaiting review')}>{t('استخدم «محاكاة تجاوز المهلة» من تحكم العرض لتجربة المسار.', 'Use “Simulate overdue” in the demo control to try the flow.')}</EmptyState> : (
                <ul className="divide-y divide-line rounded-xl border border-line">
                  {escalation.map((c) => {
                    const esc = s.events.find((e) => e.caseId === c.id && e.type === 'escalated');
                    return (
                      <li key={c.id}>
                        <button type="button" onClick={() => setSel({ kind: 'escalation', c })} className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-start hover:bg-sky-50">
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-navy"><span className="ltr-text num text-teal-600">{c.id}</span> — {c.summary.title}</p>
                            <p className="mt-0.5 text-sm text-ink-muted">{t('المسؤول الحالي: ', 'Accountable: ')}{owner(c)}</p>
                            <p className="mt-0.5 text-sm"><Badge tone="critical">{t('تجاوز المهلة', 'Deadline breach')}</Badge>{esc && <span className="text-ink-muted"> · {t('صُعّدت ', 'escalated ')}{fmtDateTime(esc.at, prefs.lang)}</span>}</p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5"><PriorityBadge level={c.priority.level} /><DeadlineChip c={c} /><ChevronLeft className="size-4 text-ink-muted ltr:rotate-180" aria-hidden /></div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
          {tab === 'reviewed' && (!reviewed.length ? <EmptyState icon={<CheckCircle2 className="size-6" />} title={t('لا توجد قرارات بعد', 'No decisions yet')} /> : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {reviewed.map((x, i) => (
                <li key={i} className="px-4 py-3.5">
                  <p className="font-bold text-navy"><Link to={`/regulator/cases/${x.c.id}`} className="hover:underline"><span className="ltr-text num text-teal-600">{x.c.id}</span> — {x.c.summary.title}</Link></p>
                  <p className="mt-0.5 text-sm">
                    <Badge tone={x.outcome === 'escalation' ? 'critical' : 'navy'}>{l(x.label)}</Badge>{' '}
                    {x.outcome === 'auto' ? t('قرار آلي (قواعد محاكاة)', 'Automatic (simulated rules)') : x.outcome === 'retain' ? t('إبقاء الجهة الحالية', 'Retained current organization') : x.outcome === 'escalation' ? '' : t(`إسناد مقترح إلى ${l(orgName(s, x.orgId))}`, `Proposed to ${l(orgName(s, x.orgId))}`)}
                  </p>
                  <p className="mt-0.5 text-sm text-ink">{x.note}</p>
                  <p className="text-xs text-ink-muted">{x.by} · {fmtDateTime(x.at, prefs.lang)} · {x.c.status === 'resolved' ? t('الحالة محلولة', 'Case resolved') : t('الحالة ما زالت نشطة', 'Case still active')}</p>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </Card>
      {liveSel && <ReviewDialog sel={liveSel} onClose={() => { setSel(null); if (openId) setOpenId(null); }} />}
    </div>
  );
}

function ReviewDialog({ sel, onClose }: { sel: Sel; onClose: () => void }) {
  const { t, l, prefs, announce } = usePrefs();
  const { user, actor } = useAuth();
  const s = useAppState();
  const { c } = sel;
  const r = sel.kind === 'routing' ? sel.r : undefined;
  const [outcome, setOutcome] = useState<Exclude<ReviewDecision['outcome'], 'auto'>>(r?.recommendation.orgId ? 'approve' : 'other');
  const [orgId, setOrgId] = useState('');
  const [note, setNote] = useState('');
  const [plan, setPlan] = useState(false);
  const [tried, setTried] = useState(false);
  const [err, setErr] = useState('');
  const canRoute = sel.kind === 'routing' && can(user, 'routing.review') && r?.status === 'pending';
  const canEscalate = sel.kind === 'escalation' && can(user, 'escalation.review');
  const events = s.events.filter((e) => e.caseId === c.id && (sel.kind === 'routing' ? ROUTING_EVENTS.includes(e.type) : true));
  const eligible = s.orgs.filter((o) => isCaseOrg(o) && o.id !== c.responsibleOrgId && !(r?.kind === 'collaboration' && o.id === r.fromOrgId));
  const collab = r?.kind === 'collaboration';

  const submit = () => {
    setTried(true);
    if (!note.trim() || (canRoute && outcome === 'other' && !orgId)) return;
    try {
      if (canRoute && r) services.cases.decideReview(c.id, r.id, actor!, { outcome, orgId: outcome === 'other' ? orgId : undefined, justification: note });
      else if (canEscalate) services.cases.regulatorReview(c.id, actor!, note, plan);
      announce(t('سُجّل القرار في سجل الحالة وأُشعرت الجهات المعنية', 'Decision recorded in the case history and parties notified'));
      onClose();
    } catch (e) { setErr(e instanceof WaslError ? l(e.msg) : String(e)); }
  };

  return (
    <Modal open wide onClose={onClose} title={<><span className="ltr-text num">{c.id}</span> — {c.summary.title}</>}
      footer={<><Button variant="ghost" onClick={onClose}>{t('إغلاق', 'Close')}</Button>{(canRoute || canEscalate) && <Button onClick={submit}>{t('تسجيل القرار', 'Record decision')}</Button>}</>}>
      {err && <Alert tone="critical">{err}</Alert>}
      <div className="flex flex-wrap gap-1.5"><PriorityBadge level={c.priority.level} /><DeadlineChip c={c} />
        <Badge tone="neutral">{t('المسؤول: ', 'Accountable: ')}{l(orgName(s, c.responsibleOrgId))}</Badge>
        {c.pendingTransfer && <Badge tone="info">{t('مقترحة لـ ', 'Proposed to ')}{l(orgName(s, c.pendingTransfer.toOrgId))}</Badge>}
      </div>

      {r && (
        <section className="space-y-2 rounded-xl border border-line p-3">
          <p className="font-bold text-navy">{l(REVIEW_KIND[r.kind])} · <span className="text-sm font-normal text-ink-muted">{r.openedBy}{r.fromOrgId && ` — ${l(orgName(s, r.fromOrgId))}`} · {fmtDateTime(r.openedAt, prefs.lang)}</span></p>
          <p><b>{t('السبب: ', 'Reason: ')}</b>{r.reason}</p>
          {r.evidence && <p><b>{t('معلومات داعمة: ', 'Supporting information: ')}</b>{r.evidence}</p>}
          {r.infoRequests.map((q, i) => (
            <p key={i} className="rounded-lg bg-canvas p-2 text-sm"><b>{t('سؤال: ', 'Question: ')}</b>{q.question}<br /><b>{t('الرد: ', 'Answer: ')}</b>{q.answer ?? t('بانتظار الرد', 'Awaiting answer')}</p>
          ))}
          <div className="rounded-lg bg-navy p-3 text-white">
            <p className="flex items-center gap-1.5 text-xs text-sky"><Sparkles className="size-3.5" aria-hidden />{t('توصية التوجيه المركزي — قواعد محاكاة، ليست نموذج ذكاء اصطناعي', 'Central routing recommendation — simulated rules, not an AI model')}</p>
            <p className="mt-1 font-bold">{r.recommendation.orgId ? l(orgName(s, r.recommendation.orgId)) : t('لا توجد جهة موصى بها', 'No recommended organization')}{' '}
              <Badge tone={r.recommendation.confident ? 'success' : 'high'}>{r.recommendation.confident ? t('قاطعة', 'Conclusive') : t('غير قاطعة', 'Not conclusive')}</Badge></p>
            <ul className="mt-1 list-disc ps-5 text-sm text-sky">{r.recommendation.rules.map((x, i) => <li key={i}>{l(x)}</li>)}</ul>
          </div>
        </section>
      )}

      <details open={sel.kind === 'escalation'} className="rounded-xl border border-line p-3">
        <summary className="cursor-pointer font-semibold text-navy">{t('الملخص المعتمد', 'Approved summary')}</summary>
        <div className="mt-3"><SummaryBlock c={c} /></div>
      </details>
      <details className="rounded-xl border border-line p-3">
        <summary className="cursor-pointer font-semibold text-navy">{t('السجل ذو الصلة', 'Relevant history')}</summary>
        <div className="mt-3"><Timeline events={events} state={s} /></div>
      </details>

      {canRoute && (
        <fieldset className="space-y-3">
          <legend className="mb-2 font-bold text-navy">{t('القرار', 'Decision')}</legend>
          {[
            ...(r?.recommendation.orgId ? [{ v: 'approve' as const, label: t(`اعتماد الجهة الموصى بها (${l(orgName(s, r.recommendation.orgId))})`, `Approve the recommended organization (${l(orgName(s, r.recommendation.orgId))})`) }] : []),
            { v: 'other' as const, label: t('اختيار جهة مؤهلة أخرى', 'Select another eligible organization') },
            ...(c.responsibleOrgId !== 'wasl-ops' ? [{ v: 'retain' as const, label: collab ? t('إغلاق طلب التعاون دون إسناد', 'Close the collaboration request without assigning') : t(`إعادة إسناد غير مبررة — إبقاء الحالة لدى ${l(orgName(s, c.responsibleOrgId))}`, `Unjustified reassignment — keep the case with ${l(orgName(s, c.responsibleOrgId))}`) }] : []),
            { v: 'info' as const, label: t('طلب معلومات إضافية', 'Request additional information') },
          ].map((o) => (
            <label key={o.v} className="flex min-h-11 items-center gap-3 rounded-xl border border-line px-3">
              <input type="radio" name="outcome" className="size-5 accent-teal-600" checked={outcome === o.v} onChange={() => setOutcome(o.v)} />{o.label}
            </label>
          ))}
          {outcome === 'other' && (
            <Select label={t('الجهة', 'Organization')} value={orgId} onChange={(e) => setOrgId(e.target.value)} error={tried && !orgId ? t('اختر الجهة', 'Choose an organization') : undefined}>
              <option value="">{t('اختر…', 'Choose…')}</option>{eligible.map((o) => <option key={o.id} value={o.id}>{l(o.name)}</option>)}
            </Select>
          )}
          <TextArea label={outcome === 'info' ? t('المعلومات المطلوبة', 'Information requested') : t('تبرير القرار (إلزامي)', 'Justification (required)')} value={note} onChange={(e) => setNote(e.target.value)}
            error={tried && !note.trim() ? t('التبرير مطلوب', 'A justification is required') : undefined} />
          {(outcome === 'approve' || outcome === 'other') && !collab && <p className="text-sm text-ink-muted">{t('تُسجّل الجهة كوجهة مقترحة؛ تبقى الجهة الحالية مسؤولة حتى تقبل الجهة الجديدة. لا تُعاد المهلة الأصلية.', 'The organization is recorded as the proposed destination; the current owner stays accountable until it accepts. The original deadline is not reset.')}</p>}
        </fieldset>
      )}
      {canEscalate && (
        <div className="space-y-3">
          <label className="flex min-h-11 items-center gap-3 rounded-xl border border-line px-3">
            <input type="checkbox" className="size-5 accent-teal-600" checked={plan} onChange={(e) => setPlan(e.target.checked)} />
            <FileWarning className="size-4 text-critical" aria-hidden />{t('طلب خطة معالجة عاجلة من الجهة المسؤولة', 'Request an urgent remediation plan from the responsible organization')}
          </label>
          <TextArea label={t('ملاحظة المراجع التنظيمي (إلزامية)', 'Regulatory reviewer note (required)')} value={note} onChange={(e) => setNote(e.target.value)} error={tried && !note.trim() ? t('الملاحظة مطلوبة', 'A note is required') : undefined} />
        </div>
      )}
      {!canRoute && !canEscalate && <p className="flex items-center gap-1.5 text-sm text-ink-muted"><Lock className="size-4" aria-hidden />{t('للاطلاع فقط وفق صلاحيات دورك.', 'Read-only for your role.')}</p>}
    </Modal>
  );
}
