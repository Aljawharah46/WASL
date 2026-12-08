import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeftRight, CheckCircle2, FileCheck2, HelpCircle, Building2, Lock, MessageSquarePlus, Play, Scale, ShieldAlert, Users, Wrench } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { services, WaslError } from '../../services';
import { Alert, Badge, Button, Card, EmptyState, Field, KeyVal, Modal, Tabs, TextArea } from '../../components/ui';
import { CaseHistory, CustomerInfo, IncidentAlert, PassportCard, SummaryBlock } from '../../components/case/CaseParts';
import { can, canResolve, maskedCustomer, orgCanSee, pendingReview } from '../../lib/permissions';
import { orgName, deptName } from '../../services/mock/caseOps';
import { GOV_SERVICES, PRIORITIES, REGIONS, SERVICES, TASK_STATUSES, arHours } from '../../lib/labels';
import { slaProgress } from '../../services/mock/govOps';
import { useNow } from '../../hooks/useNow';
import { fmtDateTime, fmtRelative, fmtRemaining } from '../../lib/utils';
import type { CaseRecord, CaseTask } from '../../types';
import { useUrlParam } from '../../demo/useUrlParam';

type ModalKind = null | 'reject' | 'scope' | 'coop' | 'resolve' | 'update';
const TAB_IDS = ['details', 'history', 'collab'] as const;
type TabId = (typeof TAB_IDS)[number];
const URL_ACTIONS = ['scope', 'coop', 'update'] as const;

export function OrgCaseDetail() {
  const { id } = useParams();
  const { t, l, prefs, announce } = usePrefs();
  const { user, actor } = useAuth();
  const s = useAppState();
  const now = useNow(20_000);
  const [picked, setPicked] = useState<ModalKind>(null);
  // deep links: ?tab=collab, ?action=scope|coop|update (opens the dialog; the action itself is still validated)
  const [tab, setTab] = useUrlParam<TabId>('tab', TAB_IDS, 'details');
  const [urlAction, setUrlAction] = useUrlParam('action', URL_ACTIONS, null);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [answer, setAnswer] = useState('');
  const c = s.cases.find((x) => x.id === id);
  const modal: ModalKind = picked ?? (urlAction && c && c.status !== 'resolved' && c.responsibleOrgId === user?.orgId ? urlAction : null);
  const setModal = (m: ModalKind) => { setPicked(m); if (!m && urlAction) setUrlAction(null); };

  // authorization: organizations only see cases they are (or were) involved in, or are proposed to receive
  if (!c || !user || !actor || !orgCanSee(c, user.orgId)) {
    return <Card className="mx-auto max-w-xl"><EmptyState icon={<Lock className="size-6" />} title={t('لا يمكن عرض هذه الحالة', 'This case is not available')}>
      {t('تعرض كل جهة الحالات المرتبطة بها فقط، وفق صلاحيات تبادل البيانات.', 'Each organization only sees cases it is involved in, per data-sharing permissions.')}
    </EmptyState></Card>;
  }

  const me = user.orgId!;
  const responsible = c.responsibleOrgId === me;
  const proposedToMe = c.pendingTransfer?.toOrgId === me;
  const active = c.status !== 'resolved';
  const review = pendingReview(c);
  const myTasks = c.tasks.filter((x) => x.orgId === me);
  const openMandatory = c.tasks.filter((x) => x.status !== 'done' && x.mandatory !== false);
  const cust = maskedCustomer(s, c.customerId);
  const decideNew = active && can(user, 'case.accept') && (proposedToMe || (responsible && c.status === 'submitted' && !review && !c.pendingTransfer));
  const openQuestion = review && review.fromOrgId === me ? [...review.infoRequests].reverse().find((q) => !q.answer) : undefined;

  const run = (fn: () => void, ok: string): boolean => {
    try { fn(); setError(''); setModal(null); announce(ok); return true; }
    catch (e) { const m = e instanceof WaslError ? l(e.msg) : String(e); setError(m); announce(m, true); return false; }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <nav aria-label={t('مسار التنقل', 'Breadcrumb')} className="text-sm"><Link to="/org" className="font-semibold text-teal-600 hover:underline">{t('الحالات', 'Cases')}</Link> <span aria-hidden>/</span> <span className="ltr-text num">{c.id}</span></nav>
      <h1 className="sr-only">{t(`جواز الحالة ${c.id}`, `Case Passport ${c.id}`)}</h1>
      {error && !modal && <Alert tone="critical">{error}</Alert>}

      {/* context — only when it applies */}
      {proposedToMe && active && (
        <Alert tone="info" title={t('اقتُرح إسناد هذه الحالة إلى جهتكم', 'This case is proposed to your organization')}>
          {t(`تبقى ${l(orgName(s, c.responsibleOrgId))} مسؤولة حتى تقبلوا الحالة. راجعوا الملخص أدناه ثم اقبلوها، أو قدّموا طلب إعادة إسناد مع ذكر السبب.`, `${l(orgName(s, c.responsibleOrgId))} stays accountable until you accept. Review the summary below, then accept it or submit a reassignment request with a reason.`)}
        </Alert>
      )}
      {responsible && active && (review || c.pendingTransfer) && (
        <Alert tone="warning" title={t('الحالة قيد مراجعة الاختصاص', 'The case is under routing review')}>
          {c.pendingTransfer
            ? t(`اقتُرح إسنادها إلى ${l(orgName(s, c.pendingTransfer.toOrgId))}. تبقى جهتكم مسؤولة، وتستمر المهلة، حتى تقبل الجهة المقترحة.`, `Proposed to ${l(orgName(s, c.pendingTransfer.toOrgId))}. Your organization stays accountable, and the deadline keeps running, until they accept.`)
            : t('يراجعها فريق عمليات وصل. تبقى جهتكم مسؤولة وتستمر مراقبة المهلة خلال المراجعة.', 'WASL operations is reviewing it. Your organization stays accountable and the deadline keeps being monitored.')}
        </Alert>
      )}
      {openQuestion && review && (
        <Card className="p-4">
          <p className="flex items-center gap-2 font-bold text-navy"><HelpCircle className="size-5 text-high" aria-hidden />{t('طلب فريق عمليات وصل معلومات إضافية', 'WASL operations requested more information')}</p>
          <p className="mt-1 text-ink">{openQuestion.question}</p>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <div className="min-w-56 flex-1"><TextArea label={t('ردّكم', 'Your answer')} rows={2} value={answer} onChange={(e) => setAnswer(e.target.value)} /></div>
            <Button size="sm" disabled={!answer.trim()} onClick={() => { if (run(() => services.cases.answerInfoRequest(c.id, review.id, actor, answer), t('أُرسلت المعلومات', 'Information sent'))) setAnswer(''); }}>{t('إرسال', 'Send')}</Button>
          </div>
        </Card>
      )}
      {!responsible && !proposedToMe && active && (myTasks.length ? (
        <Alert tone="info" title={t('جهتكم مشاركة بمهمة تعاون', 'Your organization is collaborating on this case')}>
          {t(`الجهة المسؤولة: ${l(orgName(s, c.responsibleOrgId))}. يمكنكم تحديث مهامكم فقط من قسم «التعاون».`, `Responsible: ${l(orgName(s, c.responsibleOrgId))}. You can update your own tasks in “Collaboration”.`)}
        </Alert>
      ) : (
        <Alert tone="info" title={t('للاطلاع فقط', 'Read-only')}>{t(`الجهة المسؤولة الآن: ${l(orgName(s, c.responsibleOrgId))}.`, `Now responsible: ${l(orgName(s, c.responsibleOrgId))}.`)}</Alert>
      ))}

      <PassportCard c={c} state={s} viewerOrgId={me} />
      {c.incidentId && <IncidentAlert c={c} state={s} />}
      {c.gov && <GovContract c={c} />}
      {c.escalationReviewed && active && <Alert tone="critical" title={t('ملاحظة الجهة المنظمة', 'Regulator note')}>{c.escalationReviewed.note}</Alert>}

      {/* the employee understands the issue before deciding */}
      <Card className="p-5" aria-labelledby="sum-h">
        <h2 id="sum-h" className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink-muted"><FileCheck2 className="size-4 text-teal-600" aria-hidden />{c.gov ? t('الملخص المعتمد من الجهة المستفيدة', 'Summary approved by the client organization') : t('الملخص المعتمد من العميل', 'Customer-approved summary')}</h2>
        <SummaryBlock c={c} />
        <div className="mt-4"><CustomerInfo name={cust.name} phone={cust.phone} region={c.summary.region ? l(REGIONS[c.summary.region]) : undefined} approvedAt={c.approvedAt} /></div>
      </Card>

      {/* ------------------------------------------------- stage-appropriate actions */}
      {active && (decideNew || responsible) && (
        <Card className="p-5" aria-labelledby="act-h">
          <h2 id="act-h" className="text-lg font-bold text-navy">{t('الإجراء', 'Action')}</h2>
          {decideNew ? (
            <div className="mt-3">
              <label className="flex min-h-11 items-start gap-3 rounded-xl border border-line p-3">
                <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-teal-600" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                <span>{t('راجعت ملخص الحالة وأؤكد أنها ضمن اختصاص جهتي.', 'I reviewed the case summary and confirm it is within my organization’s scope.')}</span>
              </label>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button disabled={!confirmed} icon={<CheckCircle2 className="size-5" aria-hidden />}
                  onClick={() => { if (run(() => services.cases.accept(c.id, actor, confirmed), t('تم قبول الحالة وإشعار العميل', 'Case accepted and customer notified'))) setConfirmed(false); }}>
                  {t('قبول الحالة', 'Accept case')}
                </Button>
                <Button variant="outline" icon={<ArrowLeftRight className="size-5" aria-hidden />} onClick={() => setModal('reject')}>{t('طلب إعادة إسناد', 'Request reassignment')}</Button>
              </div>
            </div>
          ) : review || c.pendingTransfer ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {c.status === 'accepted' && <Button icon={<Play className="size-5" aria-hidden />} onClick={() => run(() => services.cases.startProcessing(c.id, actor), t('بدأت المعالجة', 'Processing started'))}>{t('بدء المعالجة', 'Start processing')}</Button>}
              {c.status === 'in_progress' && <Button variant="outline" icon={<MessageSquarePlus className="size-5" aria-hidden />} onClick={() => setModal('update')}>{t('إضافة تحديث', 'Add update')}</Button>}
              {c.status === 'submitted' && <p className="text-sm text-ink-muted">{t('لا يلزم إجراء منكم الآن؛ سيصلكم إشعار بقرار المراجعة.', 'No action needed now — you’ll be notified of the review decision.')}</p>}
            </div>
          ) : c.status === 'accepted' ? (
            <div className="mt-3">
              <Button icon={<Play className="size-5" aria-hidden />} onClick={() => run(() => services.cases.startProcessing(c.id, actor), t('بدأت المعالجة', 'Processing started'))}>{t('بدء المعالجة', 'Start processing')}</Button>
            </div>
          ) : c.status === 'in_progress' ? (
            <div className="mt-3">
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" icon={<MessageSquarePlus className="size-5" aria-hidden />} onClick={() => setModal('update')}>{t('إضافة تحديث', 'Add update')}</Button>
                {can(user, 'case.collaborate') && <Button variant="outline" icon={<Users className="size-5" aria-hidden />} onClick={() => setModal('coop')}>{t('طلب تعاون', 'Request collaboration')}</Button>}
                {can(user, 'case.scope_review') && <Button variant="outline" icon={<Scale className="size-5" aria-hidden />} onClick={() => setModal('scope')}>{t('طلب إعادة إسناد', 'Request reassignment')}</Button>}
                {canResolve(user, c) && <Button variant="secondary" icon={<CheckCircle2 className="size-5" aria-hidden />} onClick={() => setModal('resolve')}>{t('إكمال المعالجة', 'Complete processing')}</Button>}
              </div>
              {!canResolve(user, c) && <p className="mt-2 text-sm text-ink-muted">{t('الحالات الفنية يكمل معالجتها مقدم الخدمة؛ اطلب تعاونه أو قدّم طلب إعادة إسناد.', 'Technical cases are completed by the provider — request collaboration or submit a reassignment request.')}</p>}
              {openMandatory.length > 0 && <p className="mt-2 text-sm text-high">{t(`لا يمكن إكمال المعالجة قبل اكتمال ${openMandatory.length} مهمة تعاون إلزامية.`, `Processing can’t be completed until ${openMandatory.length} mandatory task(s) are done.`)}</p>}
            </div>
          ) : null}
        </Card>
      )}
      {!active && c.resolution && <Alert tone="success" title={t('تم الحل', 'Resolved')}>{c.resolution.text}<p className="mt-1 text-xs">{c.resolution.by} · {fmtDateTime(c.resolution.at, prefs.lang)}</p></Alert>}

      {/* ------------------------------------------------- three sections */}
      <Card className="p-5">
        <Tabs label={t('أقسام الحالة', 'Case sections')} value={tab} onChange={setTab} items={[
          { id: 'details', label: t('تفاصيل الحالة', 'Case details') },
          { id: 'history', label: t('سجل الحالة', 'Case history') },
          { id: 'collab', label: t('التعاون', 'Collaboration'), count: c.tasks.length },
        ]} />
        <div role="tabpanel" className="mt-5">
          {tab === 'details' && (
            <div className="space-y-5">
              <dl className="grid gap-4 sm:grid-cols-3">
                <KeyVal k={t('الخدمة', 'Service')} v={l(SERVICES[c.summary.service])} />
                <KeyVal k={t('المنطقة', 'Region')} v={c.summary.region ? l(REGIONS[c.summary.region]) : '—'} />
                <KeyVal k={t('آخر تحديث', 'Last update')} v={fmtRelative(c.lastUpdateAt, prefs.lang, now)} />
                <KeyVal k={t('أُنشئت', 'Created')} v={fmtDateTime(c.createdAt, prefs.lang)} />
                <KeyVal k={t('القسم المسند', 'Assigned department')} v={l(deptName(s, c.responsibleOrgId, c.departmentId) ?? { ar: '—', en: '—' })} />
                <KeyVal k={t('عدد عمليات النقل', 'Transfers')} v={<span className="num">{c.transfers.length}</span>} />
              </dl>
              <section>
                <h3 className="mb-1.5 font-bold text-navy">{t('تصنيف الأولوية', 'Priority classification')} — {l(PRIORITIES[c.priority.level])}</h3>
                <ul className="list-disc space-y-1 ps-5 text-sm">{c.priority.reasons.map((r, i) => <li key={i}>{l(r)}</li>)}</ul>
              </section>
              <p className="text-xs text-ink-muted">{t('المهل والأولوية والتوجيه قواعد محاكاة تجريبية قابلة للضبط — ليست مهلًا تنظيمية رسمية ولا نموذج ذكاء اصطناعي.', 'Deadlines, priority and routing are configurable prototype rules — not official SLAs or an AI model.')}</p>
            </div>
          )}
          {tab === 'history' && <CaseHistory c={c} state={s} />}
          {tab === 'collab' && <Collaboration c={c} onError={setError} />}
        </div>
      </Card>

      <CaseModals c={c} modal={modal} setModal={setModal} run={run} error={error} setError={setError} proposedToMe={proposedToMe} />
    </div>
  );
}

/* ------------------------------------------------------------- collaboration */
function Collaboration({ c, onError }: { c: CaseRecord; onError: (m: string) => void }) {
  const { t, l, prefs } = usePrefs();
  const { user } = useAuth();
  const s = useAppState();
  const me = user?.orgId;
  const responsible = c.responsibleOrgId === me;
  // the task's org may act on it; the accountable owner may also close legacy/internal or unrouted tasks so nothing stays blocked
  const actionable = (tk: CaseTask) => tk.orgId === me || (responsible && (tk.kind === 'internal' || tk.routingPending));
  if (!c.tasks.length) return <p className="text-sm text-ink-muted">{t('لا توجد مهام تعاون. يمكن للجهة المسؤولة طلب تعاون جهة أخرى أثناء المعالجة؛ يحدد وصل الجهة المناسبة.', 'No collaboration tasks. The responsible organization can request collaboration during processing; WASL determines the right organization.')}</p>;
  return (
    <div>
      <p className="mb-3 text-sm text-ink-muted">{t('التعاون لا ينقل ملكية الحالة؛ تبقى الجهة المسؤولة مسؤولة عن حلها.', 'Collaboration never transfers ownership; the responsible organization stays accountable.')}</p>
      <ul className="space-y-3">
        {c.tasks.map((tk) => actionable(tk) && c.status !== 'resolved'
          ? <TaskItem key={tk.id} c={c} tk={tk} onError={onError} />
          : (
            <li key={tk.id} className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-line p-3.5">
              <div className="min-w-0">
                <p className="font-bold text-navy">{tk.action}</p>
                <p className="text-sm text-ink-muted">{tk.routingPending ? t('بانتظار تحديد الجهة من فريق عمليات وصل', 'Awaiting WASL operations to set the organization') : l(orgName(s, tk.orgId))}{tk.kind === 'internal' && <> · {t('مهمة داخلية سابقة', 'legacy internal task')}</>}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Badge tone={tk.status === 'done' ? 'success' : tk.status === 'in_progress' ? 'navy' : 'info'}>{l(TASK_STATUSES[tk.status])}</Badge>
                {tk.mandatory !== false && tk.status !== 'done' && <Badge tone="neutral">{t('إلزامية', 'Mandatory')}</Badge>}
                {tk.status !== 'done' && <Badge tone={new Date(tk.deadline).getTime() < Date.now() ? 'critical' : 'neutral'}>{fmtRemaining(tk.deadline, prefs.lang)}</Badge>}
              </div>
            </li>
          ))}
      </ul>
    </div>
  );
}

function TaskItem({ c, tk, onError }: { c: CaseRecord; tk: CaseTask; onError: (m: string) => void }) {
  const { t, l, prefs, announce } = usePrefs();
  const { user, actor } = useAuth();
  const s = useAppState();
  const [note, setNote] = useState('');
  const act = (patch: { status?: CaseTask['status']; note?: string }, ok: string) => {
    try { services.cases.updateTask(c.id, tk.id, actor!, patch); setNote(''); announce(ok); }
    catch (e) { onError(e instanceof WaslError ? l(e.msg) : String(e)); }
  };
  const own = tk.orgId === user?.orgId;
  return (
    <li className="rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-bold text-navy"><Wrench className="size-4 text-teal-600" aria-hidden />{tk.action}</p>
          <p className="text-sm text-ink-muted">
            {own && tk.kind === 'cooperation' ? <>{t('طلب من ', 'Requested by ')}{l(orgName(s, tk.createdByOrgId))}</> : tk.routingPending ? t('بانتظار تحديد الجهة', 'Awaiting organization') : l(orgName(s, tk.orgId))}
            {tk.kind === 'internal' && <> · {t('مهمة داخلية سابقة', 'legacy internal task')}</>}
          </p>
          {tk.reason && <p className="mt-1 text-sm">{t('السبب: ', 'Why: ')}{tk.reason}</p>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={tk.status === 'done' ? 'success' : tk.status === 'in_progress' ? 'navy' : 'info'}>{l(TASK_STATUSES[tk.status])}</Badge>
          {tk.status !== 'done' && <Badge tone={new Date(tk.deadline).getTime() < Date.now() ? 'critical' : 'neutral'}>{fmtRemaining(tk.deadline, prefs.lang)}</Badge>}
        </div>
      </div>
      {tk.updates.length > 0 && (
        <ul className="mt-2 space-y-1 border-s-2 border-sky ps-3 text-sm">
          {tk.updates.map((u, i) => <li key={i}><span className="text-ink-muted">{fmtDateTime(u.at, prefs.lang)} · {u.by}:</span> {u.text}</li>)}
        </ul>
      )}
      {tk.status !== 'done' && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <div className="min-w-48 flex-1">
            <label htmlFor={`n-${tk.id}`} className="sr-only">{t('تحديث على المهمة', 'Task update')}</label>
            <input id={`n-${tk.id}`} value={note} onChange={(e) => setNote(e.target.value)} className="field-input min-h-11" placeholder={t('تحديث على المهمة…', 'Task update…')} />
          </div>
          <Button size="sm" variant="ghost" disabled={!note.trim()} onClick={() => act({ note }, t('أُضيف التحديث', 'Update added'))}>{t('إضافة', 'Add')}</Button>
          {own && tk.status === 'open' && <Button size="sm" variant="outline" onClick={() => act({ status: 'in_progress', note }, t('بدأ تنفيذ المهمة', 'Task started'))}>{t('بدء التنفيذ', 'Start')}</Button>}
          <Button size="sm" variant="secondary" icon={<CheckCircle2 className="size-4" aria-hidden />} onClick={() => act({ status: 'done', note: note || undefined }, t('اكتملت المهمة', 'Task completed'))}>{own ? t('تم الإنجاز', 'Mark done') : t('إغلاق المهمة', 'Close task')}</Button>
        </div>
      )}
    </li>
  );
}

/* ------------------------------------------------------------ modals */
function CaseModals({ c, modal, setModal, run: runRaw, error, setError, proposedToMe }: { c: CaseRecord; modal: ModalKind; setModal: (m: ModalKind) => void; run: (fn: () => void, ok: string) => boolean; error: string; setError: (s: string) => void; proposedToMe: boolean }) {
  const { t, l } = usePrefs();
  const { actor } = useAuth();
  const s = useAppState();
  const [reason, setReason] = useState('');
  const [text, setText] = useState('');
  const [hours, setHours] = useState(24);
  const [visible, setVisible] = useState(true);
  const [tried, setTried] = useState(false);
  const reset = () => { setReason(''); setText(''); setTried(false); };
  const close = () => { setModal(null); setError(''); reset(); };
  const run = (fn: () => void, ok: string) => { if (runRaw(fn, ok)) reset(); };
  const err = (cond: boolean, msg: string) => (tried && cond ? msg : undefined);
  const footer = (primary: ReactNode) => <><Button variant="ghost" onClick={close}>{t('إلغاء', 'Cancel')}</Button>{primary}</>;
  const openMandatory = c.tasks.filter((x) => x.status !== 'done' && x.mandatory !== false);
  const scope = modal === 'scope';

  return (
    <>
      <Modal open={modal === 'reject' || scope} onClose={close} title={t('طلب إعادة إسناد', 'Reassignment request')}
        footer={footer(<Button onClick={() => { setTried(true); if (!reason.trim()) return;
          run(() => scope ? services.cases.requestScopeReview(c.id, actor!, reason, text) : services.cases.reject(c.id, actor!, reason, text), t('أُرسل الطلب للمراجعة', 'Submitted for review')); }}>{t('إرسال للمراجعة', 'Submit for review')}</Button>)}>
        {error && <Alert tone="critical">{error}</Alert>}
        <p className="text-sm text-ink">
          {proposedToMe
            ? t(`لن تنتقل الحالة إلى جهتكم. تبقى ${l(orgName(s, c.responsibleOrgId))} مسؤولة، ويقيّم وصل الحالة مركزيًا.`, `The case won’t move to you. ${l(orgName(s, c.responsibleOrgId))} stays accountable and WASL evaluates the case centrally.`)
            : t('تلتزم جهتكم بالحالة المسندة إليها، ويمكنكم فقط تقديم طلب إعادة إسناد. يراجع موظف وصل سبب الطلب ويقرر الجهة المختصة؛ وإذا لم يكن السبب مبررًا يُسجَّل الطلب «إعادة إسناد غير مبررة». تبقى جهتكم مسؤولة وتستمر المهلة الأصلية حتى يُحسم الأمر.', 'Your organization stays responsible for its assigned case and can only submit a reassignment request. A WASL staff member reviews the reason and decides the competent organization; if the reason is not justified, the request is recorded as an “unjustified reassignment”. You stay accountable and the original deadline keeps running until it is settled.')}
        </p>
        <TextArea label={t('سبب طلب إعادة الإسناد (إلزامي)', 'Reason for reassignment (required)')} value={reason} onChange={(e) => setReason(e.target.value)}
          error={err(!reason.trim(), t('السبب مطلوب', 'A reason is required'))} placeholder={t('مثال: رقم الخدمة غير مسجل لدينا', 'e.g. The service number is not registered with us')} />
        <TextArea label={t('معلومات أو أدلة داعمة (اختياري)', 'Supporting information or evidence (optional)')} value={text} onChange={(e) => setText(e.target.value)} rows={3} />
      </Modal>

      <Modal open={modal === 'coop'} onClose={close} title={t('طلب تعاون', 'Request collaboration')}
        footer={footer(<Button onClick={() => { setTried(true); if (!text.trim() || !reason.trim()) return; run(() => services.cases.requestCollaboration(c.id, actor!, { need: text, reason, deadlineHours: hours }), t('أُرسل طلب التعاون', 'Collaboration requested')); }}>{t('إرسال الطلب', 'Send request')}</Button>)}>
        {error && <Alert tone="critical">{error}</Alert>}
        <Alert tone="info">{t('يحدد وصل الجهة المناسبة بقواعد التوجيه المركزية، أو يحيل الطلب لفريق عمليات وصل. لا تنتقل ملكية الحالة؛ تبقى جهتكم مسؤولة عن حلها.', 'WASL determines the right organization with its central routing rules, or refers it to WASL operations. Ownership does not move; you stay accountable.')}</Alert>
        <TextArea label={t('المساعدة المطلوبة', 'Help needed')} value={text} onChange={(e) => setText(e.target.value)} error={err(!text.trim(), t('صف المساعدة المطلوبة', 'Describe the help needed'))} placeholder={t('مثال: فحص كابل الألياف المغذي للحي', 'e.g. Inspect the district feeder fiber')} />
        <TextArea label={t('لماذا تحتاجونها؟', 'Why is it needed?')} value={reason} onChange={(e) => setReason(e.target.value)} error={err(!reason.trim(), t('السبب مطلوب', 'Reason required'))} />
        <Field label={t('المهلة المطلوبة بالساعات', 'Requested time (hours)')} type="number" min={1} max={240} value={hours} onChange={(e) => setHours(Math.max(1, Number(e.target.value) || 1))} />
      </Modal>

      <Modal open={modal === 'update'} onClose={close} title={t('إضافة تحديث على الحالة', 'Add a case update')}
        footer={footer(<Button onClick={() => { setTried(true); if (!text.trim()) return; run(() => services.cases.addUpdate(c.id, actor!, text, visible), t('أُضيف التحديث', 'Update added')); }}>{t('نشر التحديث', 'Post update')}</Button>)}>
        {error && <Alert tone="critical">{error}</Alert>}
        <TextArea label={t('نص التحديث', 'Update')} value={text} onChange={(e) => setText(e.target.value)} error={err(!text.trim(), t('اكتب التحديث', 'Write the update'))} />
        <label className="flex items-center gap-3"><input type="checkbox" className="size-5 accent-teal-600" checked={visible} onChange={(e) => setVisible(e.target.checked)} />{t('إظهار التحديث للعميل وإرسال إشعار له', 'Show to the customer and notify them')}</label>
      </Modal>

      <Modal open={modal === 'resolve'} onClose={close} title={t('إكمال المعالجة', 'Complete processing')}
        footer={footer(<Button variant="secondary" disabled={openMandatory.length > 0} onClick={() => { setTried(true); if (!text.trim()) return; run(() => services.cases.resolve(c.id, actor!, text), t('اكتملت المعالجة وأُشعر العميل', 'Processing completed and customer notified')); }}>{t('تأكيد الإكمال', 'Confirm')}</Button>)}>
        {error && <Alert tone="critical">{error}</Alert>}
        {openMandatory.length > 0 && (
          <Alert tone="warning" title={t('لا يمكن الإكمال بعد', 'Can’t complete yet')}>
            {t('مهام إلزامية غير مكتملة:', 'Open mandatory tasks:')}
            <ul className="mt-1 list-disc ps-5">{openMandatory.map((x) => <li key={x.id}>{l(orgName(s, x.orgId))}: {x.action}</li>)}</ul>
          </Alert>
        )}
        <TextArea label={t('شرح الحل (سيظهر للعميل)', 'Resolution explanation (shown to the customer)')} value={text} onChange={(e) => setText(e.target.value)} error={err(!text.trim(), t('اكتب شرح الحل', 'Explain the resolution'))} />
        {c.escalated && <p className="flex items-center gap-1.5 text-sm text-ink-muted"><ShieldAlert className="size-4" aria-hidden />{t('ستُشعر الجهة المنظمة بإغلاق هذه الحالة المصعّدة.', 'The regulator will be notified that this escalated case was closed.')}</p>}
      </Modal>
    </>
  );
}

/** Government case: the contracted service, its SLA and the critical-service class (from the entity's contract). */
function GovContract({ c }: { c: CaseRecord }) {
  const { t, l } = usePrefs();
  const s = useAppState();
  useNow(30_000);
  const g = c.gov!;
  const e = (s.gov ?? []).find((x) => x.id === g.entityId);
  const site = e?.sites.find((x) => x.id === g.siteId);
  const p = slaProgress(c)!;
  const pct = Math.round(p.used * 100);
  return (
    <Card className="p-5" aria-labelledby="gov-h">
      <h2 id="gov-h" className="mb-3 flex flex-wrap items-center gap-2 font-bold text-navy">
        <Building2 className="size-5 text-teal-600" aria-hidden />{t('مؤسسة أو جهة — بيانات العقد', 'Organization — contract details')}
        {g.critical && <Badge tone="critical">{t('خدمة حرجة', 'Critical service')}</Badge>}
      </h2>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <KeyVal k={t('الجهة', 'Entity')} v={e ? l(e.name) : '—'} />
        <KeyVal k={t('الموقع', 'Site')} v={site ? `${l(site.name)} — ${l(REGIONS[site.region])}` : '—'} />
        <KeyVal k={t('الخدمة', 'Service')} v={l(GOV_SERVICES[g.serviceKind])} />
        <KeyVal k={t('رقم العقد', 'Contract No.')} v={<span className="ltr-text num" dir="ltr">{g.contractId}</span>} />
        <KeyVal k={t('مستوى الخدمة المتفق عليه', 'Agreed service level')} v={t(`إصلاح خلال ${arHours(g.slaHours)}`, `Repair within ${g.slaHours} hours`)} />
        <KeyVal k={t('المستهلك من المهلة', 'SLA used')} v={<span className={p.breached ? 'num font-bold text-critical' : p.alert ? 'num font-bold text-high' : 'num'}>{c.resolution ? (p.met ? t('حُلّت ضمن المهلة', 'Resolved within SLA') : t('حُلّت بعد المهلة', 'Resolved after SLA')) : `${pct}%`}</span>} />
      </dl>
      {!c.resolution && p.alert && <Alert tone={p.breached ? 'critical' : 'warning'} className="mt-3">{p.breached ? t('تجاوزت الحالة مهلة العقد.', 'The case passed the contract SLA.') : t('استُهلك 75% أو أكثر من مهلة العقد — أعطِ الحالة أولوية.', '75% or more of the contract SLA is used — prioritise this case.')}</Alert>}
      <p className="mt-3 text-xs text-ink-muted">{t('الأولوية حسب شدة الانقطاع وعدد المتأثرين وأهمية الخدمة — لا تتأثر بقيمة العقد أو الدفع. بيانات المؤسسات والجهات مصنفة ومحمية بصلاحيات وصول مقيدة.', 'Priority follows severity, affected users and service criticality — never contract value or payment. Government entity data is classified and protected by restricted access.')}</p>
    </Card>
  );
}
