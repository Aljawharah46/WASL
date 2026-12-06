import { Link } from 'react-router-dom';
import { ListChecks } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { Badge, Card, EmptyState, PageHeader } from '../../components/ui';
import { TASK_STATUSES } from '../../lib/labels';
import { deptName, orgName } from '../../services/mock/caseOps';
import { fmtRemaining } from '../../lib/utils';
import { useNow } from '../../hooks/useNow';

export function OrgTasks() {
  const { t, l, prefs } = usePrefs();
  const { user } = useAuth();
  const s = useAppState();
  const now = useNow(30_000);
  const rows = s.cases.flatMap((c) => c.tasks.filter((x) => x.orgId === user?.orgId).map((tk) => ({ c, tk })))
    .sort((a, b) => Number(a.tk.status === 'done') - Number(b.tk.status === 'done') || a.tk.deadline.localeCompare(b.tk.deadline));
  return (
    <div>
      <PageHeader title={t('مهام جهتي', 'Our tasks')} sub={t('مهام داخلية ومهام تنسيق طلبتها جهات أخرى — كل مهمة مرتبطة بجواز حالتها.', 'Internal tasks and coordination tasks requested by other organizations — each linked to its Case Passport.')} />
      <Card>
        {!rows.length ? <EmptyState icon={<ListChecks className="size-6" />} title={t('لا توجد مهام', 'No tasks')} /> : (
          <ul className="divide-y divide-line">
            {rows.map(({ c, tk }) => {
              const d = deptName(s, tk.orgId, tk.departmentId);
              const late = tk.status !== 'done' && new Date(tk.deadline).getTime() < now;
              return (
                <li key={tk.id}>
                  <Link to={`/org/cases/${c.id}`} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4 hover:bg-sky-50">
                    <div className="min-w-0">
                      <p className="font-bold text-navy">{tk.action}</p>
                      <p className="text-sm text-ink-muted">
                        <span className="ltr-text num text-teal-600">{c.id}</span> · {c.summary.title}{d && ` · ${l(d)}`}
                        {tk.kind === 'cooperation' && tk.createdByOrgId !== user?.orgId && <> · {t('طلب من ', 'Requested by ')}{l(orgName(s, tk.createdByOrgId))}</>}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {tk.kind === 'cooperation' && <Badge tone="info">{t('تنسيق', 'Coordination')}</Badge>}
                      <Badge tone={tk.status === 'done' ? 'success' : tk.status === 'in_progress' ? 'navy' : 'neutral'}>{l(TASK_STATUSES[tk.status])}</Badge>
                      {tk.status !== 'done' && <Badge tone={late ? 'critical' : 'neutral'}>{fmtRemaining(tk.deadline, prefs.lang, now)}</Badge>}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
