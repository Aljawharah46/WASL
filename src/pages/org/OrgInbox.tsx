import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, ChevronDown, Inbox, Link2, ListChecks, Loader, Scale, Search, ShieldAlert, SlidersHorizontal, TimerOff, Building2, AlarmClock } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { Badge, Card, DeadlineChip, EmptyState, PageHeader, PriorityBadge, Select, Tabs } from '../../components/ui';
import { CaseStatusBadge } from '../../components/case/CaseParts';
import { pendingReview, visibleCasesForOrg } from '../../lib/permissions';
import { PRIORITIES, REGIONS, SERVICES, arHours } from '../../lib/labels';
import { useNow } from '../../hooks/useNow';
import { cn } from '../../lib/utils';
import { orgName } from '../../services/mock/caseOps';
import type { CaseRecord, Priority, Region, ServiceType } from '../../types';
import { useUrlFlag, useUrlParam } from '../../demo/useUrlParam';

const TAB_IDS = ['all', 'new', 'progress', 'overdue', 'closed'] as const;
type TabId = (typeof TAB_IDS)[number];
const PRANK: Record<Priority, number> = { critical: 0, high: 1, normal: 2 };

/** Case groups for one organization. Overdue overlaps other active groups; routing-review cases stay in “All” and “In progress”. */
export function orgGroups(all: CaseRecord[], orgId: string | undefined, now: number) {
  const mine = (c: CaseRecord) => c.responsibleOrgId === orgId;
  const active = (c: CaseRecord) => c.status !== 'resolved';
  const isNew = (c: CaseRecord) => active(c) && (c.pendingTransfer?.toOrgId === orgId || (mine(c) && c.status === 'submitted' && !pendingReview(c) && !c.pendingTransfer));
  const inProgress = (c: CaseRecord) => active(c) && mine(c) && !isNew(c);
  const overdue = (c: CaseRecord) => active(c) && mine(c) && (c.overdue || new Date(c.deadline).getTime() < now);
  const closed = (c: CaseRecord) => !active(c) && mine(c);
  const inbox = all.filter((c) => isNew(c) || inProgress(c) || closed(c));
  return {
    all: inbox, new: inbox.filter(isNew), progress: inbox.filter(inProgress), overdue: inbox.filter(overdue), closed: inbox.filter(closed),
    review: inbox.filter((c) => active(c) && mine(c) && (!!pendingReview(c) || !!c.pendingTransfer)),
  };
}

export function OrgInbox() {
  const { t, l } = usePrefs();
  const { user } = useAuth();
  const s = useAppState();
  const now = useNow(30_000);
  const nav = useNavigate();
  const orgId = user?.orgId;
  const [tab, setTab] = useUrlParam<TabId>('tab', TAB_IDS, 'all'); // deep-linkable: ?tab=new
  const [q, setQ] = useState('');
  const [fp, setFp] = useState<'' | Priority>('');
  const [fsv, setFsv] = useState<'' | ServiceType>('');
  const [fr, setFr] = useState<'' | Region>('');
  const [onlyReview, setOnlyReview] = useUrlFlag('review'); // deep-linkable: ?review=1
  const [adv, setAdv] = useState(false);

  const visible = useMemo(() => visibleCasesForOrg(s, orgId), [s, orgId]);
  const g = orgGroups(visible, orgId, now);
  const reviewIds = new Set(g.review.map((c) => c.id));
  const list = g[tab]
    .filter((c) => !onlyReview || reviewIds.has(c.id))
    .filter((c) => !fp || c.priority.level === fp)
    .filter((c) => !fsv || c.summary.service === fsv)
    .filter((c) => !fr || c.summary.region === fr)
    .filter((c) => { const k = q.trim().toLowerCase(); return !k || c.id.toLowerCase().includes(k) || c.summary.title.toLowerCase().includes(k); })
    .sort((a, b) => Number(a.status === 'resolved') - Number(b.status === 'resolved') || Number(b.overdue) - Number(a.overdue) || PRANK[a.priority.level] - PRANK[b.priority.level] || a.deadline.localeCompare(b.deadline));
  const advCount = Number(!!fsv) + Number(!!fr);

  const cards: { id: TabId; label: string; n: number; icon: ReactNode; tone?: 'critical' }[] = [
    { id: 'new', label: t('حالات جديدة', 'New cases'), n: g.new.length, icon: <Inbox className="size-5" /> },
    { id: 'progress', label: t('قيد المعالجة', 'In progress'), n: g.progress.length, icon: <Loader className="size-5" /> },
    { id: 'overdue', label: t('متجاوزة للمهلة', 'Overdue'), n: g.overdue.length, icon: <TimerOff className="size-5" />, tone: g.overdue.length ? 'critical' : undefined },
    { id: 'closed', label: t('حالات مغلقة', 'Closed cases'), n: g.closed.length, icon: <CheckCircle2 className="size-5" /> },
  ];

  return (
    <div>
      <PageHeader eyebrow={l(orgName(s, orgId))} title={t('الحالات', 'Cases')}
        sub={t('كل حالة تصل بملخص معتمد من العميل وسجل كامل — دون إعادة جمع المعلومات.', 'Every case arrives with a customer-approved summary and full history — no need to re-collect information.')} />

      <ul className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((k) => (
          <li key={k.id}>
            <button type="button" aria-pressed={tab === k.id} onClick={() => setTab(tab === k.id ? 'all' : k.id)}
              className={cn('flex w-full items-center gap-3 rounded-xl border bg-surface p-3.5 text-start transition-colors hover:border-teal',
                tab === k.id ? 'border-teal ring-2 ring-teal/30' : 'border-line')}>
              <span aria-hidden className={cn('grid size-10 shrink-0 place-items-center rounded-lg', k.tone ? 'bg-critical-bg text-critical' : 'bg-sky-50 text-teal-600')}>{k.icon}</span>
              <span className="min-w-0">
                <span className={cn('num block text-2xl font-bold leading-none', k.tone ? 'text-critical' : 'text-navy')}>{k.n}</span>
                <span className="mt-1 block text-sm text-ink-muted">{k.label}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-[2_1_16rem] space-y-1.5">
            <label htmlFor="q" className="block text-sm font-semibold">{t('بحث', 'Search')}</label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 start-3 size-5 -translate-y-1/2 text-ink-muted" aria-hidden />
              <input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} className="field-input ps-10" placeholder={t('رقم جواز الحالة أو عنوانها', 'Case passport ID or title')} />
            </div>
          </div>
          <Select className="min-w-0 flex-[1_1_9rem]" label={t('الأولوية', 'Priority')} value={fp} onChange={(e) => setFp(e.target.value as Priority | '')}>
            <option value="">{t('الكل', 'All')}</option>{(['critical', 'high', 'normal'] as Priority[]).map((p) => <option key={p} value={p}>{l(PRIORITIES[p])}</option>)}
          </Select>
          <button type="button" aria-expanded={adv} aria-controls="adv-filters" onClick={() => setAdv((v) => !v)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm font-semibold text-navy hover:bg-sky-50">
            <SlidersHorizontal className="size-4" aria-hidden />{t('تصفية متقدمة', 'Advanced filters')}
            {advCount > 0 && <span className="num rounded-full bg-teal-600 px-1.5 text-xs text-white">{advCount}</span>}
            <ChevronDown className={cn('size-4 transition-transform', adv && 'rotate-180')} aria-hidden />
          </button>
        </div>
        {adv && (
          <div id="adv-filters" className="mt-3 grid gap-3 rounded-xl bg-canvas p-3 sm:grid-cols-2">
            <Select label={t('الخدمة', 'Service')} value={fsv} onChange={(e) => setFsv(e.target.value as ServiceType | '')}>
              <option value="">{t('الكل', 'All')}</option>{(Object.keys(SERVICES) as ServiceType[]).map((p) => <option key={p} value={p}>{l(SERVICES[p])}</option>)}
            </Select>
            <Select label={t('المنطقة', 'Region')} value={fr} onChange={(e) => setFr(e.target.value as Region | '')}>
              <option value="">{t('الكل', 'All')}</option>{(Object.keys(REGIONS) as Region[]).map((p) => <option key={p} value={p}>{l(REGIONS[p])}</option>)}
            </Select>
          </div>
        )}

        <div className="mt-4">
          <Tabs label={t('فئات الحالات', 'Case groups')} value={tab} onChange={setTab} items={[
            { id: 'all', label: t('الكل', 'All'), count: g.all.length },
            { id: 'new', label: t('جديدة', 'New'), count: g.new.length },
            { id: 'progress', label: t('قيد المعالجة', 'In progress'), count: g.progress.length },
            { id: 'overdue', label: t('متجاوزة للمهلة', 'Overdue'), count: g.overdue.length },
            { id: 'closed', label: t('مغلقة', 'Closed'), count: g.closed.length },
          ]} />
        </div>
        {g.review.length > 0 && (
          <label className="mt-3 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-high/40 bg-high-bg px-3 text-sm font-semibold text-ink">
            <input type="checkbox" className="size-4 accent-teal-600" checked={onlyReview} onChange={(e) => setOnlyReview(e.target.checked)} />
            <Scale className="size-4 text-high" aria-hidden />{t(`بانتظار مراجعة الاختصاص فقط (${g.review.length})`, `Awaiting routing review only (${g.review.length})`)}
          </label>
        )}

        <div role="tabpanel" className="mt-4">
          {!list.length ? <EmptyState icon={<ListChecks className="size-6" />} title={t('لا توجد حالات مطابقة', 'No matching cases')} /> : (
            <>
              <div className="hidden md:block">
                <table className="w-full text-start text-sm">
                  <caption className="sr-only">{t('قائمة الحالات', 'Case list')}</caption>
                  <thead className="text-ink-muted">
                    <tr className="border-b border-line">
                      {[t('جواز الحالة', 'Case passport'), t('الأولوية', 'Priority'), t('الحالة الحالية', 'Current status'), t('المهلة المتبقية', 'Time left')].map((h) => <th key={h} scope="col" className="px-3 py-2.5 text-start font-semibold">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((c) => (
                      <tr key={c.id} className="cursor-pointer border-b border-line last:border-0 hover:bg-sky-50" onClick={() => nav(`/org/cases/${c.id}`)}>
                        <td className="px-3 py-3">
                          <Link to={`/org/cases/${c.id}`} className="font-bold text-navy hover:underline" onClick={(e) => e.stopPropagation()}>
                            <span className="ltr-text num text-teal-600">{c.id}</span> — {c.summary.title}
                          </Link>
                          <Indicators c={c} />
                        </td>
                        <td className="px-3 py-3"><PriorityBadge level={c.priority.level} /></td>
                        <td className="px-3 py-3"><CaseStatusBadge c={c} viewerOrgId={orgId} /></td>
                        <td className="px-3 py-3"><DeadlineChip c={c} now={now} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="space-y-3 md:hidden">
                {list.map((c) => (
                  <li key={c.id}>
                    <Link to={`/org/cases/${c.id}`} className="block rounded-xl border border-line p-3.5 hover:border-teal">
                      <p className="ltr-text text-sm font-bold text-teal-600 num">{c.id}</p>
                      <p className="font-bold text-navy">{c.summary.title}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5"><PriorityBadge level={c.priority.level} /><CaseStatusBadge c={c} viewerOrgId={orgId} /><DeadlineChip c={c} now={now} /></div>
                      <Indicators c={c} />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}

/** Compact, conditional indicators (shown only when they apply). */
function Indicators({ c }: { c: CaseRecord }) {
  const { t } = usePrefs();
  if (!c.incidentId && !c.escalated && !c.gov) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
      {c.gov?.critical && <Badge tone="critical" icon={<Building2 className="size-3" aria-hidden />}>{t('خدمة حرجة', 'Critical service')}</Badge>}
      {c.gov && <Badge tone="navy" icon={<AlarmClock className="size-3" aria-hidden />}>{t(`مهلة العقد ${arHours(c.gov.slaHours)} · ${c.gov.contractId}`, `Contract SLA ${c.gov.slaHours} h · ${c.gov.contractId}`)}</Badge>}
      {c.incidentId && <Badge tone="high" icon={<Link2 className="size-3" aria-hidden />}>{t('عطل مشترك', 'Shared outage')}</Badge>}
      {c.escalated && <Badge tone="critical" icon={<ShieldAlert className="size-3" aria-hidden />}>{t('مُصعّدة', 'Escalated')}</Badge>}
    </div>
  );
}
