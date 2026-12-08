import { useUrlParam } from '../../demo/useUrlParam';
import { Link } from 'react-router-dom';
import { ArrowLeft, ListChecks } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { Badge, Card, EmptyState, PageHeader, Tabs } from '../../components/ui';
import { TASK_STATUSES } from '../../lib/labels';
import { orgName } from '../../services/mock/caseOps';
import { fmtDateTime, fmtRemaining } from '../../lib/utils';
import { useNow } from '../../hooks/useNow';
import type { CaseRecord, CaseTask } from '../../types';

const TAB_IDS = ['incoming', 'outgoing', 'done'] as const;
type TabId = (typeof TAB_IDS)[number];

/** Collaboration tasks between organizations. Collaboration never transfers case ownership. */
export function OrgTasks() {
  const { t, l, prefs } = usePrefs();
  const { user } = useAuth();
  const s = useAppState();
  const now = useNow(30_000);
  const me = user?.orgId;
  const [tab, setTab] = useUrlParam<TabId>('tab', TAB_IDS, 'incoming'); // deep-linkable: ?tab=outgoing
  const rows = s.cases.flatMap((c) => c.tasks.map((tk) => ({ c, tk })));
  // incoming: asked of my organization (incl. legacy internal tasks still open for us)
  const incoming = rows.filter(({ tk }) => tk.orgId === me && tk.status !== 'done' && (tk.kind === 'internal' || tk.createdByOrgId !== me));
  const outgoing = rows.filter(({ tk }) => tk.kind === 'cooperation' && tk.createdByOrgId === me && tk.orgId !== me && tk.status !== 'done');
  const done = rows.filter(({ tk }) => tk.status === 'done' && (tk.orgId === me || tk.createdByOrgId === me));
  const groups: Record<TabId, { c: CaseRecord; tk: CaseTask }[]> = { incoming, outgoing, done };
  const list = [...groups[tab]].sort((a, b) => (tab === 'done' ? (b.tk.completedAt ?? b.tk.createdAt).localeCompare(a.tk.completedAt ?? a.tk.createdAt) : a.tk.deadline.localeCompare(b.tk.deadline)));

  const counterpart = (tk: CaseTask) => {
    if (tk.routingPending) return t('بانتظار تحديد الجهة من فريق عمليات وصل', 'Awaiting WASL operations to set the organization');
    if (tk.kind === 'internal') return t('مهمة داخلية سابقة', 'Legacy internal task');
    return tk.orgId === me ? `${t('من ', 'From ')}${l(orgName(s, tk.createdByOrgId))}` : `${t('إلى ', 'To ')}${l(orgName(s, tk.orgId))}`;
  };

  return (
    <div>
      <PageHeader title={t('مهام التعاون', 'Collaboration tasks')} sub={t('طلبات المساعدة بين الجهات، كل منها مرتبط بجواز حالته. التعاون لا ينقل ملكية الحالة.', 'Help requests between organizations, each linked to its Case Passport. Collaboration never transfers case ownership.')} />
      <Card className="p-4">
        <Tabs label={t('مهام التعاون', 'Collaboration tasks')} value={tab} onChange={setTab} items={[
          { id: 'incoming', label: t('الواردة', 'Incoming'), count: incoming.length },
          { id: 'outgoing', label: t('الصادرة', 'Outgoing'), count: outgoing.length },
          { id: 'done', label: t('المكتملة', 'Completed'), count: done.length },
        ]} />
        <div role="tabpanel" className="mt-4">
          {!list.length ? <EmptyState icon={<ListChecks className="size-6" />} title={t('لا توجد مهام', 'No tasks')} /> : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {list.map(({ c, tk }) => {
                const late = tk.status !== 'done' && new Date(tk.deadline).getTime() < now;
                return (
                  <li key={tk.id}>
                    <Link to={`/org/cases/${c.id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 hover:bg-sky-50">
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-navy">{tk.action}</p>
                        <p className="text-sm text-ink-muted"><span className="ltr-text num font-semibold text-teal-600">{c.id}</span> · {counterpart(tk)}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={tk.status === 'done' ? 'success' : tk.status === 'in_progress' ? 'navy' : 'info'}>{l(TASK_STATUSES[tk.status])}</Badge>
                        {tk.status !== 'done'
                          ? <Badge tone={late ? 'critical' : 'neutral'}><span className="sr-only">{t('المهلة: ', 'Deadline: ')}</span>{fmtRemaining(tk.deadline, prefs.lang, now)}</Badge>
                          : tk.completedAt && <span className="text-xs text-ink-muted num">{fmtDateTime(tk.completedAt, prefs.lang)}</span>}
                        <ArrowLeft className="size-4 text-ink-muted ltr:rotate-180" aria-hidden />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Card>
    </div>
  );
}
