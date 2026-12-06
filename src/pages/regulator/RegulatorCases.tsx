import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FileText, ShieldAlert } from 'lucide-react';
import { usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { Alert, Card, CardHeader, DeadlineChip, EmptyState, PageHeader, PriorityBadge, StatusBadge } from '../../components/ui';
import { CoordinationMap, DeadlineMeter, PassportCard, SummaryBlock, Timeline, TransferHistory } from '../../components/case/CaseParts';
import { applyFilters, emptyFilters, type Filters } from '../../lib/metrics';
import { FilterBar } from './RegulatorOverview';
import { orgName } from '../../services/mock/caseOps';
import { REGIONS } from '../../lib/labels';
import { fmtRelative } from '../../lib/utils';

export function RegulatorCases() {
  const { t, l, prefs } = usePrefs();
  const s = useAppState();
  const [f, setF] = useState<Filters>(emptyFilters);
  const list = useMemo(() => applyFilters(s.cases, f).sort((a, b) => b.lastUpdateAt.localeCompare(a.lastUpdateAt)), [s.cases, f]);
  return (
    <div>
      <PageHeader title={t('سجل الحالات', 'Case registry')} sub={t('اطّلاع رقابي على جوازات الحالات وسجل المسؤولية (قراءة فقط).', 'Oversight access to Case Passports and responsibility history (read-only).')} />
      <FilterBar f={f} setF={setF} />
      <Card className="overflow-x-auto">
        {!list.length ? <EmptyState icon={<FileText className="size-6" />} title={t('لا توجد حالات مطابقة', 'No matching cases')} /> : (
          <table className="w-full min-w-[48rem] text-sm">
            <caption className="sr-only">{t('سجل الحالات', 'Case registry')}</caption>
            <thead className="bg-canvas text-ink-muted"><tr>
              {[t('الحالة', 'Case'), t('الجهة المسؤولة', 'Responsible'), t('المنطقة', 'Region'), t('الأولوية', 'Priority'), t('الوضع', 'Status'), t('المهلة', 'Deadline'), t('آخر تحديث', 'Updated')].map((x) => <th key={x} scope="col" className="px-3 py-3 text-start font-semibold">{x}</th>)}
            </tr></thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.id} className="border-t border-line hover:bg-sky-50">
                  <td className="px-3 py-3"><Link to={`/regulator/cases/${c.id}`} className="font-bold text-navy hover:underline"><span className="ltr-text num text-teal-600">{c.id}</span> — {c.summary.title}</Link>
                    {c.escalated && <ShieldAlert className="ms-1 inline size-4 text-critical" aria-label={t('مصعّدة', 'Escalated')} />}</td>
                  <td className="px-3 py-3">{l(orgName(s, c.responsibleOrgId))}</td>
                  <td className="px-3 py-3">{c.summary.region ? l(REGIONS[c.summary.region]) : '—'}</td>
                  <td className="px-3 py-3"><PriorityBadge level={c.priority.level} /></td>
                  <td className="px-3 py-3"><StatusBadge status={c.status} /></td>
                  <td className="px-3 py-3"><DeadlineChip c={c} /></td>
                  <td className="px-3 py-3 text-ink-muted">{fmtRelative(c.lastUpdateAt, prefs.lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

export function RegulatorCaseDetail() {
  const { id } = useParams();
  const { t } = usePrefs();
  const s = useAppState();
  const c = s.cases.find((x) => x.id === id);
  const events = useMemo(() => s.events.filter((e) => e.caseId === id), [s.events, id]);
  if (!c) return <Card><EmptyState icon={<FileText className="size-6" />} title={t('الحالة غير موجودة', 'Case not found')} /></Card>;
  return (
    <div className="space-y-6">
      <nav aria-label={t('مسار التنقل', 'Breadcrumb')} className="text-sm"><Link to="/regulator/cases" className="font-semibold text-teal-600 hover:underline">{t('سجل الحالات', 'Case registry')}</Link> / <span className="ltr-text num">{c.id}</span></nav>
      <h1 className="sr-only">{c.id}</h1>
      {c.escalated && !c.escalationReviewed && c.status !== 'resolved' && <Alert tone="critical" title={t('حالة مصعّدة بانتظار المراجعة', 'Escalated case awaiting review')}><Link to="/regulator/escalations" className="font-semibold underline">{t('الانتقال إلى مراجعة التصعيد', 'Go to escalation review')}</Link></Alert>}
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <PassportCard c={c} state={s} />
          <Card className="p-5"><DeadlineMeter c={c} /><div className="mt-3 flex gap-2"><PriorityBadge level={c.priority.level} /><StatusBadge status={c.status} /><DeadlineChip c={c} /></div></Card>
          <Card><CardHeader title={t('الملخص المعتمد', 'Approved summary')} /><div className="px-5 pb-5"><SummaryBlock c={c} /></div></Card>
          {c.tasks.length > 0 && <Card className="p-5"><h2 className="mb-4 text-lg font-bold text-navy">{t('التنسيق بين الجهات', 'Multi-organization coordination')}</h2><CoordinationMap c={c} state={s} /></Card>}
        </div>
        <div className="space-y-6">
          <Card><CardHeader title={t('نقل المسؤولية', 'Responsibility transfers')} /><div className="px-5 pb-5"><TransferHistory c={c} state={s} /></div></Card>
          <Card><CardHeader title={t('سجل الأحداث الكامل', 'Full event history')} sub={t('سجل إلحاقي غير قابل للتعديل', 'Append-only, non-editable')} /><div className="px-5 pb-5"><Timeline events={events} state={s} /></div></Card>
        </div>
      </div>
    </div>
  );
}
