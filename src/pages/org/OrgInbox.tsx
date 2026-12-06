import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Inbox, Link2, ListChecks, Search, ShieldAlert, TimerOff } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { Card, DeadlineChip, EmptyState, PageHeader, PriorityBadge, Select, Stat, StatusBadge, Tabs, Badge } from '../../components/ui';
import { visibleCasesForOrg, maskedCustomer } from '../../lib/permissions';
import { PRIORITIES, REGIONS, SERVICES, STATUSES } from '../../lib/labels';
import { useNow } from '../../hooks/useNow';
import { fmtRelative } from '../../lib/utils';
import { orgName } from '../../services/mock/caseOps';
import type { CaseRecord, Priority, Region, ServiceType, CaseStatus } from '../../types';

type TabId = 'action' | 'incoming' | 'assigned' | 'coop' | 'closed' | 'all';
const PRANK: Record<Priority, number> = { critical: 0, high: 1, normal: 2 };

export function OrgInbox() {
  const { t, l, prefs } = usePrefs();
  const { user } = useAuth();
  const s = useAppState();
  const now = useNow(30_000);
  const nav = useNavigate();
  const orgId = user?.orgId;
  const [tab, setTab] = useState<TabId>('action');
  const [q, setQ] = useState('');
  const [fp, setFp] = useState<'' | Priority>('');
  const [fs, setFs] = useState<'' | CaseStatus>('');
  const [fsv, setFsv] = useState<'' | ServiceType>('');
  const [fr, setFr] = useState<'' | Region>('');

  const all = useMemo(() => visibleCasesForOrg(s, orgId), [s, orgId]);
  const mine = (c: CaseRecord) => c.responsibleOrgId === orgId;
  const coopOpen = (c: CaseRecord) => c.tasks.some((x) => x.orgId === orgId && x.status !== 'done' && x.kind === 'cooperation');
  const needsAction = (c: CaseRecord) => c.status !== 'resolved' && ((mine(c) && (c.status === 'submitted' || c.overdue || new Date(c.deadline).getTime() - now < 2 * 3600_000)) || coopOpen(c));
  const groups: Record<TabId, CaseRecord[]> = {
    action: all.filter(needsAction),
    incoming: all.filter((c) => mine(c) && c.status === 'submitted'),
    assigned: all.filter((c) => mine(c) && (c.status === 'accepted' || c.status === 'in_progress')),
    coop: all.filter(coopOpen),
    closed: all.filter((c) => c.status === 'resolved'),
    all,
  };
  const list = groups[tab]
    .filter((c) => !fp || c.priority.level === fp)
    .filter((c) => !fs || c.status === fs)
    .filter((c) => !fsv || c.summary.service === fsv)
    .filter((c) => !fr || c.summary.region === fr)
    .filter((c) => { const k = q.trim().toLowerCase(); return !k || c.id.toLowerCase().includes(k) || c.summary.title.includes(k) || c.summary.description.includes(k); })
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || PRANK[a.priority.level] - PRANK[b.priority.level] || a.deadline.localeCompare(b.deadline));

  const overdue = all.filter((c) => mine(c) && c.overdue && c.status !== 'resolved').length;
  const isIntermediary = user?.role === 'intermediary';

  return (
    <div>
      <PageHeader eyebrow={l(orgName(s, orgId))} title={t('صندوق الحالات', 'Case inbox')}
        sub={isIntermediary
          ? t('حالات تحتاج تحديد الجهة المسؤولة أو متابعة الوساطة. كل حالة تصل بجوازها الكامل.', 'Cases needing the responsible party identified or mediation follow-up. Every case arrives with its full passport.')
          : t('كل حالة تصل بملخص معتمد من العميل وسجل كامل — دون الحاجة لإعادة جمع المعلومات.', 'Every case arrives with a customer-approved summary and full history — no need to re-collect information.')} />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t('تتطلب إجراء', 'Require action')} value={groups.action.length} icon={<AlertTriangle className="size-5" />} tone={groups.action.length ? 'high' : 'default'} />
        <Stat label={t('واردة بانتظار الاستلام', 'Incoming')} value={groups.incoming.length} icon={<Inbox className="size-5" />} />
        <Stat label={t('مهام تنسيق مطلوبة منا', 'Coordination asks')} value={groups.coop.length} icon={<Link2 className="size-5" />} />
        <Stat label={t('متجاوزة للمهلة', 'Overdue')} value={overdue} icon={<TimerOff className="size-5" />} tone={overdue ? 'critical' : 'default'} />
      </div>

      <Card className="p-4">
        <div className="mb-4 grid gap-3 md:grid-cols-[1.5fr_repeat(4,1fr)]">
          <div className="space-y-1.5">
            <label htmlFor="q" className="block text-sm font-semibold">{t('بحث', 'Search')}</label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 start-3 size-5 -translate-y-1/2 text-ink-muted" aria-hidden />
              <input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} className="field-input ps-10" placeholder={t('رقم الحالة أو كلمة…', 'Case ID or keyword…')} />
            </div>
          </div>
          <Select label={t('الأولوية', 'Priority')} value={fp} onChange={(e) => setFp(e.target.value as Priority | '')}>
            <option value="">{t('الكل', 'All')}</option>{(['critical', 'high', 'normal'] as Priority[]).map((p) => <option key={p} value={p}>{l(PRIORITIES[p])}</option>)}
          </Select>
          <Select label={t('الحالة', 'Status')} value={fs} onChange={(e) => setFs(e.target.value as CaseStatus | '')}>
            <option value="">{t('الكل', 'All')}</option>{(Object.keys(STATUSES) as CaseStatus[]).map((p) => <option key={p} value={p}>{l(STATUSES[p])}</option>)}
          </Select>
          <Select label={t('الخدمة', 'Service')} value={fsv} onChange={(e) => setFsv(e.target.value as ServiceType | '')}>
            <option value="">{t('الكل', 'All')}</option>{(Object.keys(SERVICES) as ServiceType[]).map((p) => <option key={p} value={p}>{l(SERVICES[p])}</option>)}
          </Select>
          <Select label={t('المنطقة', 'Region')} value={fr} onChange={(e) => setFr(e.target.value as Region | '')}>
            <option value="">{t('الكل', 'All')}</option>{(Object.keys(REGIONS) as Region[]).map((p) => <option key={p} value={p}>{l(REGIONS[p])}</option>)}
          </Select>
        </div>
        <Tabs label={t('فئات الحالات', 'Case groups')} value={tab} onChange={setTab} items={[
          { id: 'action', label: t('تتطلب إجراء', 'Require action'), count: groups.action.length },
          { id: 'incoming', label: t('الواردة', 'Incoming'), count: groups.incoming.length },
          { id: 'assigned', label: t('المسندة إلينا', 'Assigned to us'), count: groups.assigned.length },
          { id: 'coop', label: t('تنسيق مع جهات أخرى', 'Coordination'), count: groups.coop.length },
          { id: 'closed', label: t('المغلقة', 'Closed'), count: groups.closed.length },
          { id: 'all', label: t('الكل', 'All'), count: all.length },
        ]} />

        <div role="tabpanel" className="mt-4">
          {!list.length ? <EmptyState icon={<ListChecks className="size-6" />} title={t('لا توجد حالات مطابقة', 'No matching cases')} /> : (
            <>
              {/* table (md+) */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-start text-sm">
                  <caption className="sr-only">{t('قائمة الحالات', 'Case list')}</caption>
                  <thead className="text-ink-muted">
                    <tr className="border-b border-line">
                      {[t('الحالة', 'Case'), t('الأولوية', 'Priority'), t('الوضع', 'Status'), t('المهلة المتبقية', 'Time left'), t('المنطقة', 'Region'), t('آخر تحديث', 'Updated')].map((h) => <th key={h} scope="col" className="px-3 py-2.5 text-start font-semibold">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((c) => (
                      <tr key={c.id} className="cursor-pointer border-b border-line last:border-0 hover:bg-sky-50" onClick={() => nav(`/org/cases/${c.id}`)}>
                        <td className="px-3 py-3">
                          <Link to={`/org/cases/${c.id}`} className="font-bold text-navy hover:underline" onClick={(e) => e.stopPropagation()}>
                            <span className="ltr-text num text-teal-600">{c.id}</span> — {c.summary.title}
                          </Link>
                          <div className="mt-1 flex flex-wrap gap-1.5 text-xs text-ink-muted">
                            {maskedCustomer(s, c.customerId).name}
                            {!mine(c) && <Badge tone="info">{t('مهمة تنسيق', 'Coordination task')}</Badge>}
                            {c.incidentId && <Badge tone="high" icon={<Link2 className="size-3" aria-hidden />}>{c.incidentId}</Badge>}
                            {c.escalated && <Badge tone="critical" icon={<ShieldAlert className="size-3" aria-hidden />}>{t('مُصعّدة', 'Escalated')}</Badge>}
                            {c.transfers.length > 0 && <Badge tone="neutral">{t(`نُقلت ${c.transfers.length}×`, `transferred ${c.transfers.length}×`)}</Badge>}
                          </div>
                        </td>
                        <td className="px-3 py-3"><PriorityBadge level={c.priority.level} /></td>
                        <td className="px-3 py-3"><StatusBadge status={c.status} /></td>
                        <td className="px-3 py-3"><DeadlineChip c={c} now={now} /></td>
                        <td className="px-3 py-3">{c.summary.region ? l(REGIONS[c.summary.region]) : '—'}</td>
                        <td className="px-3 py-3 text-ink-muted">{fmtRelative(c.lastUpdateAt, prefs.lang, now)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {/* cards (mobile) */}
              <ul className="space-y-3 md:hidden">
                {list.map((c) => (
                  <li key={c.id}>
                    <Link to={`/org/cases/${c.id}`} className="block rounded-xl border border-line p-3.5 hover:border-teal">
                      <p className="ltr-text text-sm font-bold text-teal-600 num">{c.id}</p>
                      <p className="font-bold text-navy">{c.summary.title}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5"><PriorityBadge level={c.priority.level} /><StatusBadge status={c.status} /><DeadlineChip c={c} now={now} /></div>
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
