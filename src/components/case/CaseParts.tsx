import type { ReactNode } from 'react';
import {
  ArrowLeftRight, BadgeCheck, Bell, Building2, CheckCircle2, ChevronDown, ClipboardList, FileCheck2, Flag, GitBranch, HelpCircle, Link2, Lock,
  MessageSquareText, Play, Scale, ShieldAlert, Sparkles, TimerOff, TriangleAlert, UserRound, Wrench,
} from 'lucide-react';
import type { AppState, CaseEvent, CaseRecord, EventType } from '../../types';
import { usePrefs } from '../../app/providers';
import { cn, fmtDateTime, fmtRemaining } from '../../lib/utils';
import { REGIONS, SERVICES, TASK_STATUSES } from '../../lib/labels';
import { Badge, DeadlineChip, KeyVal, PriorityBadge, StatusBadge } from '../ui';
import { Symbol } from '../brand/Logo';
import { HintTerm, HINTS } from '../a11y/Hint';
import { orgName, deptName } from '../../services/mock/caseOps';
import { pendingReview } from '../../lib/permissions';
import { ORGS } from '../../data/orgs';

const EV_ICON: Record<EventType, typeof Bell> = {
  summary_approved: FileCheck2, passport_created: BadgeCheck, routed: GitBranch, incident_linked: Link2, priority_set: Flag,
  received: Building2, accepted: Building2, jurisdiction_confirmed: CheckCircle2, processing_started: Play, progress_update: MessageSquareText,
  task_created: ClipboardList, task_updated: ClipboardList, task_completed: CheckCircle2, cooperation_requested: Link2,
  transferred: ArrowLeftRight, routing_corrected: Sparkles, deadline_warning: TriangleAlert, overdue: TimerOff,
  escalated: ShieldAlert, regulator_reviewed: ShieldAlert, resolved: CheckCircle2,
  rejected: ArrowLeftRight, scope_review_requested: Scale, routing_review_opened: Scale, routing_decision: Scale,
  reassignment_proposed: ArrowLeftRight, reassignment_declined: ArrowLeftRight, info_requested: HelpCircle, info_provided: MessageSquareText,
};
const EV_TONE: Partial<Record<EventType, string>> = {
  overdue: 'bg-critical text-white', escalated: 'bg-critical text-white', deadline_warning: 'bg-high text-white',
  resolved: 'bg-success text-white', task_completed: 'bg-success text-white', transferred: 'bg-teal-600 text-white',
  passport_created: 'bg-navy text-white', regulator_reviewed: 'bg-navy text-white',
  rejected: 'bg-high text-white', routing_decision: 'bg-navy text-white',
};

/** Append-only event history, rendered as an ordered list (screen-reader friendly). */
export function Timeline({ events, state, compact, newestFirst, limit }: { events: CaseEvent[]; state: AppState; compact?: boolean; newestFirst?: boolean; limit?: number }) {
  const { l, prefs, t } = usePrefs();
  const all = [...events].sort((a, b) => (newestFirst ? b.at.localeCompare(a.at) : a.at.localeCompare(b.at)));
  const sorted = limit ? all.slice(0, limit) : all;
  if (!sorted.length) return <p className="text-sm text-ink-muted">{t('لا توجد أحداث بعد.', 'No events yet.')}</p>;
  return (
    <ol className="relative space-y-0">
      {sorted.map((e, i) => {
        const Icon = EV_ICON[e.type] ?? Bell;
        const last = i === sorted.length - 1;
        const latest = newestFirst ? i === 0 : last;
        return (
          <li key={e.id} className="relative flex gap-3 pb-5 last:pb-0">
            {!last && <span aria-hidden className="absolute top-9 bottom-0 start-[17px] w-px bg-line" />}
            <span aria-hidden className={cn('relative z-10 grid size-9 shrink-0 place-items-center rounded-full border-2 border-surface', EV_TONE[e.type] ?? 'bg-sky-50 text-teal-600')}>
              <Icon className="size-4" />
            </span>
            <div className="min-w-0 pt-1">
              <p className={cn('text-[0.95rem] leading-snug', latest ? 'font-bold text-navy' : 'text-ink')}>{l(e.message)}</p>
              <p className="mt-0.5 text-xs text-ink-muted">
                <time dateTime={e.at}>{fmtDateTime(e.at, prefs.lang)}</time>
                {!compact && <> · {e.actorRole === 'system' ? t('وصل (آلي)', 'WASL (automatic)') : e.actorOrgId ? `${e.actorName} — ${l(orgName(state, e.actorOrgId))}` : e.actorName}</>}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Customer-facing 4-stage journey (presentation slide 10). */
export function Journey({ c }: { c: CaseRecord }) {
  const { t } = usePrefs();
  const steps = [
    { label: t('اعتماد الملخص', 'Summary approved'), done: true },
    { label: t('جواز الحالة', 'Case Passport'), done: true },
    { label: t('قيد المعالجة', 'In progress'), done: c.status === 'in_progress' || c.status === 'resolved', current: c.status !== 'resolved' },
    { label: t('تم الحل', 'Resolved'), done: c.status === 'resolved' },
  ];
  const currentIdx = c.status === 'resolved' ? 3 : c.status === 'in_progress' ? 2 : 1;
  return (
    <ol className="grid grid-cols-4 gap-1" aria-label={t('مراحل الرحلة', 'Journey stages')}>
      {steps.map((s, i) => (
        <li key={i} className="flex flex-col items-center gap-1.5 text-center" aria-current={i === currentIdx ? 'step' : undefined}>
          <div className="flex w-full items-center">
            <span className={cn('h-0.5 flex-1', i === 0 ? 'opacity-0' : s.done || i <= currentIdx ? 'bg-teal' : 'bg-line')} aria-hidden />
            <span aria-hidden className={cn('grid size-7 place-items-center rounded-full border-2',
              i < currentIdx || (i === currentIdx && c.status === 'resolved') ? 'border-teal bg-teal text-white' : i === currentIdx ? 'border-navy bg-navy text-white anim-pulse' : 'border-line bg-surface')}>
              {(i < currentIdx || c.status === 'resolved') ? <CheckCircle2 className="size-4" /> : <span className="size-2 rounded-full bg-current" />}
            </span>
            <span className={cn('h-0.5 flex-1', i === 3 ? 'opacity-0' : i < currentIdx ? 'bg-teal' : 'bg-line')} aria-hidden />
          </div>
          <span className={cn('text-xs sm:text-sm', i === currentIdx ? 'font-bold text-navy' : 'text-ink-muted')}>
            {s.label}<span className="sr-only">{i < currentIdx || c.status === 'resolved' ? t(' (مكتملة)', ' (done)') : i === currentIdx ? t(' (المرحلة الحالية)', ' (current)') : ''}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Status shown to staff: the case status, refined by any routing review in progress. */
export function CaseStatusBadge({ c, viewerOrgId }: { c: CaseRecord; viewerOrgId?: string }) {
  const { t } = usePrefs();
  if (c.status !== 'resolved' && c.pendingTransfer && viewerOrgId && c.pendingTransfer.toOrgId === viewerOrgId) return <Badge tone="info" icon={<ArrowLeftRight className="size-3.5" aria-hidden />}>{t('جديدة — بانتظار قبولكم', 'New — awaiting your acceptance')}</Badge>;
  if (c.status !== 'resolved' && c.pendingTransfer) return <Badge tone="info" icon={<ArrowLeftRight className="size-3.5" aria-hidden />}>{t('بانتظار قبول الجهة المقترحة', 'Awaiting proposed organization')}</Badge>;
  if (c.status !== 'resolved' && pendingReview(c)) return <Badge tone="high" icon={<Scale className="size-3.5" aria-hidden />}>{t('بانتظار مراجعة الاختصاص', 'Awaiting routing review')}</Badge>;
  return <StatusBadge status={c.status} />;
}

/** Compact Digital Case Passport (navy) — the single place for status, owner, deadline and required action. */
export function PassportCard({ c, state, children, viewerOrgId }: { c: CaseRecord; state: AppState; children?: ReactNode; viewerOrgId?: string }) {
  const { l, t, prefs } = usePrefs();
  const dept = deptName(state, c.responsibleOrgId, c.departmentId);
  const active = c.status !== 'resolved';
  return (
    <section aria-label={t('جواز الحالة', 'Case Passport')} className="relative overflow-hidden rounded-[1.25rem] bg-navy text-white">
      <div aria-hidden className="pointer-events-none absolute -end-12 -top-16 size-44 rounded-full border-[20px] border-white/5" />
      <div className="relative p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-sky"><HintTerm hint={HINTS.passport}>{t('جواز الحالة', 'Case Passport')}</HintTerm></p>
            <p className="ltr-text text-2xl font-bold tracking-wide num">{c.id}</p>
            <p className="mt-0.5 font-semibold leading-snug">{c.summary.title}</p>
          </div>
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white p-1.5"><Symbol className="h-full" /></span>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-white p-0.5"><CaseStatusBadge c={c} viewerOrgId={viewerOrgId} /></span>
          <PriorityBadge level={c.priority.level} />
          {c.overdue && active && <Badge tone="critical" icon={<TimerOff className="size-3.5" aria-hidden />}>{t('متجاوزة للمهلة', 'Overdue')}</Badge>}
          {c.escalated && <Badge tone="critical" icon={<ShieldAlert className="size-3.5" aria-hidden />}>{t('مُصعّدة', 'Escalated')}</Badge>}
          {c.incidentId && <Badge tone="high" icon={<Link2 className="size-3.5" aria-hidden />}>{t('عطل مشترك محتمل', 'Possible shared outage')}</Badge>}
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-white/15 pt-3 text-sm sm:grid-cols-4 [&_dt]:text-sky/80 [&_dd]:text-white">
          <KeyVal k={t('الجهة المسؤولة', 'Responsible')} v={<>{l(orgName(state, c.responsibleOrgId))}{c.responsibleOrgId === 'wasl-ops' && <span className="block text-xs text-sky">{t('مسؤولية مراجعة مؤقتة', 'Temporary review ownership')}</span>}</>} />
          <KeyVal k={t('القسم', 'Department')} v={dept ? l(dept) : '—'} />
          <KeyVal k={t('المهلة والوقت المتبقي', 'Deadline & time left')} v={active ? <span className="num">{fmtDateTime(c.deadline, prefs.lang)} · <b>{fmtRemaining(c.deadline, prefs.lang)}</b></span> : t('مغلقة', 'Closed')} />
          <KeyVal k={t('الإجراء المطلوب', 'Required action')} v={active ? l(c.requiredAction) : '—'} />
        </dl>
        {c.pendingTransfer && active && (
          <p className="mt-3 rounded-lg bg-white/10 px-3 py-2 text-sm">
            <ArrowLeftRight className="me-1 inline size-4" aria-hidden />
            {t(`مقترح إسنادها إلى ${l(orgName(state, c.pendingTransfer.toOrgId))} — تبقى ${l(orgName(state, c.responsibleOrgId))} مسؤولة حتى القبول`, `Proposed to ${l(orgName(state, c.pendingTransfer.toOrgId))} — ${l(orgName(state, c.responsibleOrgId))} stays accountable until acceptance`)}
          </p>
        )}
        {children}
      </div>
    </section>
  );
}

/** Compact contextual alert for a case linked to a detected shared incident (no other customers' data). */
export function IncidentAlert({ c, state, showCount = true }: { c: CaseRecord; state: AppState; showCount?: boolean }) {
  const { t, l } = usePrefs();
  const inc = state.incidents.find((i) => i.id === c.incidentId);
  if (!inc) return null;
  const regions = [...new Set([...state.signals.filter((x) => inc.signalIds.includes(x.id)).map((x) => x.region), ...(c.summary.region ? [c.summary.region] : [])])];
  return (
    <div role="note" className="flex gap-3 rounded-xl border border-high/40 bg-high-bg p-3 text-sm">
      <Link2 className="mt-0.5 size-5 shrink-0 text-high" aria-hidden />
      <div className="min-w-0">
        <p className="font-bold text-ink">{t('مرتبطة بعطل مشترك محتمل', 'Linked to a possible shared outage')} <span className="ltr-text num">{inc.id}</span></p>
        <p className="text-ink-muted">
          {t('رصدت قواعد وصل التجريبية بلاغات متشابهة لنفس الخدمة في عدة مناطق.', 'WASL’s prototype rules detected similar complaints for the same service in several regions.')}
          {' '}{l(SERVICES[inc.service])} · {regions.map((r) => l(REGIONS[r])).join('، ')}
          {showCount && <> · {t(`${inc.caseIds.length} حالات مرتبطة`, `${inc.caseIds.length} linked cases`)}</>}
        </p>
      </div>
    </div>
  );
}

/** Customer identity — masked, collapsed by default. */
export function CustomerInfo({ name, phone, region, approvedAt }: { name: string; phone: string; region?: string; approvedAt: string }) {
  const { t, prefs } = usePrefs();
  return (
    <details className="group rounded-xl border border-line">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 font-semibold text-navy [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2"><UserRound className="size-4 text-teal-600" aria-hidden />{t('بيانات العميل (مقنّعة)', 'Customer details (masked)')}</span>
        <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <dl className="grid grid-cols-2 gap-3 border-t border-line px-4 py-3 sm:grid-cols-4">
        <KeyVal k={t('الاسم', 'Name')} v={name} />
        <KeyVal k={t('الجوال', 'Mobile')} v={<span className="ltr-text num">{phone}</span>} />
        <KeyVal k={t('المنطقة', 'Region')} v={region ?? '—'} />
        <KeyVal k={t('اعتمد الملخص', 'Approved')} v={fmtDateTime(approvedAt, prefs.lang)} />
      </dl>
      <p className="flex items-start gap-2 border-t border-line px-4 py-2.5 text-xs text-ink-muted"><Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />{t('تُشارك بيانات الحالة فقط وفق الصلاحيات. لا وصول لقواعد بيانات الجهات الأخرى.', 'Only case data is shared, per permissions. No access to other organizations’ databases.')}</p>
    </details>
  );
}

/**
 * One chronological Case History: event log, routing decisions, responsibility & transfer history,
 * review records and previous interactions — every record with its timestamp and actor.
 */
export function CaseHistory({ c, state }: { c: CaseRecord; state: AppState }) {
  const { t, l, prefs } = usePrefs();
  const events = state.events.filter((e) => e.caseId === c.id).sort((a, b) => a.at.localeCompare(b.at));
  const transferFor = (e: CaseEvent) => e.type === 'transferred' ? c.transfers.find((x) => Math.abs(new Date(x.acceptedAt ?? x.at).getTime() - new Date(e.at).getTime()) < 1000 || x.at === e.at) : undefined;
  return (
    <div className="space-y-4">
      <p className="flex items-center gap-1.5 text-sm text-ink-muted"><Lock className="size-4" aria-hidden />{t('سجل إلحاقي: لا يمكن تعديل الأحداث أو حذفها.', 'Append-only: events cannot be edited or deleted.')}</p>
      {(c.summary.previousContact || c.summary.previousRef) && (
        <div className="rounded-xl bg-canvas p-3 text-sm">
          <p className="font-bold text-navy">{t('تفاعلات سابقة أبلغ عنها العميل', 'Previous interactions reported by the customer')}</p>
          <p>{c.summary.previousContact}{c.summary.previousRef && <> · {t('رقم البلاغ السابق', 'Previous reference')} <span className="ltr-text num">{c.summary.previousRef}</span></>}</p>
          <p className="text-xs text-ink-muted">{t(`عدد مرات شرح العميل للمشكلة: ${c.descriptions}`, `Times the customer explained: ${c.descriptions}`)} · {c.channel === 'voice' ? t('محادثة صوتية', 'Voice') : c.channel === 'text' ? t('محادثة نصية', 'Text chat') : t('بيانات العرض', 'Seed data')}</p>
        </div>
      )}
      <ol className="relative">
        {events.map((e, i) => {
          const Icon = EV_ICON[e.type] ?? Bell;
          const tr = transferFor(e);
          const last = i === events.length - 1;
          return (
            <li key={e.id} className="relative flex gap-3 pb-5 last:pb-0">
              {!last && <span aria-hidden className="absolute top-9 bottom-0 start-[17px] w-px bg-line" />}
              <span aria-hidden className={cn('relative z-10 grid size-9 shrink-0 place-items-center rounded-full border-2 border-surface', EV_TONE[e.type] ?? 'bg-sky-50 text-teal-600')}><Icon className="size-4" /></span>
              <div className="min-w-0 pt-1">
                <p className="text-[0.95rem] leading-snug text-ink">{l(e.message)}</p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  <time dateTime={e.at}>{fmtDateTime(e.at, prefs.lang)}</time> · {e.actorRole === 'system' ? t('وصل (آلي)', 'WASL (automatic)') : e.actorOrgId ? `${e.actorName} — ${l(orgName(state, e.actorOrgId))}` : e.actorName}
                  {!e.customerVisible && <> · {t('داخلي', 'internal')}</>}
                </p>
                {e.type === 'routed' && (
                  <details className="mt-1 text-sm"><summary className="cursor-pointer font-semibold text-teal-600">{t('قواعد التوجيه (محاكاة)', 'Routing rules (simulation)')}</summary>
                    <ul className="mt-1 list-disc ps-5">{c.routing.rules.map((r, k) => <li key={k}>{l(r)}</li>)}</ul>
                    {c.routing.corrected && <p className="mt-1 text-ink-muted">{t('تصحيح سابق: ', 'Earlier correction: ')}{c.routing.corrected.by} — {c.routing.corrected.reason}</p>}
                  </details>
                )}
                {e.type === 'priority_set' && (
                  <details className="mt-1 text-sm"><summary className="cursor-pointer font-semibold text-teal-600">{t('أسباب الأولوية', 'Priority reasons')}</summary>
                    <ul className="mt-1 list-disc ps-5">{c.priority.reasons.map((r, k) => <li key={k}>{l(r)}</li>)}</ul>
                  </details>
                )}
                {e.type === 'summary_approved' && c.conversation.length > 0 && (
                  <details className="mt-1 text-sm"><summary className="cursor-pointer font-semibold text-teal-600">{t('المحادثة الأصلية', 'Original conversation')}</summary>
                    <ol className="mt-1 space-y-1 rounded-lg bg-canvas p-2">{c.conversation.map((m) => <li key={m.id}><b className={m.from === 'customer' ? 'text-navy' : 'text-teal-600'}>{m.from === 'customer' ? t('العميل', 'Customer') : t('مساعد وصل', 'WASL')}:</b> {m.text}</li>)}</ol>
                  </details>
                )}
                {tr && <p className="mt-1 text-xs text-ink-muted">{t('اقتُرح ', 'Proposed ')}{fmtDateTime(tr.at, prefs.lang)} · {tr.by}{tr.acceptedAt && <> · {t('قُبل ', 'accepted ')}{fmtDateTime(tr.acceptedAt, prefs.lang)}</>}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Customer-approved summary block. */
export function SummaryBlock({ c }: { c: CaseRecord }) {
  const { l, t, prefs } = usePrefs();
  const s = c.summary;
  return (
    <div>
      <p className="text-lg font-bold text-navy">{s.title}</p>
      <blockquote className="mt-2 border-s-4 border-sky ps-3 text-ink-muted">“{s.description}”</blockquote>
      <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
        <KeyVal k={t('الخدمة المتأثرة', 'Affected service')} v={l(SERVICES[s.service])} />
        <KeyVal k={t('مقدم الخدمة', 'Service provider')} v={s.providerId ? orgNameSafe(s.providerId, l) : t('لم يُحدَّد', 'Not identified')} />
        <KeyVal k={t('بداية المشكلة', 'Started')} v={s.startTime} />
        <KeyVal k={t('التكرار', 'Frequency')} v={s.frequency} />
        <KeyVal k={t('الأثر', 'Impact')} v={s.impact} />
        <KeyVal k={t('المنطقة', 'Region')} v={s.region ? l(REGIONS[s.region]) : t('لم تُحدَّد', 'Not specified')} />
        <KeyVal k={t('التواصل السابق', 'Previous contact')} v={s.previousContact} />
        <KeyVal k={t('رقم البلاغ السابق', 'Previous reference')} v={s.previousRef ? <span className="ltr-text num">{s.previousRef}</span> : t('غير متوفر', 'Not provided')} />
        <KeyVal className="sm:col-span-2" k={t('تفاصيل إضافية', 'Additional details')} v={s.additional} />
      </dl>
      <p className="mt-4 flex items-center gap-1.5 text-xs text-ink-muted">
        <FileCheck2 className="size-4 text-teal-600" aria-hidden />
        {t('اعتمده العميل في', 'Approved by the customer on')} <time dateTime={c.approvedAt}>{fmtDateTime(c.approvedAt, prefs.lang)}</time>
        · {c.channel === 'voice' ? t('عبر المساعد الصوتي', 'via voice assistant') : c.channel === 'text' ? t('عبر المحادثة النصية', 'via text chat') : t('بيانات العرض', 'seed data')}
      </p>
    </div>
  );
}
function orgNameSafe(id: string, l: (x: { ar: string; en: string }) => string) { const o = ORGS.find((x) => x.id === id); return o ? l(o.name) : id; }

/** Visual coordination view: several organizations connected to one passport (slide 12). */
export function CoordinationMap({ c, state }: { c: CaseRecord; state: AppState }) {
  const { l, t } = usePrefs();
  const orgIds = [...new Set([c.responsibleOrgId, ...c.tasks.map((x) => x.orgId)])];
  const nodes = orgIds.map((id) => {
    const tasks = c.tasks.filter((x) => x.orgId === id);
    const done = tasks.filter((x) => x.status === 'done').length;
    return { id, name: orgName(state, id), tasks, done, responsible: id === c.responsibleOrgId };
  });
  return (
    <div>
      <div className="grid items-center gap-4 md:grid-cols-[1fr_auto_1fr]">
        <ul className="space-y-3 md:order-1">
          {nodes.filter((_, i) => i % 2 === 0).map((n) => <OrgNode key={n.id} n={n} l={l} t={t} />)}
        </ul>
        <div className="relative mx-auto grid size-36 place-items-center rounded-full border border-line bg-surface shadow-[var(--shadow-raised)] md:order-2">
          <div className="text-center">
            <Symbol className="mx-auto h-10" />
            <p className="mt-1 text-sm font-bold text-navy">{t('جواز الحالة', 'Case Passport')}</p>
            <p className="ltr-text text-xs text-ink-muted num">{c.id}</p>
          </div>
        </div>
        <ul className="space-y-3 md:order-3">
          {nodes.filter((_, i) => i % 2 === 1).map((n) => <OrgNode key={n.id} n={n} l={l} t={t} />)}
          {nodes.length === 1 && (
            <li className="rounded-xl border border-dashed border-line-strong p-3 text-sm text-ink-muted">
              {t('يمكن إشراك جهة أخرى بمهمة مستقلة تحت الجواز نفسه.', 'Another organization can be involved with its own task under this passport.')}
            </li>
          )}
        </ul>
      </div>
      <p className="mt-4 text-center text-sm font-semibold text-teal-600">{t('مسؤوليات مرئية، وحالة تتقدم بدلًا من أن تعلق بين الجهات.', 'Visible responsibilities — the case moves forward instead of getting stuck.')}</p>
    </div>
  );
}
function OrgNode({ n, l, t }: { n: { id: string; name: { ar: string; en: string }; tasks: CaseRecord['tasks']; done: number; responsible: boolean }; l: (x: { ar: string; en: string }) => string; t: (a: string, b: string) => string }) {
  const allDone = n.tasks.length > 0 && n.done === n.tasks.length;
  return (
    <li className={cn('rounded-xl border bg-surface p-3.5', n.responsible ? 'border-navy' : 'border-line')}>
      <div className="flex items-center justify-between gap-2">
        <p className="font-bold text-navy">{l(n.name)}</p>
        {n.responsible ? <Badge tone="navy">{t('مسؤولة', 'Responsible')}</Badge> : <Badge tone={allDone ? 'success' : 'info'}>{t('جهة متعاونة', 'Cooperating')}</Badge>}
      </div>
      <p className="mt-1 text-sm text-ink-muted">
        {n.tasks.length ? t(`${n.done} من ${n.tasks.length} مهام مكتملة`, `${n.done} of ${n.tasks.length} tasks done`) : t('متابعة الحالة وإغلاقها', 'Owns the case through closure')}
      </p>
      {n.tasks.length > 0 && (
        <ul className="mt-2 space-y-1">
          {n.tasks.map((tk) => (
            <li key={tk.id} className="flex items-start gap-1.5 text-sm">
              {tk.status === 'done' ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden /> : <Wrench className="mt-0.5 size-4 shrink-0 text-high" aria-hidden />}
              <span>{tk.action} <span className="text-ink-muted">({l(TASK_STATUSES[tk.status])})</span></span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** Deadline progress meter (slide 11). */
export function DeadlineMeter({ c }: { c: CaseRecord }) {
  const { t, prefs } = usePrefs();
  if (c.status === 'resolved') return null;
  const start = new Date(c.createdAt).getTime(); // the overall deadline never resets on reassignment
  const end = new Date(c.deadline).getTime();
  const now = Date.now();
  const pct = Math.min(100, Math.max(0, ((now - start) / Math.max(1, end - start)) * 100));
  const over = now > end || c.overdue;
  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold text-ink">{t('المهلة المخصصة للإجراء', 'Time allowed for action')}</span>
        <DeadlineChip c={c} />
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-sky-50" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}
        aria-label={t('نسبة المهلة المستهلكة', 'Share of deadline used')}>
        <div className={cn('h-full rounded-full transition-[width]', over ? 'bg-critical' : pct > 75 ? 'bg-high' : 'bg-teal')} style={{ width: `${over ? 100 : pct}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-ink-muted">
        {t('تنتهي', 'Due')} <time className="num" dateTime={c.deadline}>{fmtDateTime(c.deadline, prefs.lang)}</time> · {t('مهل تجريبية قابلة للضبط — ليست مهلًا تنظيمية رسمية', 'Configurable demo deadlines — not official regulatory SLAs')}
      </p>
    </div>
  );
}

export function TransferHistory({ c, state }: { c: CaseRecord; state: AppState }) {
  const { l, t, prefs } = usePrefs();
  if (!c.transfers.length) return <p className="text-sm text-ink-muted">{t('لم تُنقل الحالة بين الجهات حتى الآن.', 'The case has not been transferred.')}</p>;
  return (
    <ol className="space-y-3">
      {c.transfers.map((tr, i) => (
        <li key={i} className="rounded-xl border border-line p-3">
          <p className="flex flex-wrap items-center gap-2 font-semibold text-navy">
            {l(orgName(state, tr.fromOrgId))} <ArrowLeftRight className="size-4 text-teal-600" aria-label={t('إلى', 'to')} /> {l(orgName(state, tr.toOrgId))}
          </p>
          <p className="mt-1 text-sm text-ink">{t('السبب: ', 'Reason: ')}{tr.reason}</p>
          <p className="mt-1 text-xs text-ink-muted">
            {fmtDateTime(tr.at, prefs.lang)} · {tr.by} · {tr.acceptedAt ? t(`استُلمت بعد ${Math.max(1, Math.round((new Date(tr.acceptedAt).getTime() - new Date(tr.at).getTime()) / 60000))} دقيقة`, `accepted after ${Math.max(1, Math.round((new Date(tr.acceptedAt).getTime() - new Date(tr.at).getTime()) / 60000))} min`) : t('بانتظار الاستلام', 'awaiting acceptance')}
          </p>
        </li>
      ))}
    </ol>
  );
}
