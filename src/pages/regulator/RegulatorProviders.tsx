import { useMemo, useState } from 'react';
import { usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { Badge, Card, DemoTag, PageHeader } from '../../components/ui';
import { HBars } from '../../components/charts/Charts';
import { applyFilters, byProvider, emptyFilters, type Filters } from '../../lib/metrics';
import { FilterBar } from './RegulatorOverview';
import { cn } from '../../lib/utils';

export function RegulatorProviders() {
  const { t, l, prefs } = usePrefs();
  const s = useAppState();
  const [f, setF] = useState<Filters>(emptyFilters);
  const rows = useMemo(() => byProvider(s, applyFilters(s.cases, f)), [s, f]);
  const h = (v: number) => (v ? (prefs.lang === 'ar' ? `${v.toFixed(1)} س` : `${v.toFixed(1)} h`) : '—');
  return (
    <div>
      <PageHeader title={t('أداء الجهات ومؤشرات الالتزام', 'Organization performance & compliance')} sub={t('مقارنة بين مقدمي الخدمة ومنصات الوساطة في الالتزام بالمهل والاستجابة والتنسيق.', 'Comparing providers and mediation platforms on deadlines, responsiveness and coordination.')} actions={<DemoTag />} />
      <FilterBar f={f} setF={setF} />
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[52rem] text-sm">
          <caption className="sr-only">{t('أداء الجهات', 'Organization performance')}</caption>
          <thead className="bg-canvas text-ink-muted">
            <tr>
              {[t('الجهة', 'Organization'), t('الحالات', 'Cases'), t('نشطة', 'Active'), t('محلولة', 'Resolved'), t('متأخرة الآن', 'Overdue now'), t('مصعّدة', 'Escalated'), t('الالتزام بالمهل', 'On-time'), t('متوسط الاستلام', 'Avg. acceptance'), t('نقل صادر/وارد', 'Transfers out/in'), t('مهام تعاون', 'Coop. tasks')].map((x) => <th key={x} scope="col" className="px-3 py-3 text-start font-semibold">{x}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.org.id} className="border-t border-line">
                <th scope="row" className="px-3 py-3 text-start font-bold text-navy">{l(r.org.name)}<Badge tone={r.org.type === 'intermediary' ? 'info' : 'teal'} className="ms-2">{r.org.type === 'intermediary' ? t('وساطة', 'Mediation') : t('مقدم خدمة', 'Provider')}</Badge></th>
                <td className="px-3 py-3 num">{r.total}</td>
                <td className="px-3 py-3 num">{r.active}</td>
                <td className="px-3 py-3 num">{r.resolved}</td>
                <td className={cn('px-3 py-3 num', r.overdue && 'font-bold text-critical')}>{r.overdue}</td>
                <td className={cn('px-3 py-3 num', r.escalated && 'font-bold text-high')}>{r.escalated}</td>
                <td className="px-3 py-3"><span className={cn('num font-bold', r.onTime < 0.6 ? 'text-critical' : r.onTime < 0.85 ? 'text-high' : 'text-success')}>{Math.round(r.onTime * 100)}%</span></td>
                <td className="px-3 py-3 num">{h(r.avgResponseHours)}</td>
                <td className="px-3 py-3 num">{r.transfersOut} / {r.transfersIn}</td>
                <td className="px-3 py-3 num">{r.coopTasks}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-4 font-bold text-navy">{t('متوسط زمن الاستلام (ساعات)', 'Average time to accept (hours)')}</h2>
          <HBars label={t('متوسط زمن الاستلام', 'Average time to accept')} format={(v) => v.toFixed(1)} items={rows.filter((r) => r.avgResponseHours).map((r) => ({ label: l(r.org.name), value: r.avgResponseHours, tone: 'navy' as const }))} />
        </Card>
        <Card className="p-5">
          <h2 className="mb-4 font-bold text-navy">{t('الحالات المصعّدة لكل جهة', 'Escalated cases per organization')}</h2>
          <HBars label={t('الحالات المصعّدة', 'Escalated cases')} items={rows.map((r) => ({ label: l(r.org.name), value: r.escalated, tone: r.escalated ? 'critical' as const : 'sky' as const }))} />
        </Card>
      </div>
      <p className="mt-4 text-xs text-ink-muted">{t('المهل المستخدمة تجريبية وقابلة للضبط، وليست مهلًا تنظيمية رسمية.', 'Deadlines are configurable demo values, not official regulatory SLAs.')}</p>
    </div>
  );
}
