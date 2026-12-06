import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, CheckCircle2, FileStack, Repeat, ShieldAlert, TimerOff, Activity, Info } from 'lucide-react';
import { usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { Alert, Card, CardHeader, DemoTag, PageHeader, Select, Stat } from '../../components/ui';
import { Columns, HBars, Ring, Stacked } from '../../components/charts/Charts';
import { applyFilters, byProvider, byRegion, emptyFilters, overview, recurring, transferFlows, type Filters } from '../../lib/metrics';
import { PRIORITIES, REGIONS, STATUSES } from '../../lib/labels';
import { orgName } from '../../services/mock/caseOps';
import { incidentImpact } from '../../services/mock/priorityRouting';
import { useNow } from '../../hooks/useNow';
import { fmtNumber } from '../../lib/utils';
import type { CaseStatus, Priority, Region } from '../../types';

export function FilterBar({ f, setF }: { f: Filters; setF: (f: Filters) => void }) {
  const { t, l } = usePrefs();
  const s = useAppState();
  return (
    <Card className="mb-6 p-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Select label={t('الجهة', 'Organization')} value={f.org} onChange={(e) => setF({ ...f, org: e.target.value })}>
          <option value="">{t('كل الجهات', 'All organizations')}</option>
          {s.orgs.filter((o) => o.type !== 'regulator').map((o) => <option key={o.id} value={o.id}>{l(o.name)}</option>)}
        </Select>
        <Select label={t('المنطقة', 'Region')} value={f.region} onChange={(e) => setF({ ...f, region: e.target.value as Region | '' })}>
          <option value="">{t('كل المناطق', 'All regions')}</option>{(Object.keys(REGIONS) as Region[]).map((r) => <option key={r} value={r}>{l(REGIONS[r])}</option>)}
        </Select>
        <Select label={t('الحالة', 'Status')} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as CaseStatus | '' })}>
          <option value="">{t('الكل', 'All')}</option>{(Object.keys(STATUSES) as CaseStatus[]).map((r) => <option key={r} value={r}>{l(STATUSES[r])}</option>)}
        </Select>
        <Select label={t('الأولوية', 'Priority')} value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value as Priority | '' })}>
          <option value="">{t('الكل', 'All')}</option>{(['critical', 'high', 'normal'] as Priority[]).map((r) => <option key={r} value={r}>{l(PRIORITIES[r])}</option>)}
        </Select>
        <Select label={t('الفترة', 'Period')} value={f.range} onChange={(e) => setF({ ...f, range: e.target.value as Filters['range'] })}>
          <option value="7">{t('آخر 7 أيام', 'Last 7 days')}</option><option value="30">{t('آخر 30 يومًا', 'Last 30 days')}</option><option value="all">{t('كل الفترات', 'All time')}</option>
        </Select>
      </div>
    </Card>
  );
}

export function RegulatorOverview() {
  const { t, l, prefs } = usePrefs();
  const s = useAppState();
  const now = useNow(30_000);
  const [f, setF] = useState<Filters>(emptyFilters);
  const cases = useMemo(() => applyFilters(s.cases, f, now), [s.cases, f, now]);
  const o = overview(s, cases, now);
  const prov = byProvider(s, cases);
  const regions = byRegion(cases);
  const rec = recurring(cases).slice(0, 5);
  const flows = transferFlows(s, cases);
  const inProg = cases.filter((c) => c.status === 'in_progress').length;
  const submitted = cases.filter((c) => c.status === 'submitted').length;
  const accepted = cases.filter((c) => c.status === 'accepted').length;
  const h = (v: number) => (prefs.lang === 'ar' ? `${v.toFixed(1)} س` : `${v.toFixed(1)} h`);

  return (
    <div>
      <PageHeader eyebrow={t('الرقابة', 'Oversight')} title={t('لوحة رقابية للجهة المنظمة', 'Regulatory oversight dashboard')}
        sub={t('رؤية شاملة لمنظومة الدعم تعزز الشفافية والمساءلة — محسوبة مباشرة من جوازات الحالات.', 'A complete view of the support ecosystem for transparency and accountability — computed live from Case Passports.')}
        actions={<DemoTag>{t('مؤشرات توضيحية من بيانات خيالية', 'Demonstration metrics, fictional data')}</DemoTag>} />
      <FilterBar f={f} setF={setF} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label={t('إجمالي الحالات', 'Total cases')} value={o.total} icon={<FileStack className="size-5" />} />
        <Stat label={t('نشطة', 'Active')} value={o.active} icon={<Activity className="size-5" />} />
        <Stat label={t('تم حلها', 'Resolved')} value={o.resolved} icon={<CheckCircle2 className="size-5" />} tone="success" />
        <Stat label={t('متجاوزة للمهلة', 'Overdue')} value={o.overdue} icon={<TimerOff className="size-5" />} tone={o.overdue ? 'critical' : 'default'} />
        <Stat label={t('مُصعّدة', 'Escalated')} value={o.escalated} icon={<ShieldAlert className="size-5" />} tone={o.escalationsPending ? 'high' : 'default'} note={o.escalationsPending ? <Link to="/regulator/escalations" className="font-semibold text-critical underline">{t(`${o.escalationsPending} بانتظار المراجعة`, `${o.escalationsPending} awaiting review`)}</Link> : undefined} />
        <Stat label={t('عمليات نقل', 'Transfers')} value={o.transfers} icon={<ArrowLeftRight className="size-5" />} />
      </div>

      {/* success indicators */}
      <Card className="mt-6">
        <CardHeader title={t('مؤشرات النجاح المقترحة', 'Proposed success indicators')} sub={t('تُقاس فعليًا خلال التطبيق التجريبي بعد قياس خط الأساس. القيم هنا محسوبة من بيانات العرض فقط.', 'Measured in a real pilot after a baseline. Values here are computed from demo data only.')} icon={<Info className="size-5" />} />
        <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2 xl:grid-cols-4">
          <div className="flex items-center gap-3 rounded-xl border border-line p-3">
            <Repeat className="size-8 shrink-0 text-teal-600" aria-hidden />
            <div><p className="text-sm text-ink-muted">{t('مرات شرح العميل للمشكلة لكل حالة', 'Times customer explained per case')}</p><p className="num text-2xl font-bold text-navy">{o.avgDescriptions.toFixed(1)}</p><p className="text-xs text-ink-muted">{t('تكرار التواصل — الهدف: الانخفاض', 'Repeat contact — target: lower')}</p></div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-line p-3">
            <Ring value={o.firstTimeRouting} label={t('دقة التوجيه من أول مرة', 'First-time routing accuracy')} />
            <div><p className="text-sm text-ink-muted">{t('دقة التوجيه من أول مرة', 'First-time routing accuracy')}</p><p className="text-xs text-ink-muted">{t('حالات بلا نقل أو تصحيح توجيه', 'No transfer or routing correction')}</p></div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-line p-3">
            <ArrowLeftRight className="size-8 shrink-0 text-teal-600" aria-hidden />
            <div><p className="text-sm text-ink-muted">{t('متوسط زمن انتقال الحالة', 'Avg. handover time')}</p><p className="num text-2xl font-bold text-navy">{h(o.avgTransferHours)}</p><p className="text-xs text-ink-muted">{t('من النقل حتى الاستلام', 'From transfer to acceptance')}</p></div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-line p-3">
            <TimerOff className="size-8 shrink-0 text-teal-600" aria-hidden />
            <div><p className="text-sm text-ink-muted">{t('حالات دون مسؤول أو تحديث (24 س)', 'Cases without owner/update (24h)')}</p><p className="num text-2xl font-bold text-navy">{o.staleOrUnowned}</p><p className="text-xs text-ink-muted">{t('كل حالة لها جهة مسؤولة دائمًا', 'Every case always has an owner')}</p></div>
          </div>
        </div>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('أداء الجهات — الالتزام بالمهل', 'Organizations — deadline compliance')} sub={t('نسبة الحالات المغلقة دون تجاوز المهلة', 'Share of closed cases without a missed deadline')} action={<Link to="/regulator/providers" className="text-sm font-semibold text-teal-600 hover:underline">{t('التفاصيل', 'Details')}</Link>} />
          <div className="px-5 pb-5">
            <HBars label={t('الالتزام بالمهل لكل جهة', 'Deadline compliance per organization')} max={1} format={(v) => `${Math.round(v * 100)}%`}
              items={prov.filter((p) => p.total).map((p) => ({ label: l(p.org.name), value: p.onTime, tone: p.onTime < 0.6 ? 'critical' : p.onTime < 0.85 ? 'high' : 'teal', note: t(`${p.total} حالة · ${p.overdue} متأخرة الآن · ${p.escalated} مصعّدة`, `${p.total} cases · ${p.overdue} overdue now · ${p.escalated} escalated`) }))} />
          </div>
        </Card>
        <Card>
          <CardHeader title={t('الحالات حسب المنطقة', 'Cases by region')} />
          <div className="px-5 pb-5">
            <Columns label={t('عدد الحالات حسب المنطقة', 'Case count by region')} items={regions.map(([r, n]) => ({ label: l(REGIONS[r]), value: n }))} />
            <div className="mt-5">
              <Stacked label={t('توزيع الحالات حسب الوضع', 'Cases by status')} parts={[
                { label: l(STATUSES.submitted), value: submitted, cls: 'bg-sky' },
                { label: l(STATUSES.accepted), value: accepted, cls: 'bg-teal' },
                { label: l(STATUSES.in_progress), value: inProg, cls: 'bg-navy' },
                { label: l(STATUSES.resolved), value: o.resolved, cls: 'bg-success' },
              ]} />
            </div>
          </div>
        </Card>
        <Card>
          <CardHeader title={t('اكتشاف الأعطال المشتركة', 'Shared outage detection')} sub={t('تجميع آلي تجريبي للبلاغات المتشابهة', 'Prototype auto-grouping of similar complaints')} />
          <ul className="space-y-2 px-5 pb-5">
            {s.incidents.map((i) => {
              const imp = incidentImpact(i, s);
              return (
                <li key={i.id} className="rounded-xl border border-line p-3">
                  <p className="font-bold text-navy">{i.id} · {l(orgName(s, i.providerId))}</p>
                  <p className="text-sm text-ink-muted">{l(i.title)}</p>
                  <p className="mt-1 text-sm num">{t(`${fmtNumber(imp.affected, prefs.lang)} متضرر مقدّر · ${imp.regions.length} مناطق · ${imp.cases.length} جواز حالة`, `${fmtNumber(imp.affected, prefs.lang)} est. affected · ${imp.regions.length} regions · ${imp.cases.length} passports`)}</p>
                </li>
              );
            })}
          </ul>
        </Card>
        <Card>
          <CardHeader title={t('المشكلات المتكررة', 'Recurring problems')} />
          <div className="px-5 pb-5">
            <HBars label={t('أكثر المشكلات تكرارًا', 'Most frequent problems')} tone-hint="" items={rec.map((r) => ({ label: r.title, value: r.count, tone: 'navy' as const, note: t(`لدى ${r.orgs.size} جهات`, `across ${r.orgs.size} organizations`) }))} />
            <h3 className="mt-6 mb-2 font-bold text-navy">{t('إحصاءات نقل الحالات', 'Case transfer statistics')}</h3>
            {flows.length ? (
              <ul className="space-y-1.5 text-sm">
                {flows.map((fl, i) => <li key={i} className="flex items-center justify-between rounded-lg bg-canvas px-3 py-2"><span>{l(orgName(s, fl.from))} ← {l(orgName(s, fl.to))}</span><b className="num">{fl.count}</b></li>)}
              </ul>
            ) : <p className="text-sm text-ink-muted">{t('لا توجد عمليات نقل ضمن التصفية.', 'No transfers in this filter.')}</p>}
            <p className="mt-2 text-sm text-ink-muted">{t('متوسط زمن الاستجابة الأولى: ', 'Average first response: ')}<b className="num">{h(o.avgResponseHours)}</b></p>
          </div>
        </Card>
      </div>
      <Alert tone="info" className="mt-6">{t('لا تمثل هذه اللوحة اعتمادًا تنظيميًا أو تكاملًا رسميًا أو تحسّنًا فعليًا في الأداء؛ الأرقام توضيحية ومحسوبة من بيانات خيالية.', 'This dashboard does not represent regulatory approval, official integration or real performance improvements; figures are illustrative and computed from fictional data.')}</Alert>
    </div>
  );
}
