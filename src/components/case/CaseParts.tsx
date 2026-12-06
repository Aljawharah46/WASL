import type { ReactNode } from 'react';
import {
  ArrowLeftRight, BadgeCheck, Bell, Building2, CheckCircle2, ClipboardList, FileCheck2, Flag, GitBranch, Link2,
  MessageSquareText, Play, ShieldAlert, Sparkles, TimerOff, TriangleAlert, Wrench,
} from 'lucide-react';
import type { AppState, CaseEvent, CaseRecord, EventType } from '../../types';
import { usePrefs } from '../../app/providers';
import { cn, fmtDateTime, fmtRemaining } from '../../lib/utils';
import { REGIONS, SERVICES, TASK_STATUSES } from '../../lib/labels';
import { Badge, DeadlineChip, KeyVal, PriorityBadge, StatusBadge } from '../ui';
import { Symbol } from '../brand/Logo';
import { orgName, deptName } from '../../services/mock/caseOps';
import { ORGS } from '../../data/orgs';

const EV_ICON: Record<EventType, typeof Bell> = {
  summary_approved: FileCheck2, passport_created: BadgeCheck, routed: GitBranch, incident_linked: Link2, priority_set: Flag,
  received: Building2, accepted: Building2, jurisdiction_confirmed: CheckCircle2, processing_started: Play, progress_update: MessageSquareText,
  task_created: ClipboardList, task_updated: ClipboardList, task_completed: CheckCircle2, cooperation_requested: Link2,
  transferred: ArrowLeftRight, routing_corrected: Sparkles, deadline_warning: TriangleAlert, overdue: TimerOff,
  escalated: ShieldAlert, regulator_reviewed: ShieldAlert, resolved: CheckCircle2,
};
const EV_TONE: Partial<Record<EventType, string>> = {
  overdue: 'bg-critical text-white', escalated: 'bg-critical text-white', deadline_warning: 'bg-high text-white',
  resolved: 'bg-success text-white', task_completed: 'bg-success text-white', transferred: 'bg-teal-600 text-white',
  passport_created: 'bg-navy text-white', regulator_reviewed: 'bg-navy text-white',
};

/** Append-only event history, rendered as an ordered list (screen-reader friendly). */
export function Timeline({ events, state, compact }: { events: CaseEvent[]; state: AppState; compact?: boolean }) {
  const { l, prefs, t } = usePrefs();
  const sorted = [...events].sort((a, b) => a.at.localeCompare(b.at));
  if (!sorted.length) return <p className="text-sm text-ink-muted">{t('لا توجد أحداث بعد.', 'No events yet.')}</p>;
  return (
    <ol className="relative space-y-0">
      {sorted.map((e, i) => {
        const Icon = EV_ICON[e.type] ?? Bell;
        const last = i === sorted.length - 1;
        return (
          <li key={e.id} className="relative flex gap-3 pb-5 last:pb-0">
            {!last && <span aria-hidden className="absolute top-9 bottom-0 start-[17px] w-px bg-line" />}
            <span aria-hidden className={cn('relative z-10 grid size-9 shrink-0 place-items-center rounded-full border-2 border-surface', EV_TONE[e.type] ?? 'bg-sky-50 text-teal-600')}>
              <Icon className="size-4" />
            </span>
            <div className="min-w-0 pt-1">
              <p className={cn('text-[0.95rem] leading-snug', last ? 'font-bold text-navy' : 'text-ink')}>{l(e.message)}</p>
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

/** Digital Case Passport header card (presentation slide 9). */
export function PassportCard({ c, state, children }: { c: CaseRecord; state: AppState; children?: ReactNode }) {
  const { l, t, prefs } = usePrefs();
  const dept = deptName(state, c.responsibleOrgId, c.departmentId);
  return (
    <section aria-label={t('جواز الحالة', 'Case Passport')} className="relative overflow-hidden rounded-[1.25rem] bg-navy text-white">
      <div aria-hidden className="pointer-events-none absolute -end-16 -top-20 size-64 rounded-full border-[28px] border-white/5" />
      <div className="relative p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-sky">{t('جواز الحالة · Case Passport', 'Case Passport')}</p>
            <p className="ltr-text mt-1 text-3xl sm:text-4xl font-bold tracking-wide num">{c.id}</p>
            <p className="mt-1 text-sm text-sky/90">{t('معرّف موحّد يرافق الحالة بين الجهات والقنوات', 'One identifier that travels with the case across organizations')}</p>
          </div>
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white p-2"><Symbol className="h-full" /></span>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <StatusOnDark c={c} />
          <PriorityBadge level={c.priority.level} />
          {c.overdue && <Badge tone="critical" icon={<TimerOff className="size-3.5" aria-hidden />}>{t('متجاوزة للمهلة', 'Overdue')}</Badge>}
          {c.escalated && <Badge tone="critical" icon={<ShieldAlert className="size-3.5" aria-hidden />}>{t('مُصعّدة للجهة المنظمة', 'Escalated to regulator')}</Badge>}
          {c.incidentId && <Badge tone="high" icon={<Link2 className="size-3.5" aria-hidden />}>{t('عطل مشترك محتمل', 'Possible shared outage')} · {c.incidentId}</Badge>}
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-white/15 pt-4 sm:grid-cols-4 [&_dt]:text-sky/80 [&_dd]:text-white">
          <KeyVal k={t('الجهة المسؤولة', 'Responsible')} v={l(orgName(state, c.responsibleOrgId))} />
          <KeyVal k={t('القسم', 'Department')} v={dept ? l(dept) : '—'} />
          <KeyVal k={t('مهلة الاستجابة', 'Response deadline')} v={c.status === 'resolved' ? t('مغلقة', 'Closed') : <span className="num">{fmtDateTime(c.deadline, prefs.lang)} · {fmtRemaining(c.deadline, prefs.lang)}</span>} />
          <KeyVal k={t('الإجراء المطلوب', 'Required action')} v={c.status === 'resolved' ? '—' : l(c.requiredAction)} />
        </dl>
        {children}
      </div>
    </section>
  );
}
function StatusOnDark({ c }: { c: CaseRecord }) {
  return <span className="rounded-full bg-white p-0.5"><StatusBadge status={c.status} /></span>;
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
  const start = new Date(c.transfers.at(-1)?.at ?? c.createdAt).getTime();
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
