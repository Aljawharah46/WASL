import { Fragment, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { Badge, Card, CardHeader, DemoTag, KeyVal, PageHeader } from '../../components/ui';
import { HBars } from '../../components/charts/Charts';
import { applyFilters, byProvider, emptyFilters, recurring, transferFlows, type Filters } from '../../lib/metrics';
import { orgName } from '../../services/mock/caseOps';
import { cn } from '../../lib/utils';
import { FilterBar, hoursOrDash, pctOrNone } from './OversightParts';

export function RegulatorProviders() {
  const { t, l, prefs } = usePrefs();
  const s = useAppState();
  const [f, setF] = useState<Filters>(emptyFilters);
  const [open, setOpen] = useState<string | null>(null);
  const cases = useMemo(() => applyFilters(s.cases, f), [s.cases, f]);
  const rows = byProvider(s, cases).filter((r) => r.total || r.coopTasks || r.transfersIn || r.transfersOut || r.rejections);
  const rec = recurring(cases).slice(0, 5);
  const flows = transferFlows(cases);
  return (
    <div>
      <PageHeader title={t('أداء الجهات', 'Organization performance')} sub={t('مقارنة مختصرة؛ افتح أي جهة لعرض تفاصيلها.', 'A short comparison — open any organization for details.')} actions={<DemoTag />} />
      <FilterBar f={f} setF={setF} />
      <Card>
        <table className="w-full text-sm">
          <caption className="sr-only">{t('أداء الجهات', 'Organization performance')}</caption>
          <thead className="bg-canvas text-ink-muted">
            <tr>
              <th scope="col" className="px-3 py-3 text-start font-semibold">{t('الجهة', 'Organization')}</th>
              <th scope="col" className="px-3 py-3 text-start font-semibold">{t('النشطة', 'Active')}</th>
              <th scope="col" className="px-3 py-3 text-start font-semibold">{t('متأخرة نشطة', 'Overdue active')}</th>
              <th scope="col" className="px-3 py-3 text-start font-semibold">{t('الالتزام بالمهل', 'Deadline compliance')}<span className="block text-xs font-normal">{t('للحالات المغلقة', 'closed cases')}</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Fragment key={r.org.id}>
                <tr className="border-t border-line">
                  <th scope="row" className="px-3 py-2 text-start">
                    <button type="button" aria-expanded={open === r.org.id} aria-controls={`pd-${r.org.id}`} onClick={() => setOpen(open === r.org.id ? null : r.org.id)}
                      className="flex min-h-11 items-center gap-2 text-start font-bold text-navy hover:underline">
                      <ChevronDown className={cn('size-4 shrink-0 transition-transform', open === r.org.id && 'rotate-180')} aria-hidden />
                      <span>{l(r.org.name)} <Badge tone={r.org.type === 'intermediary' ? 'info' : 'teal'} className="ms-1">{r.org.type === 'intermediary' ? t('وساطة', 'Mediation') : t('مقدم خدمة', 'Provider')}</Badge></span>
                    </button>
                  </th>
                  <td className="px-3 py-2 num">{r.active}</td>
                  <td className={cn('px-3 py-2 num', r.overdue && 'font-bold text-critical')}>{r.overdue}</td>
                  <td className="px-3 py-2"><span className={cn('num', r.compliance === null ? 'text-ink-muted' : r.compliance < 0.6 ? 'font-bold text-critical' : r.compliance < 0.85 ? 'font-bold text-high' : 'font-bold text-success')}>{pctOrNone(r.compliance, t)}</span>
                    {r.compliance !== null && <span className="block text-xs text-ink-muted num">{t(`من ${r.closedEligible} مغلقة`, `of ${r.closedEligible} closed`)}</span>}</td>
                </tr>
                {open === r.org.id && (
                  <tr id={`pd-${r.org.id}`} className="bg-canvas">
                    <td colSpan={4} className="px-4 py-4">
                      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                        <KeyVal k={t('إجمالي الحالات', 'Total cases')} v={<span className="num">{r.total}</span>} />
                        <KeyVal k={t('المحلولة', 'Resolved')} v={<span className="num">{r.resolved}</span>} />
                        <KeyVal k={t('المصعّدة', 'Escalated')} v={<span className="num">{r.escalated}</span>} />
                        <KeyVal k={t('متوسط زمن القبول', 'Avg. acceptance time')} v={<span className="num">{hoursOrDash(r.avgResponseHours, prefs.lang)}</span>} />
                        <KeyVal k={t('نقل وارد / صادر', 'Transfers in / out')} v={<span className="num">{r.transfersIn} / {r.transfersOut}</span>} />
                        <KeyVal k={t('حالات رفضتها', 'Rejections')} v={<span className="num">{r.rejections}</span>} />
                        <KeyVal k={t('طلبات مراجعة اختصاص', 'Scope reviews requested')} v={<span className="num">{r.scopeReviews}</span>} />
                        <KeyVal k={t('مهام تعاون', 'Collaboration tasks')} v={<span className="num">{r.coopTasks}</span>} />
                      </dl>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="mt-2 text-xs text-ink-muted">{t('الالتزام = الحالات المغلقة دون تصعيد وقبل المهلة ÷ الحالات المغلقة المؤهلة. «متأخرة نشطة» مؤشر منفصل للحالات المفتوحة الآن. المهل تجريبية وليست مهلًا تنظيمية رسمية.', 'Compliance = cases closed on time without escalation ÷ eligible closed cases. “Overdue active” is a separate measure of open cases. Deadlines are demo values, not official SLAs.')}</p>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('المشكلات المتكررة', 'Recurring problems')} />
          <div className="px-5 pb-5"><HBars label={t('أكثر المشكلات تكرارًا', 'Most frequent problems')} items={rec.map((r) => ({ label: r.title, value: r.count, tone: 'navy' as const, note: t(`لدى ${r.orgs.size} جهات`, `across ${r.orgs.size} organizations`) }))} /></div>
        </Card>
        <Card>
          <CardHeader title={t('انتقال المسؤولية بين الجهات', 'Ownership transfers')} sub={t('تُحسب بعد قبول الجهة المستلمة فقط', 'Counted only after the receiver accepts')} />
          <div className="px-5 pb-5">
            {flows.length ? (
              <ul className="space-y-1.5 text-sm">{flows.map((fl, i) => <li key={i} className="flex items-center justify-between rounded-lg bg-canvas px-3 py-2"><span>{l(orgName(s, fl.from))} ← {l(orgName(s, fl.to))}</span><b className="num">{fl.count}</b></li>)}</ul>
            ) : <p className="text-sm text-ink-muted">{t('لا توجد عمليات نقل ضمن التصفية.', 'No transfers in this filter.')}</p>}
          </div>
        </Card>
      </div>
    </div>
  );
}
