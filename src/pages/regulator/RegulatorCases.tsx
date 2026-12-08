import { useMemo, useState } from 'react';
import { useUrlParam } from '../../demo/useUrlParam';
import { Link, useParams } from 'react-router-dom';
import { FileText, Lock, ShieldAlert } from 'lucide-react';
import { usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { Alert, Badge, Card, DeadlineChip, EmptyState, KeyVal, PageHeader, PriorityBadge, Tabs } from '../../components/ui';
import { CaseHistory, CaseStatusBadge, CoordinationMap, IncidentAlert, PassportCard, SummaryBlock } from '../../components/case/CaseParts';
import { applyFilters, emptyFilters, type Filters } from '../../lib/metrics';
import { orgName, REVIEW_KIND } from '../../services/mock/caseOps';
import { REGIONS } from '../../lib/labels';
import { fmtDateTime, fmtRelative } from '../../lib/utils';
import { FilterBar } from './OversightParts';

/** Read-only oversight register. Decisions are made only through the review workflows. */
export function RegulatorCases() {
  const { t, l } = usePrefs();
  const s = useAppState();
  const [f, setF] = useState<Filters>(emptyFilters);
  const list = useMemo(() => applyFilters(s.cases, f).sort((a, b) => b.lastUpdateAt.localeCompare(a.lastUpdateAt)), [s.cases, f]);
  return (
    <div>
      <PageHeader title={t('الحالات', 'Cases')} sub={t('اطّلاع رقابي على جوازات الحالات وسجل المسؤولية — للقراءة فقط.', 'Oversight access to Case Passports and responsibility history — read-only.')} />
      <FilterBar f={f} setF={setF} register />
      <Card>
        {!list.length ? <EmptyState icon={<FileText className="size-6" />} title={t('لا توجد حالات مطابقة', 'No matching cases')} /> : (
          <>
            <table className="hidden w-full text-sm md:table">
              <caption className="sr-only">{t('الحالات', 'Cases')}</caption>
              <thead className="bg-canvas text-ink-muted"><tr>
                {[t('جواز الحالة', 'Case passport'), t('الجهة المسؤولة', 'Responsible'), t('الأولوية', 'Priority'), t('الحالة', 'Status'), t('المهلة', 'Deadline')].map((x) => <th key={x} scope="col" className="px-3 py-3 text-start font-semibold">{x}</th>)}
              </tr></thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.id} className="border-t border-line hover:bg-sky-50">
                    <td className="px-3 py-3"><Link to={`/regulator/cases/${c.id}`} className="font-bold text-navy hover:underline"><span className="ltr-text num text-teal-600">{c.id}</span> — {c.summary.title}</Link>
                      {c.escalated && <ShieldAlert className="ms-1 inline size-4 text-critical" aria-label={t('مصعّدة', 'Escalated')} />}</td>
                    <td className="px-3 py-3">{l(orgName(s, c.responsibleOrgId))}</td>
                    <td className="px-3 py-3"><PriorityBadge level={c.priority.level} /></td>
                    <td className="px-3 py-3"><CaseStatusBadge c={c} /></td>
                    <td className="px-3 py-3"><DeadlineChip c={c} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y divide-line md:hidden">
              {list.map((c) => (
                <li key={c.id}>
                  <Link to={`/regulator/cases/${c.id}`} className="block px-4 py-3.5 hover:bg-sky-50">
                    <p className="ltr-text num text-sm font-bold text-teal-600">{c.id}</p>
                    <p className="font-bold text-navy">{c.summary.title}</p>
                    <p className="text-sm text-ink-muted">{l(orgName(s, c.responsibleOrgId))}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5"><PriorityBadge level={c.priority.level} /><CaseStatusBadge c={c} /><DeadlineChip c={c} /></div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}

export function RegulatorCaseDetail() {
  const { id } = useParams();
  const { t, l, prefs } = usePrefs();
  const s = useAppState();
  const [tab, setTab] = useUrlParam('tab', ['details', 'history', 'collab'] as const, 'details'); // deep-linkable: ?tab=history
  const c = s.cases.find((x) => x.id === id);
  if (!c) return <Card><EmptyState icon={<FileText className="size-6" />} title={t('الحالة غير موجودة', 'Case not found')} /></Card>;
  const reviews = c.reviews ?? [];
  const pending = reviews.some((r) => r.status === 'pending') || (c.escalated && !c.escalationReviewed && c.status !== 'resolved');
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <nav aria-label={t('مسار التنقل', 'Breadcrumb')} className="text-sm"><Link to="/regulator/cases" className="font-semibold text-teal-600 hover:underline">{t('الحالات', 'Cases')}</Link> / <span className="ltr-text num">{c.id}</span></nav>
      <h1 className="sr-only">{c.id}</h1>
      <p className="flex items-center gap-1.5 text-sm text-ink-muted"><Lock className="size-4" aria-hidden />{t('للقراءة فقط — القرارات تُتخذ عبر صفحة المراجعة والتصعيد.', 'Read-only — decisions are made in Review & escalation.')}</p>
      {pending && c.status !== 'resolved' && <Alert tone="warning" title={t('للحالة بند مراجعة مفتوح', 'This case has an open review item')}><Link to="/regulator/review" className="font-semibold underline">{t('الانتقال إلى المراجعة والتصعيد', 'Go to Review & escalation')}</Link></Alert>}
      <PassportCard c={c} state={s} />
      {c.incidentId && <IncidentAlert c={c} state={s} />}
      <Card className="p-5"><h2 className="mb-3 text-sm font-semibold text-ink-muted">{t('الملخص المعتمد من العميل', 'Customer-approved summary')}</h2><SummaryBlock c={c} /></Card>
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
                <KeyVal k={t('المنطقة', 'Region')} v={c.summary.region ? l(REGIONS[c.summary.region]) : '—'} />
                <KeyVal k={t('آخر تحديث', 'Last update')} v={fmtRelative(c.lastUpdateAt, prefs.lang)} />
                <KeyVal k={t('عمليات نقل المسؤولية', 'Ownership transfers')} v={<span className="num">{c.transfers.length}</span>} />
              </dl>
              {c.resolution && <Alert tone="success" title={t('تم الحل', 'Resolved')}>{c.resolution.text}</Alert>}
              {c.escalationReviewed && <Alert tone="info" title={t('مراجعة التصعيد', 'Escalation review')}>{c.escalationReviewed.by}: {c.escalationReviewed.note}</Alert>}
              {reviews.length > 0 && (
                <section>
                  <h3 className="mb-2 font-bold text-navy">{t('سجلات مراجعة الاختصاص', 'Routing review records')}</h3>
                  <ul className="space-y-2">
                    {reviews.map((r) => (
                      <li key={r.id} className="rounded-xl border border-line p-3 text-sm">
                        <p className="flex flex-wrap items-center gap-2"><Badge tone={r.status === 'pending' ? 'high' : 'success'}>{r.status === 'pending' ? t('مفتوحة', 'Open') : t('تم البت', 'Decided')}</Badge><b>{l(REVIEW_KIND[r.kind])}</b><span className="text-ink-muted">{fmtDateTime(r.openedAt, prefs.lang)}</span></p>
                        <p className="mt-1">{r.reason}</p>
                        {r.decisions.map((d, i) => <p key={i} className="mt-1 text-ink-muted">{d.by}: {d.justification}{d.orgId && ` → ${l(orgName(s, d.orgId))}`}</p>)}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
          {tab === 'history' && <CaseHistory c={c} state={s} />}
          {tab === 'collab' && (c.tasks.length ? <CoordinationMap c={c} state={s} /> : <p className="text-sm text-ink-muted">{t('لا توجد مهام تعاون.', 'No collaboration tasks.')}</p>)}
        </div>
      </Card>
    </div>
  );
}
