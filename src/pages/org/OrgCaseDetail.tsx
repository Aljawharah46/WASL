import { useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeftRight, CheckCircle2, ClipboardList, FileCheck2, GitBranch, History, Link2, Lock, MessageSquarePlus, Network, Play,
  ShieldAlert, Sparkles, UserRound, Users, Wrench,
} from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { services, WaslError } from '../../services';
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Field, KeyVal, Modal, Select, Tabs, TextArea } from '../../components/ui';
import { CoordinationMap, DeadlineMeter, PassportCard, SummaryBlock, Timeline, TransferHistory } from '../../components/case/CaseParts';
import { can, canResolve, maskedCustomer, orgCanSee } from '../../lib/permissions';
import { orgName, deptName } from '../../services/mock/caseOps';
import { incidentImpact } from '../../services/mock/priorityRouting';
import { PRIORITIES, REGIONS, TASK_STATUSES } from '../../lib/labels';
import { useNow } from '../../hooks/useNow';
import { cn, fmtDateTime, fmtRemaining } from '../../lib/utils';
import type { CaseRecord, CaseTask } from '../../types';

type ModalKind = null | 'transfer' | 'task' | 'coop' | 'resolve' | 'update' | 'route';
type TabId = 'summary' | 'coord' | 'history' | 'responsibility' | 'related' | 'interactions';

export function OrgCaseDetail() {
  const { id } = useParams();
  const { t, l, prefs, announce } = usePrefs();
  const { user, actor } = useAuth();
  const s = useAppState();
  useNow(20_000);
  const [modal, setModal] = useState<ModalKind>(null);
  const [tab, setTab] = useState<TabId>('summary');
  const [error, setError] = useState('');
  const [reviewChecks, setReviewChecks] = useState({ read: false, jurisdiction: false });
  const c = s.cases.find((x) => x.id === id);
  const events = useMemo(() => s.events.filter((e) => e.caseId === id), [s.events, id]);

  if (!c || !user || !actor || !orgCanSee(c, user.orgId)) {
    return <Card className="mx-auto max-w-xl"><EmptyState icon={<Lock className="size-6" />} title={t('لا يمكن عرض هذه الحالة', 'This case is not available')}>
      {t('تعرض كل جهة الحالات المرتبطة بها فقط، وفق صلاحيات تبادل البيانات.', 'Each organization only sees cases it is involved in, per data-sharing permissions.')}
    </EmptyState></Card>;
  }

  const responsible = c.responsibleOrgId === user.orgId;
  const active = c.status !== 'resolved';
  const myTasks = c.tasks.filter((x) => x.orgId === user.orgId);
  const openTasks = c.tasks.filter((x) => x.status !== 'done');
  const cust = maskedCustomer(s, c.customerId);

  const run = (fn: () => void, ok: string): boolean => {
    try { fn(); setError(''); setModal(null); announce(ok); return true; }
    catch (e) { const m = e instanceof WaslError ? l(e.msg) : String(e); setError(m); announce(m, true); return false; }
  };

  return (
    <div className="space-y-6">
      <nav aria-label={t('مسار التنقل', 'Breadcrumb')} className="text-sm"><Link to="/org" className="font-semibold text-teal-600 hover:underline">{t('صندوق الحالات', 'Case inbox')}</Link> <span aria-hidden>/</span> <span className="ltr-text num">{c.id}</span></nav>
      <h1 className="sr-only">{t(`جواز الحالة ${c.id}`, `Case Passport ${c.id}`)}</h1>
      {error && !modal && <Alert tone="critical">{error}</Alert>}
      {!responsible && active && (myTasks.length ? (
        <Alert tone="info" title={t('جهتكم مشاركة بمهمة تنسيق', 'Your organization is cooperating on this case')}>
          {t(`الجهة المسؤولة عن الحالة: ${l(orgName(s, c.responsibleOrgId))}. يمكنكم تحديث مهامكم فقط.`, `Responsible: ${l(orgName(s, c.responsibleOrgId))}. You can update your own tasks only.`)}
        </Alert>
      ) : (
        <Alert tone="info" title={t('نُقلت المسؤولية إلى جهة أخرى', 'Responsibility moved to another organization')}>
          {t(`الجهة المسؤولة الآن: ${l(orgName(s, c.responsibleOrgId))}. يمكنكم متابعة سجل الحالة للاطلاع فقط.`, `Now responsible: ${l(orgName(s, c.responsibleOrgId))}. You can follow the case history (read-only).`)}
        </Alert>
      ))}
      {c.overdue && active && (
        <Alert tone="critical" title={t('تجاوزت الحالة المهلة المحددة', 'This case is past its deadline')}>
          {t('أُرسل تنبيه وصُعّد التأخير إلى الجهة المنظمة. يلزم اتخاذ إجراء فوري.', 'An alert was sent and the delay escalated to the regulator. Immediate action is required.')}
          {c.escalationReviewed && <p className="mt-1 font-semibold">{t('ملاحظة الجهة المنظمة: ', 'Regulator note: ')}{c.escalationReviewed.note}</p>}
        </Alert>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.45fr_1fr]">
        <div className="space-y-6">
          <PassportCard c={c} state={s} />

          {/* ------------------------------------------------- action panel */}
          {active && responsible && (
            <Card className="p-5" aria-labelledby="act-h">
              <h2 id="act-h" className="text-lg font-bold text-navy">{t('الإجراءات المتاحة', 'Available actions')}</h2>
              {c.status === 'submitted' ? (
                <div className="mt-3">
                  <p className="text-ink-muted">{t('مراجعة الإحالة والتأكد من الاختصاص قبل قبول المسؤولية.', 'Review the referral and confirm jurisdiction before accepting responsibility.')}</p>
                  <fieldset className="mt-3 space-y-2">
                    <legend className="sr-only">{t('قائمة المراجعة', 'Review checklist')}</legend>
                    <label className="flex min-h-11 items-center gap-3 rounded-xl border border-line px-3">
                      <input type="checkbox" className="size-5 accent-teal-600" checked={reviewChecks.read} onChange={(e) => setReviewChecks((r) => ({ ...r, read: e.target.checked }))} />
                      {t('راجعتُ الملخص المعتمد من العميل وسجل الحالة', 'I reviewed the customer-approved summary and history')}
                    </label>
                    <label className="flex min-h-11 items-center gap-3 rounded-xl border border-line px-3">
                      <input type="checkbox" className="size-5 accent-teal-600" checked={reviewChecks.jurisdiction} onChange={(e) => setReviewChecks((r) => ({ ...r, jurisdiction: e.target.checked }))} />
                      {t('أؤكد أن الحالة ضمن اختصاص جهتنا', 'I confirm the case is within our jurisdiction')}
                    </label>
                  </fieldset>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button disabled={!reviewChecks.read || !reviewChecks.jurisdiction} icon={<CheckCircle2 className="size-5" aria-hidden />}
                      onClick={() => run(() => services.cases.accept(c.id, actor), t('تم قبول المسؤولية وإشعار العميل', 'Responsibility accepted and customer notified'))}>
                      {t('قبول المسؤولية', 'Accept responsibility')}
                    </Button>
                    <Button variant="outline" icon={<ArrowLeftRight className="size-5" aria-hidden />} onClick={() => setModal('transfer')}>{t('خارج الاختصاص — إعادة توجيه', 'Out of jurisdiction — reroute')}</Button>
                    {can(user, 'routing.correct') && <Button variant="ghost" icon={<Sparkles className="size-5" aria-hidden />} onClick={() => setModal('route')}>{t('تصحيح التوجيه الآلي', 'Correct auto-routing')}</Button>}
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  {c.status === 'accepted' && <Button icon={<Play className="size-5" aria-hidden />} onClick={() => run(() => services.cases.startProcessing(c.id, actor), t('بدأت المعالجة', 'Processing started'))}>{t('بدء المعالجة', 'Start processing')}</Button>}
                  <Button variant="outline" icon={<MessageSquarePlus className="size-5" aria-hidden />} onClick={() => setModal('update')}>{t('إضافة تحديث', 'Add update')}</Button>
                  {can(user, 'case.task.internal') && <Button variant="outline" icon={<ClipboardList className="size-5" aria-hidden />} onClick={() => setModal('task')}>{t('إسناد مهمة لقسم', 'Assign to department')}</Button>}
                  {can(user, 'case.cooperate') && <Button variant="outline" icon={<Users className="size-5" aria-hidden />} onClick={() => setModal('coop')}>{t('طلب تعاون جهة أخرى', 'Request cooperation')}</Button>}
                  {can(user, 'case.transfer') && <Button variant="outline" icon={<ArrowLeftRight className="size-5" aria-hidden />} onClick={() => setModal('transfer')}>{t('نقل الحالة', 'Transfer case')}</Button>}
                  {canResolve(user, c)
                    ? <Button variant="secondary" icon={<CheckCircle2 className="size-5" aria-hidden />} onClick={() => setModal('resolve')}>{t('حل الحالة', 'Resolve case')}</Button>
                    : <p className="w-full text-sm text-ink-muted">{t('الحالات الفنية تُحل لدى مقدم الخدمة؛ انقلها إليه أو اطلب تعاونه.', 'Technical cases are resolved by the provider — transfer or request cooperation.')}</p>}
                  {openTasks.length > 0 && <p className="w-full text-sm text-high">{t(`لا يمكن إغلاق الحالة قبل اكتمال ${openTasks.length} مهمة.`, `The case can’t be closed until ${openTasks.length} task(s) are complete.`)}</p>}
                </div>
              )}
            </Card>
          )}

          {/* my tasks (for cooperating orgs and internal ones) */}
          {myTasks.length > 0 && (
            <Card>
              <CardHeader title={responsible ? t('مهام جهتنا', 'Our tasks') : t('المهمة المطلوبة من جهتكم', 'Task requested from you')} icon={<Wrench className="size-5" />} />
              <ul className="space-y-3 px-5 pb-5">{myTasks.map((tk) => <TaskItem key={tk.id} c={c} tk={tk} onError={setError} />)}</ul>
            </Card>
          )}

          <Card className="p-5">
            <Tabs label={t('تفاصيل جواز الحالة', 'Passport details')} value={tab} onChange={setTab} items={[
              { id: 'summary', label: t('الملخص المعتمد', 'Approved summary') },
              { id: 'coord', label: t('التنسيق والمهام', 'Coordination & tasks'), count: c.tasks.length },
              { id: 'history', label: t('سجل الأحداث', 'Event history'), count: events.length },
              { id: 'responsibility', label: t('المسؤولية والنقل', 'Responsibility & transfers'), count: c.transfers.length },
              { id: 'related', label: t('الحوادث المرتبطة', 'Related incidents') },
              { id: 'interactions', label: t('التفاعلات السابقة', 'Previous interactions') },
            ]} />
            <div role="tabpanel" className="mt-5">
              {tab === 'summary' && <SummaryBlock c={c} />}
              {tab === 'coord' && (
                <div className="space-y-6">
                  <CoordinationMap c={c} state={s} />
                  <AllTasks c={c} />
                </div>
              )}
              {tab === 'history' && <><p className="mb-4 flex items-center gap-1.5 text-sm text-ink-muted"><History className="size-4" aria-hidden />{t('سجل إلحاقي فقط: لا يمكن تعديل الأحداث أو حذفها.', 'Append-only: events cannot be edited or deleted.')}</p><Timeline events={events} state={s} /></>}
              {tab === 'responsibility' && (
                <div className="space-y-6">
                  <section>
                    <h3 className="mb-2 flex items-center gap-2 font-bold text-navy"><GitBranch className="size-4 text-teal-600" aria-hidden />{t('قرار التوجيه الآلي', 'Automatic routing decision')} <Badge tone="neutral" className="border-dashed">{t('محاكاة قائمة على قواعد', 'Rule-based simulation')}</Badge></h3>
                    <ul className="list-disc space-y-1 ps-5 text-sm">{c.routing.rules.map((r, i) => <li key={i}>{l(r)}</li>)}</ul>
                    <p className="mt-2 text-sm text-ink-muted">{t('الجهة المقترحة: ', 'Suggested: ')}{l(orgName(s, c.routing.suggestedOrgId))}{c.routing.suggestedDepartmentId && ` — ${l(deptName(s, c.routing.suggestedOrgId, c.routing.suggestedDepartmentId))}`}</p>
                    {c.routing.corrected && <Alert tone="info" className="mt-2">{t('صحّحه ', 'Corrected by ')}{c.routing.corrected.by}: {c.routing.corrected.reason}</Alert>}
                  </section>
                  <section>
                    <h3 className="mb-2 font-bold text-navy">{t('تصنيف الأولوية', 'Priority classification')} — {l(PRIORITIES[c.priority.level])}</h3>
                    <ul className="list-disc space-y-1 ps-5 text-sm">{c.priority.reasons.map((r, i) => <li key={i}>{l(r)}</li>)}</ul>
                  </section>
                  <section>
                    <h3 className="mb-2 font-bold text-navy">{t('سجل نقل المسؤولية', 'Responsibility transfers')}</h3>
                    <TransferHistory c={c} state={s} />
                  </section>
                </div>
              )}
              {tab === 'related' && <RelatedIncident c={c} />}
              {tab === 'interactions' && (
                <div className="space-y-4">
                  <dl className="grid gap-4 sm:grid-cols-2">
                    <KeyVal k={t('التواصل السابق مع مقدم الخدمة', 'Previous contact with provider')} v={c.summary.previousContact} />
                    <KeyVal k={t('رقم البلاغ السابق', 'Previous reference')} v={c.summary.previousRef ? <span className="ltr-text num">{c.summary.previousRef}</span> : t('غير متوفر', 'Not provided')} />
                    <KeyVal k={t('عدد مرات شرح العميل للمشكلة', 'Times the customer explained')} v={<span className="num">{c.descriptions}</span>} />
                    <KeyVal k={t('قناة المحادثة', 'Conversation channel')} v={c.channel === 'voice' ? t('صوتية', 'Voice') : c.channel === 'text' ? t('نصية', 'Text') : t('بيانات العرض', 'Seed')} />
                  </dl>
                  {c.conversation.length > 0 ? (
                    <ol className="space-y-2 rounded-xl bg-canvas p-3 text-sm">
                      {c.conversation.map((m) => <li key={m.id}><span className={cn('font-bold', m.from === 'customer' ? 'text-navy' : 'text-teal-600')}>{m.from === 'customer' ? t('العميل', 'Customer') : t('مساعد وصل', 'WASL')}:</span> {m.text}</li>)}
                    </ol>
                  ) : <p className="text-sm text-ink-muted">{t('لا توجد محادثة مرفقة لهذه الحالة التجريبية.', 'No conversation attached to this seeded case.')}</p>}
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* ---------------------------------------------------- side column */}
        <div className="space-y-6">
          <Card className="p-5"><DeadlineMeter c={c} />{c.status === 'resolved' && c.resolution && <Alert tone="success" title={t('تم الحل', 'Resolved')}>{c.resolution.text}<p className="mt-1 text-xs">{c.resolution.by} · {fmtDateTime(c.resolution.at, prefs.lang)}</p></Alert>}</Card>
          <Card>
            <CardHeader title={t('العميل (بيانات مشتركة وفق الصلاحيات)', 'Customer (shared per permissions)')} icon={<UserRound className="size-5" />} />
            <dl className="grid grid-cols-2 gap-4 px-5 pb-5">
              <KeyVal k={t('الاسم', 'Name')} v={cust.name} />
              <KeyVal k={t('الجوال', 'Mobile')} v={<span className="ltr-text num">{cust.phone}</span>} />
              <KeyVal k={t('المنطقة', 'Region')} v={c.summary.region ? l(REGIONS[c.summary.region]) : '—'} />
              <KeyVal k={t('اعتمد الملخص', 'Approved')} v={fmtDateTime(c.approvedAt, prefs.lang)} />
            </dl>
            <p className="flex items-start gap-2 border-t border-line px-5 py-3 text-xs text-ink-muted"><Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />{t('تُشارك بيانات الحالة فقط. لا وصول لقواعد بيانات الجهات الأخرى.', 'Only case data is shared. No access to other organizations’ databases.')}</p>
          </Card>
          <Card>
            <CardHeader title={t('آخر الأحداث', 'Latest events')} icon={<History className="size-5" />} />
            <div className="px-5 pb-5"><Timeline events={events.slice(-6)} state={s} compact /></div>
          </Card>
        </div>
      </div>

      <CaseModals c={c} modal={modal} setModal={setModal} run={run} error={error} setError={setError} />
    </div>
  );
}

/* ------------------------------------------------------------- tasks */
function TaskItem({ c, tk, onError }: { c: CaseRecord; tk: CaseTask; onError: (m: string) => void }) {
  const { t, l, prefs, announce } = usePrefs();
  const { actor } = useAuth();
  const s = useAppState();
  const [note, setNote] = useState('');
  const act = (patch: { status?: CaseTask['status']; note?: string }, ok: string) => {
    try { services.cases.updateTask(c.id, tk.id, actor!, patch); setNote(''); announce(ok); }
    catch (e) { onError(e instanceof WaslError ? l(e.msg) : String(e)); }
  };
  const dept = deptName(s, tk.orgId, tk.departmentId);
  return (
    <li className="rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-bold text-navy">{tk.action}</p>
          <p className="text-sm text-ink-muted">{dept ? l(dept) : l(orgName(s, tk.orgId))} · {t('المسؤول: ', 'Owner: ')}{tk.assignee}</p>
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
      {tk.status !== 'done' && c.status !== 'resolved' && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <div className="min-w-48 flex-1">
            <label htmlFor={`n-${tk.id}`} className="sr-only">{t('تحديث على المهمة', 'Task update')}</label>
            <input id={`n-${tk.id}`} value={note} onChange={(e) => setNote(e.target.value)} className="field-input min-h-11" placeholder={t('تحديث على المهمة…', 'Task update…')} />
          </div>
          <Button size="sm" variant="ghost" disabled={!note.trim()} onClick={() => act({ note }, t('أُضيف التحديث', 'Update added'))}>{t('إضافة', 'Add')}</Button>
          {tk.status === 'open' && <Button size="sm" variant="outline" onClick={() => act({ status: 'in_progress', note }, t('بدأ تنفيذ المهمة', 'Task started'))}>{t('بدء التنفيذ', 'Start')}</Button>}
          <Button size="sm" variant="secondary" icon={<CheckCircle2 className="size-4" aria-hidden />} onClick={() => act({ status: 'done', note: note || undefined }, t('اكتملت المهمة', 'Task completed'))}>{t('تم الإنجاز', 'Mark done')}</Button>
        </div>
      )}
    </li>
  );
}

function AllTasks({ c }: { c: CaseRecord }) {
  const { t, l, prefs } = usePrefs();
  const s = useAppState();
  if (!c.tasks.length) return <p className="text-sm text-ink-muted">{t('لا توجد مهام بعد. يمكن إسناد مهام لأقسام داخلية أو طلب تعاون جهة أخرى تحت الجواز نفسه.', 'No tasks yet. Assign internal tasks or request another organization’s cooperation under this passport.')}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] text-sm">
        <caption className="sr-only">{t('مهام الحالة', 'Case tasks')}</caption>
        <thead className="text-ink-muted"><tr className="border-b border-line">
          {[t('الجهة / القسم', 'Org / dept'), t('الإجراء المطلوب', 'Required action'), t('المسؤول', 'Owner'), t('المهلة', 'Deadline'), t('الحالة', 'Status')].map((h) => <th key={h} scope="col" className="px-2 py-2 text-start font-semibold">{h}</th>)}
        </tr></thead>
        <tbody>
          {c.tasks.map((tk) => (
            <tr key={tk.id} className="border-b border-line last:border-0">
              <td className="px-2 py-2.5 font-semibold">{l(orgName(s, tk.orgId))}{tk.departmentId && <span className="block text-xs text-ink-muted">{l(deptName(s, tk.orgId, tk.departmentId))}</span>}</td>
              <td className="px-2 py-2.5">{tk.action}{tk.kind === 'cooperation' && <Badge tone="info" className="ms-1">{t('تعاون', 'Cooperation')}</Badge>}</td>
              <td className="px-2 py-2.5">{tk.assignee}</td>
              <td className="px-2 py-2.5 num">{fmtDateTime(tk.deadline, prefs.lang)}</td>
              <td className="px-2 py-2.5"><Badge tone={tk.status === 'done' ? 'success' : tk.status === 'in_progress' ? 'navy' : 'info'}>{l(TASK_STATUSES[tk.status])}</Badge></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-ink-muted">{t('إكمال مهمة واحدة لا يغلق الحالة ما دامت مهام أخرى مطلوبة.', 'Completing one task does not close the case while other tasks remain.')}</p>
    </div>
  );
}

function RelatedIncident({ c }: { c: CaseRecord }) {
  const { t, l } = usePrefs();
  const s = useAppState();
  const inc = s.incidents.find((i) => i.id === c.incidentId);
  if (!inc) return <EmptyState icon={<Network className="size-6" />} title={t('لا توجد بلاغات مرتبطة', 'No related complaints')}>{t('لم يرصد النظام بلاغات متشابهة تشير إلى عطل مشترك.', 'No similar complaints indicating a shared outage were detected.')}</EmptyState>;
  const imp = incidentImpact(inc, s);
  return (
    <div>
      <div className="rounded-xl bg-navy p-4 text-white">
        <p className="flex items-center gap-1.5 text-sm text-sky"><Sparkles className="size-4" aria-hidden />{t('اكتشاف آلي (محاكاة قائمة على قواعد)', 'Automatic detection (rule-based simulation)')}</p>
        <p className="mt-1 text-lg font-bold">{t('بلاغات متشابهة قد تكون ناتجة عن عطل مشترك', 'Similar complaints that may come from a shared outage')}</p>
        <p className="text-sm text-sky">{inc.id} · {l(inc.title)}</p>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        <KeyVal k={t('المتضررون المقدّرون', 'Estimated affected')} v={<span className="num">{imp.affected.toLocaleString('en')}</span>} />
        <KeyVal k={t('المناطق', 'Regions')} v={<span className="num">{imp.regions.length}</span>} />
        <KeyVal k={t('جوازات حالات مرتبطة', 'Linked passports')} v={<span className="num">{imp.cases.length}</span>} />
      </dl>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {imp.regions.map((r) => {
          const reports = imp.signals.filter((x) => x.region === r).reduce((a, x) => a + x.reports, 0);
          const cases = imp.cases.filter((x) => x.summary.region === r).length;
          return <li key={r} className="flex items-center justify-between rounded-xl border border-line px-3 py-2"><span className="font-semibold">{l(REGIONS[r])}</span><span className="text-sm text-ink-muted num">{t(`${reports} بلاغ · ${cases} جواز`, `${reports} reports · ${cases} passports`)}</span></li>;
        })}
      </ul>
      <Link to="/org/incidents" className="mt-4 inline-flex items-center gap-1 font-semibold text-teal-600 hover:underline"><Link2 className="size-4" aria-hidden />{t('عرض تحليل العطل المشترك', 'View shared-outage analysis')}</Link>
    </div>
  );
}

/* ------------------------------------------------------------ modals */
function CaseModals({ c, modal, setModal, run: runRaw, error, setError }: { c: CaseRecord; modal: ModalKind; setModal: (m: ModalKind) => void; run: (fn: () => void, ok: string) => boolean; error: string; setError: (s: string) => void }) {
  const { t, l } = usePrefs();
  const { user, actor } = useAuth();
  const s = useAppState();
  const [toOrg, setToOrg] = useState('');
  const [reason, setReason] = useState('');
  const [text, setText] = useState('');
  const [dept, setDept] = useState('');
  const [assignee, setAssignee] = useState('');
  const [hours, setHours] = useState(4);
  const [visible, setVisible] = useState(true);
  const [tried, setTried] = useState(false);
  const close = () => { setModal(null); setError(''); setReason(''); setText(''); setToOrg(''); setDept(''); setAssignee(''); setTried(false); };
  /** keep the dialog open (with its error) when the action fails */
  const run = (fn: () => void, ok: string) => { if (runRaw(fn, ok)) { setReason(''); setText(''); setToOrg(''); setDept(''); setAssignee(''); setTried(false); } };
  const others = s.orgs.filter((o) => o.type !== 'regulator' && o.id !== c.responsibleOrgId);
  const myOrg = s.orgs.find((o) => o.id === user?.orgId);
  const err = (cond: boolean, msg: string) => (tried && cond ? msg : undefined);
  const footer = (primary: ReactNode) => <><Button variant="ghost" onClick={close}>{t('إلغاء', 'Cancel')}</Button>{primary}</>;
  const openTasks = c.tasks.filter((x) => x.status !== 'done');

  return (
    <>
      <Modal open={modal === 'transfer'} onClose={close} title={t('نقل الحالة إلى جهة أخرى', 'Transfer the case')}
        footer={footer(<Button onClick={() => { setTried(true); if (!toOrg || !reason.trim()) return; run(() => services.cases.transfer(c.id, actor!, toOrg, reason), t('تم نقل الحالة بكامل سياقها', 'Case transferred with full context')); }}>{t('تأكيد النقل', 'Confirm transfer')}</Button>)}>
        {error && <Alert tone="critical">{error}</Alert>}
        <Alert tone="info">{t(`سيبقى المعرّف ${c.id} والملخص المعتمد والسجل كما هي. لن يُطلب من العميل إعادة الشرح.`, `${c.id}, the approved summary and history stay intact. The customer won’t be asked to explain again.`)}</Alert>
        <Select label={t('الجهة المستلمة', 'Receiving organization')} value={toOrg} onChange={(e) => setToOrg(e.target.value)} error={err(!toOrg, t('اختر الجهة', 'Choose an organization'))}>
          <option value="">{t('اختر…', 'Choose…')}</option>{others.map((o) => <option key={o.id} value={o.id}>{l(o.name)}</option>)}
        </Select>
        <TextArea label={t('سبب النقل (إلزامي لتوثيق المسؤولية)', 'Reason (required to document responsibility)')} value={reason} onChange={(e) => setReason(e.target.value)} error={err(!reason.trim(), t('سبب النقل مطلوب', 'A reason is required'))} placeholder={t('مثال: الخدمة مسجلة لدى جهة أخرى', 'e.g. The service is registered with another organization')} />
      </Modal>

      <Modal open={modal === 'route'} onClose={close} title={t('مراجعة وتصحيح التوجيه الآلي', 'Review & correct automatic routing')}
        footer={footer(<Button onClick={() => { setTried(true); if (!reason.trim()) return; run(() => services.cases.correctRouting(c.id, actor!, toOrg || c.responsibleOrgId, dept || undefined, reason), t('تم تصحيح التوجيه', 'Routing corrected')); }}>{t('حفظ التصحيح', 'Save correction')}</Button>)}>
        {error && <Alert tone="critical">{error}</Alert>}
        <p className="text-sm text-ink-muted">{t('التوجيه الحالي محاكاة قائمة على قواعد. يمكن للموظف المخوّل تصحيحه مع توثيق السبب.', 'Current routing is a rule-based simulation. Authorized staff can correct it with a documented reason.')}</p>
        <ul className="list-disc ps-5 text-sm">{c.routing.rules.map((r, i) => <li key={i}>{l(r)}</li>)}</ul>
        <Select label={t('الجهة', 'Organization')} value={toOrg || c.responsibleOrgId} onChange={(e) => { setToOrg(e.target.value); setDept(''); }}>
          {s.orgs.filter((o) => o.type !== 'regulator').map((o) => <option key={o.id} value={o.id}>{l(o.name)}</option>)}
        </Select>
        <Select label={t('القسم', 'Department')} value={dept || (toOrg ? '' : c.departmentId ?? '')} onChange={(e) => setDept(e.target.value)}>
          <option value="">{t('تلقائي', 'Automatic')}</option>
          {s.orgs.find((o) => o.id === (toOrg || c.responsibleOrgId))?.departments.map((d) => <option key={d.id} value={d.id}>{l(d.name)}</option>)}
        </Select>
        <TextArea label={t('سبب التصحيح', 'Reason')} value={reason} onChange={(e) => setReason(e.target.value)} error={err(!reason.trim(), t('السبب مطلوب', 'Reason required'))} />
      </Modal>

      <Modal open={modal === 'task'} onClose={close} title={t('إسناد مهمة لقسم داخلي', 'Assign a task to a department')}
        footer={footer(<Button onClick={() => { setTried(true); if (!text.trim() || !dept) return; run(() => services.cases.createTask(c.id, actor!, { orgId: user!.orgId!, departmentId: dept, action: text, assignee: assignee || l(myOrg!.departments.find((d) => d.id === dept)!.name), deadlineHours: hours }), t('تم إسناد المهمة', 'Task assigned')); }}>{t('إسناد', 'Assign')}</Button>)}>
        {error && <Alert tone="critical">{error}</Alert>}
        <Select label={t('القسم', 'Department')} value={dept} onChange={(e) => setDept(e.target.value)} error={err(!dept, t('اختر القسم', 'Choose a department'))}>
          <option value="">{t('اختر…', 'Choose…')}</option>{myOrg?.departments.map((d) => <option key={d.id} value={d.id}>{l(d.name)}</option>)}
        </Select>
        <TextArea label={t('الإجراء المطلوب', 'Required action')} value={text} onChange={(e) => setText(e.target.value)} error={err(!text.trim(), t('حدّد الإجراء', 'Specify the action'))} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('المسؤول (اختياري)', 'Owner (optional)')} value={assignee} onChange={(e) => setAssignee(e.target.value)} />
          <Field label={t('المهلة بالساعات', 'Deadline (hours)')} type="number" min={1} max={240} value={hours} onChange={(e) => setHours(Math.max(1, Number(e.target.value) || 1))} />
        </div>
      </Modal>

      <Modal open={modal === 'coop'} onClose={close} title={t('طلب تعاون جهة أخرى', 'Request cooperation')}
        footer={footer(<Button onClick={() => { setTried(true); if (!toOrg || !text.trim() || !reason.trim()) return; run(() => services.cases.requestCooperation(c.id, actor!, { orgId: toOrg, action: text, deadlineHours: hours, reason }), t('أُرسل طلب التعاون', 'Cooperation requested')); }}>{t('إرسال الطلب', 'Send request')}</Button>)}>
        {error && <Alert tone="critical">{error}</Alert>}
        <Alert tone="info">{t('تُنشأ مهمة مستقلة تحت جواز الحالة نفسه. تبقى جهتكم مسؤولة عن الحالة حتى الإغلاق.', 'A separate task is created under the same passport. You remain responsible for the case until closure.')}</Alert>
        <Select label={t('الجهة المتعاونة', 'Cooperating organization')} value={toOrg} onChange={(e) => setToOrg(e.target.value)} error={err(!toOrg, t('اختر الجهة', 'Choose an organization'))}>
          <option value="">{t('اختر…', 'Choose…')}</option>{others.map((o) => <option key={o.id} value={o.id}>{l(o.name)}</option>)}
        </Select>
        <TextArea label={t('الإجراء المطلوب من الجهة', 'Action required from them')} value={text} onChange={(e) => setText(e.target.value)} error={err(!text.trim(), t('حدّد الإجراء', 'Specify the action'))} placeholder={t('مثال: فحص كابل الألياف المغذي للحي', 'e.g. Inspect the district feeder fiber')} />
        <TextArea label={t('سبب طلب التعاون', 'Reason')} value={reason} onChange={(e) => setReason(e.target.value)} error={err(!reason.trim(), t('السبب مطلوب', 'Reason required'))} />
        <Field label={t('المهلة بالساعات', 'Deadline (hours)')} type="number" min={1} max={240} value={hours} onChange={(e) => setHours(Math.max(1, Number(e.target.value) || 1))} />
      </Modal>

      <Modal open={modal === 'update'} onClose={close} title={t('إضافة تحديث على الحالة', 'Add a case update')}
        footer={footer(<Button onClick={() => { setTried(true); if (!text.trim()) return; run(() => services.cases.addUpdate(c.id, actor!, text, visible), t('أُضيف التحديث', 'Update added')); }}>{t('نشر التحديث', 'Post update')}</Button>)}>
        {error && <Alert tone="critical">{error}</Alert>}
        <TextArea label={t('نص التحديث', 'Update')} value={text} onChange={(e) => setText(e.target.value)} error={err(!text.trim(), t('اكتب التحديث', 'Write the update'))} />
        <label className="flex items-center gap-3"><input type="checkbox" className="size-5 accent-teal-600" checked={visible} onChange={(e) => setVisible(e.target.checked)} />{t('إظهار التحديث للعميل وإرسال إشعار له', 'Show to the customer and notify them')}</label>
      </Modal>

      <Modal open={modal === 'resolve'} onClose={close} title={t('حل الحالة وإغلاقها', 'Resolve and close the case')}
        footer={footer(<Button variant="secondary" disabled={openTasks.length > 0} onClick={() => { setTried(true); if (!text.trim()) return; run(() => services.cases.resolve(c.id, actor!, text), t('تم حل الحالة وإشعار العميل', 'Case resolved and customer notified')); }}>{t('تأكيد الحل', 'Confirm resolution')}</Button>)}>
        {error && <Alert tone="critical">{error}</Alert>}
        {openTasks.length > 0 && (
          <Alert tone="warning" title={t('لا يمكن الإغلاق بعد', 'Can’t close yet')}>
            {t('مهام غير مكتملة:', 'Open tasks:')}
            <ul className="mt-1 list-disc ps-5">{openTasks.map((x) => <li key={x.id}>{l(orgName(s, x.orgId))}: {x.action}</li>)}</ul>
          </Alert>
        )}
        <TextArea label={t('تفاصيل الحل (ستظهر للعميل)', 'Resolution details (shown to the customer)')} value={text} onChange={(e) => setText(e.target.value)} error={err(!text.trim(), t('اكتب تفاصيل الحل', 'Describe the resolution'))} />
        {c.escalated && <p className="flex items-center gap-1.5 text-sm text-ink-muted"><ShieldAlert className="size-4" aria-hidden />{t('ستُشعر الجهة المنظمة بإغلاق هذه الحالة المصعّدة.', 'The regulator will be notified that this escalated case was closed.')}</p>}
        <p className="flex items-center gap-1.5 text-sm text-ink-muted"><FileCheck2 className="size-4" aria-hidden />{t('يُحفظ الحل في جواز الحالة وسجل الأحداث.', 'The resolution is stored in the passport and event history.')}</p>
      </Modal>
    </>
  );
}
