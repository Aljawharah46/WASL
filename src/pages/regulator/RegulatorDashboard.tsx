import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { usePrefs } from '../../app/providers';
import { Alert, Badge, Button, Select } from '../../components/ui';
import { HBars } from '../../components/charts/Charts';
import { SaudiMap, SaudiMapLegend } from '../../components/charts/SaudiMap';
import { downloadCsv, exportPdf } from '../../lib/exportPdf';
import { EntityLogo } from '../../components/brand/EntityLogo';
import { cn, fmtNumber } from '../../lib/utils';
import {
  ALERTS, ALERT_KIND, ENTITY_KIND, ISSUES, ISSUE_IDS, MAP_PERIODS, NATIONAL, PART_STATUS, PERF_LEVEL, QUARTERS, REG_ENTITIES, REG_REGIONS, REPORTS,
  SHARED_CASES, SHARED_CAUSES, SHARED_ESCALATIONS_12W, SHARED_SUMMARY, WEIGHTS, entityName, ranking,
  type AlertKind, type EntityKind, type IssueId, type MapPeriod, type OversightAlert, type QuarterId, type RankRow, type RegAction, type RegReport,
} from '../../data/regulator';
import { ActionModal, AlertRows, KpiCard, SectionHead, Signed, WeeksLine, dmy, mapData, regionLabel, useRegActions } from './RegParts';

const ANON_NOTE = { ar: 'بيانات مجمّعة ومجهولة الهوية · بدون أي بيانات شخصية للعملاء', en: 'Aggregated, anonymized data · no personal customer data' };

/* ================================================================== 1) النظرة العامة */
export function RegOverview() {
  const { t, l, prefs } = usePrefs();
  const map = useMemo(() => mapData('', '', '24h'), []);
  const drop = Math.round((1 - SHARED_ESCALATIONS_12W[11] / SHARED_ESCALATIONS_12W[0]) * 100);
  return (
    <div className="space-y-6">
      <section aria-label={t('المؤشرات الرئيسية', 'Key indicators')} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label={t('حالات نشطة على مستوى المملكة', 'Active cases nationwide')} value={fmtNumber(NATIONAL.activeCases, prefs.lang)}
          note={t(`لدى ${NATIONAL.linkedEntities} جهات مرتبطة`, `Across ${NATIONAL.linkedEntities} linked entities`)} />
        <KpiCard label={t('تجاوز مهلة الحل', 'Resolution deadline exceeded')} tone="critical" value={<span dir="ltr">{NATIONAL.resolutionOverduePct}%</span>}
          note={<><Signed v={NATIONAL.resolutionOverdueDelta} suffix="%" good="down" /> {t('عن الشهر الماضي', 'vs last month')}</>} />
        <KpiCard label={t('تجاوزت مهلة الاستلام', 'Acceptance deadline exceeded')} tone="critical" value={fmtNumber(NATIONAL.acceptanceOverdue, prefs.lang)}
          note={<span className="font-semibold text-critical">{t('صُعّدت تلقائيًا', 'Auto-escalated')}</span>} />
        <KpiCard label={t('طلبات إعادة إسناد', 'Reassignment requests')} value={fmtNumber(NATIONAL.reassignmentRequests, prefs.lang)}
          note={t('مع ذكر السبب · يراجعها موظف وصل', 'With a stated reason · reviewed by WASL staff')} />
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <section className="card xl:col-span-2" aria-labelledby="ov-map">
          <SectionHead id="ov-map" title={t('خريطة كثافة البلاغات المتكررة', 'Recurring reports density map')}
            sub={t('آخر 24 ساعة · الدوائر تمثّل تركّز البلاغات المتشابهة', 'Last 24 hours · circles show concentrations of similar reports')}
            action={<Link to="/regulator/map" className="text-sm font-semibold text-teal-600 hover:underline">{t('فتح الخريطة', 'Open map')}</Link>} />
          <div className="p-4"><SaudiMap values={map.values} hotspots={map.hotspots} label={t('خريطة المملكة بحسب كثافة البلاغات', 'Saudi Arabia by report density')} /></div>
          <SaudiMapLegend className="border-t border-line px-5 py-3" />
        </section>
        <section className="card flex flex-col" aria-labelledby="ov-alerts">
          <SectionHead id="ov-alerts" title={t('تنبيهات الرقابة', 'Oversight alerts')} sub={t('تجاوز مهلة الحل والاستلام والارتفاعات غير الطبيعية فقط', 'Resolution & acceptance overdue and abnormal spikes only')} />
          <div className="flex-1"><AlertRows alerts={ALERTS.slice(0, 4)} /></div>
          <Link to="/regulator/alerts" className="block border-t border-line px-5 py-3 text-center text-sm font-semibold text-teal-600 hover:bg-sky-50">{t('عرض كل التنبيهات', 'View all alerts')}</Link>
        </section>
      </div>

      <section className="card" aria-labelledby="ov-shared">
        <SectionHead id="ov-shared" title={t('ملخص الحالات المشتركة', 'Shared cases summary')} sub={t('بين منصات الوساطة والمزودين', 'Between mediation platforms and providers')}
          action={<Link to="/regulator/shared" className="text-sm font-semibold text-teal-600 hover:underline">{t('عرض الحالات المشتركة', 'View shared cases')}</Link>} />
        <SharedBoxes />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card" aria-labelledby="ov-esc">
          <SectionHead id="ov-esc" title={t('تصعيدات الحالات المشتركة · 12 أسبوع منذ الربط', 'Shared-case escalations · 12 weeks since linking')}
            action={<Badge tone="success">{t(`انخفاض ${drop}%`, `${drop}% decrease`)}</Badge>} />
          <div className="p-5"><WeeksLine data={SHARED_ESCALATIONS_12W} label={t('عدد التصعيدات الأسبوعية للحالات المشتركة', 'Weekly shared-case escalations')} /></div>
        </section>
        <section className="card" aria-labelledby="ov-causes">
          <SectionHead id="ov-causes" title={t('أكثر أسباب الحالات المشتركة بين الوساطة والمزودين', 'Top causes of shared cases between mediation platforms and providers')} />
          <div className="p-5">
            <HBars label={t('أسباب الحالات المشتركة', 'Shared case causes')} max={40} format={(v) => `${v}%`}
              items={SHARED_CAUSES.map((c, i) => ({ label: l(c.label), value: c.pct, tone: i === 0 ? 'navy' : i < 3 ? 'teal' : 'sky' }))} />
            <p className="mt-5 border-t border-line pt-3 text-xs text-ink-muted">{l(ANON_NOTE)}</p>
          </div>
        </section>
      </div>
    </div>
  );
}

function SharedBoxes() {
  const { t, prefs } = usePrefs();
  const box = (label: string, value: React.ReactNode, critical?: boolean) => (
    <div className="rounded-lg border border-line bg-canvas p-4">
      <p className="text-sm text-ink-muted">{label}</p>
      <p className={cn('num mt-1.5 text-2xl font-bold', critical ? 'text-critical' : 'text-brand-navy')}>{value}</p>
    </div>
  );
  return (
    <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
      {box(t('حالات مشتركة نشطة', 'Active shared cases'), fmtNumber(SHARED_SUMMARY.active, prefs.lang))}
      {box(t('متوسط زمن التنسيق', 'Average coordination time'), t(`${SHARED_SUMMARY.coordinationH} س`, `${SHARED_SUMMARY.coordinationH} h`))}
      {box(t('حُلّت بالتوازي', 'Resolved in parallel'), <span dir="ltr">{SHARED_SUMMARY.parallelPct}%</span>)}
      {box(t('بانتظار تحديد المسؤول', 'Awaiting owner decision'), fmtNumber(SHARED_SUMMARY.awaitingOwner, prefs.lang), true)}
    </div>
  );
}

/* ================================================================== 2) خريطة البلاغات */
export function RegMap() {
  const { t, l, prefs } = usePrefs();
  const [issue, setIssue] = useState<IssueId | ''>('');
  const [entity, setEntity] = useState('');
  const [period, setPeriod] = useState<MapPeriod>('24h');
  const map = useMemo(() => mapData(issue, entity, period), [issue, entity, period]);
  const rows = [...REG_REGIONS].sort((a, b) => map.values[b.iso].active - map.values[a.iso].active);
  return (
    <div className="space-y-6">
      <section className="card grid gap-4 p-5 sm:grid-cols-3" aria-label={t('تصفية الخريطة', 'Map filters')}>
        <Select label={t('نوع المشكلة', 'Issue type')} value={issue} onChange={(e) => setIssue(e.target.value as IssueId | '')}>
          <option value="">{t('جميع الأنواع', 'All types')}</option>
          {ISSUE_IDS.map((i) => <option key={i} value={i}>{l(ISSUES[i])}</option>)}
        </Select>
        <Select label={t('الجهة', 'Entity')} value={entity} onChange={(e) => setEntity(e.target.value)}>
          <option value="">{t('جميع الجهات', 'All entities')}</option>
          {REG_ENTITIES.map((e) => <option key={e.id} value={e.id}>{l(e.name)}</option>)}
        </Select>
        <Select label={t('الفترة', 'Period')} value={period} onChange={(e) => setPeriod(e.target.value as MapPeriod)}>
          {(Object.keys(MAP_PERIODS) as MapPeriod[]).map((p) => <option key={p} value={p}>{l(MAP_PERIODS[p].label)}</option>)}
        </Select>
      </section>
      <section className="card" aria-labelledby="map-h">
        <SectionHead id="map-h" title={t('خريطة كثافة البلاغات المتكررة', 'Recurring reports density map')}
          sub={`${l(MAP_PERIODS[period].label)} · ${issue ? l(ISSUES[issue]) : t('جميع الأنواع', 'All types')} · ${entity ? l(entityName(entity)) : t('جميع الجهات', 'All entities')}`} />
        <div className="mx-auto max-w-4xl p-4"><SaudiMap values={map.values} hotspots={map.hotspots} label={t('خريطة المملكة بحسب كثافة البلاغات', 'Saudi Arabia by report density')} /></div>
        <SaudiMapLegend className="border-t border-line px-5 py-3" />
      </section>
      <section className="card overflow-hidden" aria-labelledby="map-t">
        <SectionHead id="map-t" title={t('البلاغات حسب المنطقة', 'Reports by region')} />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-canvas text-ink-muted"><tr>
              <th scope="col" className="px-5 py-3 text-start font-semibold">{t('المنطقة', 'Region')}</th>
              <th scope="col" className="px-5 py-3 text-start font-semibold">{t('حالات نشطة', 'Active cases')}</th>
              <th scope="col" className="px-5 py-3 text-start font-semibold">{t('أكثر نوع مشكلة', 'Top issue type')}</th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.iso}>
                  <th scope="row" className="px-5 py-2.5 text-start font-semibold text-ink">{l(r.name)}</th>
                  <td className="num px-5 py-2.5">{fmtNumber(map.values[r.iso].active, prefs.lang)}</td>
                  <td className="px-5 py-2.5">{l(map.values[r.iso].topIssue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/* ================================================================== 3) تنبيهات الرقابة */
export function RegAlerts() {
  const { t, l, announce } = usePrefs();
  const [kind, setKind] = useState<AlertKind | ''>('');
  const [entity, setEntity] = useState('');
  const [iso, setIso] = useState('');
  const [acting, setActing] = useState<OversightAlert | null>(null);
  const { acted, add } = useRegActions();
  const list = ALERTS.filter((a) => (!kind || a.kind === kind) && (!entity || a.entityId === entity) && (!iso || a.iso === iso));
  return (
    <div className="space-y-6">
      <Alert tone="info">{t('تعرض هذه الصفحة ثلاثة أنواع فقط: تجاوز مهلة الحل (أو قربه)، وتجاوز مهلة الاستلام الذي يُصعَّد تلقائيًا، والارتفاعات غير الطبيعية في البلاغات.', 'This page shows three types only: resolution deadline exceeded (or close to it), acceptance deadline exceeded (auto-escalated), and abnormal spikes in reports.')}</Alert>
      <section className="card grid gap-4 p-5 sm:grid-cols-3" aria-label={t('تصفية التنبيهات', 'Alert filters')}>
        <Select label={t('نوع التنبيه', 'Alert type')} value={kind} onChange={(e) => setKind(e.target.value as AlertKind | '')}>
          <option value="">{t('جميع الأنواع', 'All types')}</option>
          {(Object.keys(ALERT_KIND) as AlertKind[]).map((k) => <option key={k} value={k}>{l(ALERT_KIND[k].label)}</option>)}
        </Select>
        <Select label={t('الجهة', 'Entity')} value={entity} onChange={(e) => setEntity(e.target.value)}>
          <option value="">{t('جميع الجهات', 'All entities')}</option>
          {REG_ENTITIES.map((e) => <option key={e.id} value={e.id}>{l(e.name)}</option>)}
        </Select>
        <Select label={t('المنطقة', 'Region')} value={iso} onChange={(e) => setIso(e.target.value)}>
          <option value="">{t('جميع المناطق', 'All regions')}</option>
          {REG_REGIONS.map((r) => <option key={r.iso} value={r.iso}>{l(r.name)}</option>)}
        </Select>
      </section>
      <section className="card" aria-labelledby="al-h">
        <SectionHead id="al-h" title={t(`التنبيهات (${list.length})`, `Alerts (${list.length})`)} sub={t('الأحدث أولًا', 'Newest first')} />
        {list.length ? <AlertRows alerts={list} onAct={setActing} acted={acted} />
          : <p className="px-5 py-10 text-center text-sm text-ink-muted">{t('لا توجد تنبيهات مطابقة.', 'No matching alerts.')}</p>}
      </section>
      <ActionModal alert={acting} onClose={() => setActing(null)}
        onSave={(a) => { add(a); announce(t('تم تسجيل الإجراء', 'Action recorded')); }} />
    </div>
  );
}

/* ================================================================== 4) ترتيب أداء مقدمي الخدمة */
export function RegRanking() {
  const { t, l, announce } = usePrefs();
  const [kind, setKind] = useState<EntityKind | ''>('');
  const [quarter, setQuarter] = useState<QuarterId>('2026-Q4');
  const [iso, setIso] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => ranking(quarter, kind, iso), [quarter, kind, iso]);
  const q = QUARTERS.find((x) => x.id === quarter)!;
  const { actions } = useRegActions();

  const pdf = async () => {
    if (!ref.current) return;
    setBusy(true); setErr('');
    try { await exportPdf(ref.current, `wasl-performance-ranking-${quarter}.pdf`); announce(t('تم تجهيز ملف التقرير', 'The report file is ready')); }
    catch { setErr(t('تعذّر إنشاء الملف. حاول مرة أخرى.', 'Could not create the file. Please try again.')); }
    finally { setBusy(false); }
  };
  const csv = () => {
    downloadCsv([
      [t('الترتيب', 'Rank'), t('الجهة', 'Entity'), t('النوع', 'Type'), t('مؤشر الأداء', 'Performance index'), t('مستوى الأداء', 'Level'), t('الالتزام بالمهل %', 'Deadline compliance %'),
        t('متوسط زمن الحل (س)', 'Avg resolution time (h)'), t('الحل من أول مرة %', 'First-time resolution %'), t('الاستلام ضمن المهلة %', 'Accepted on time %'),
        t('إعادة إسناد غير مبررة %', 'Unjustified reassignment %'), t('رضا العملاء (من 5)', 'Satisfaction (of 5)'), t('التغير', 'Change')],
      ...rows.map((r) => [r.rank, l(r.entity.name), l(ENTITY_KIND[r.entity.kind]), r.score, l(PERF_LEVEL[r.level].label), r.metrics.compliance, r.metrics.avgH, r.metrics.ftr,
        r.metrics.acceptance, r.metrics.unjust, r.metrics.csat, r.change > 0 ? `+${r.change}` : r.change]),
    ], `wasl-performance-ranking-${quarter}.csv`);
    announce(t('تم تنزيل ملف البيانات', 'Data file downloaded'));
  };

  return (
    <div className="space-y-6">
      <section className="card flex flex-wrap items-end gap-4 p-5" aria-label={t('تصفية الترتيب', 'Ranking filters')}>
        <Select className="min-w-44 flex-1" label={t('نوع الجهة', 'Entity type')} value={kind} onChange={(e) => setKind(e.target.value as EntityKind | '')}>
          <option value="">{t('جميع الجهات', 'All entities')}</option>
          <option value="provider">{t('مزودو الخدمة', 'Service providers')}</option>
          <option value="aggregator">{t('منصات الوساطة', 'Mediation platforms')}</option>
        </Select>
        <Select className="min-w-44 flex-1" label={t('الفترة', 'Period')} value={quarter} onChange={(e) => setQuarter(e.target.value as QuarterId)}>
          {QUARTERS.map((x) => <option key={x.id} value={x.id}>{l(x.label)}</option>)}
        </Select>
        <Select className="min-w-44 flex-1" label={t('المنطقة', 'Region')} value={iso} onChange={(e) => setIso(e.target.value)}>
          <option value="">{t('جميع المناطق', 'All regions')}</option>
          {REG_REGIONS.map((r) => <option key={r.iso} value={r.iso}>{l(r.name)}</option>)}
        </Select>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" loading={busy} icon={<FileText className="size-5" aria-hidden />} onClick={pdf}>{t('تصدير التقرير (PDF)', 'Export report (PDF)')}</Button>
          <Button variant="outline" icon={<FileSpreadsheet className="size-5" aria-hidden />} onClick={csv}>{t('تصدير البيانات (Excel)', 'Export data (Excel)')}</Button>
        </div>
      </section>
      {err && <Alert tone="critical">{err}</Alert>}

      <div ref={ref} className="space-y-6">
        <section className="card overflow-hidden" aria-labelledby="rk-h">
          <SectionHead id="rk-h" title={t('ترتيب أداء مقدمي الخدمة ومنصات الوساطة', 'Performance ranking of providers and mediation platforms')}
            action={<p className="text-xs text-ink-muted">{l(q.label)} · {t('آخر تحديث:', 'Last updated:')} <span className="num" dir="ltr">{dmy(q.updated)}</span>{iso && <> · {l(regionLabel(iso))}</>}</p>} />
          <RankTable rows={rows} />
          <p className="border-t border-line px-5 py-3 text-xs text-ink-muted">
            {t('مؤشر الأداء من 100 · التغير بالنقاط مقارنة بالربع السابق · مستويات الأداء: متميز 85 فأعلى، جيد 75–84، دون المستهدف أقل من 75', 'Index out of 100 · change in points vs the previous quarter · levels: Excellent 85+, Good 75–84, Below target under 75')}
          </p>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="card overflow-hidden" aria-labelledby="rk-m">
            <SectionHead id="rk-m" title={t('منهجية احتساب مؤشر الأداء', 'Performance index methodology')} />
            <table className="w-full text-sm">
              <thead className="bg-canvas text-ink-muted"><tr>
                <th scope="col" className="px-5 py-3 text-start font-semibold">{t('المعيار', 'Criterion')}</th>
                <th scope="col" className="px-5 py-3 text-start font-semibold">{t('الوزن', 'Weight')}</th>
              </tr></thead>
              <tbody className="divide-y divide-line">
                {WEIGHTS.map((w) => (
                  <tr key={w.key}>
                    <th scope="row" className="px-5 py-2.5 text-start font-normal"><span className="font-semibold text-ink">{l(w.label)}</span><span className="block text-xs text-ink-muted">{l(w.how)}</span></th>
                    <td className="num px-5 py-2.5 font-bold text-brand-navy" dir="ltr">{w.w}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="border-t border-line px-5 py-3 text-xs leading-relaxed text-ink-muted">
              {t('تُحتسب المعايير آليًا من بيانات جوازات الحالات في وصل. طلب إعادة الإسناد يُعد غير مبرر إذا لم يعتمده موظف وصل بعد مراجعة السبب. تلتزم كل جهة بالحالة المسندة إليها، ويمكنها فقط تقديم طلب إعادة إسناد.', 'Criteria are computed automatically from WASL case passports. A reassignment request counts as unjustified if WASL staff do not approve it after reviewing the reason. Every entity stays responsible for its assigned case and can only submit a reassignment request.')}
            </p>
          </section>
          <ActionsTable actions={actions} />
        </div>
      </div>
    </div>
  );
}

function RankTable({ rows }: { rows: RankRow[] }) {
  const { t, l } = usePrefs();
  const th = 'px-3 py-3 text-start font-semibold whitespace-nowrap';
  const td = 'num px-3 py-3 whitespace-nowrap';
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1080px] text-sm">
        <thead className="bg-canvas text-xs text-ink-muted"><tr>
          <th scope="col" className={cn(th, 'ps-5')}>{t('الترتيب', 'Rank')}</th>
          <th scope="col" className={th}>{t('الجهة', 'Entity')}</th>
          <th scope="col" className={th}>{t('النوع', 'Type')}</th>
          <th scope="col" className={th}>{t('مؤشر الأداء', 'Performance index')}</th>
          <th scope="col" className={th}>{t('مستوى الأداء', 'Level')}</th>
          <th scope="col" className={th}>{t('الالتزام بالمهل', 'Deadline compliance')}</th>
          <th scope="col" className={th}>{t('متوسط زمن الحل', 'Avg resolution time')}</th>
          <th scope="col" className={th}>{t('الحل من أول مرة', 'First-time resolution')}</th>
          <th scope="col" className={th}>{t('الاستلام ضمن المهلة', 'Accepted on time')}</th>
          <th scope="col" className={th}>{t('إعادة إسناد غير مبررة', 'Unjustified reassignment')}</th>
          <th scope="col" className={th}>{t('رضا العملاء', 'Satisfaction')}</th>
          <th scope="col" className={cn(th, 'pe-5')}>{t('التغير', 'Change')}</th>
        </tr></thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => {
            const lv = PERF_LEVEL[r.level];
            return (
              <tr key={r.entity.id}>
                <td className={cn(td, 'ps-5 font-bold text-brand-navy')}>{r.rank}</td>
                <th scope="row" className="px-3 py-3 text-start font-bold whitespace-nowrap text-ink"><span className="inline-flex items-center gap-2"><EntityLogo id={r.entity.id} />{l(r.entity.name)}</span></th>
                <td className="px-3 py-3 whitespace-nowrap text-ink-muted">{l(ENTITY_KIND[r.entity.kind])}</td>
                <td className={cn(td, 'text-base font-bold text-brand-navy')}>{r.score}</td>
                <td className="px-3 py-3"><Badge tone={lv.tone}>{l(lv.label)}</Badge></td>
                <td className={td} dir="ltr" style={{ textAlign: 'start' }}>{r.metrics.compliance}%</td>
                <td className={td}>{t(`${r.metrics.avgH} س`, `${r.metrics.avgH} h`)}</td>
                <td className={td} dir="ltr" style={{ textAlign: 'start' }}>{r.metrics.ftr}%</td>
                <td className={td} dir="ltr" style={{ textAlign: 'start' }}>{r.metrics.acceptance}%</td>
                <td className={td} dir="ltr" style={{ textAlign: 'start' }}>{r.metrics.unjust.toFixed(1)}%</td>
                <td className={td} dir="ltr" style={{ textAlign: 'start' }}>{r.metrics.csat.toFixed(1)}/5</td>
                <td className={cn(td, 'pe-5')}><Signed v={r.change} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ActionsTable({ actions }: { actions: RegAction[] }) {
  const { t, l } = usePrefs();
  return (
    <section className="card overflow-hidden" aria-labelledby="rk-a">
      <SectionHead id="rk-a" title={t('الإجراءات المتخذة خلال الفترة', 'Actions taken during the period')} />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-canvas text-ink-muted"><tr>
            <th scope="col" className="px-5 py-3 text-start font-semibold">{t('الجهة', 'Entity')}</th>
            <th scope="col" className="px-5 py-3 text-start font-semibold">{t('الإجراء', 'Action')}</th>
            <th scope="col" className="px-5 py-3 text-start font-semibold">{t('التاريخ', 'Date')}</th>
          </tr></thead>
          <tbody className="divide-y divide-line">
            {actions.map((a) => (
              <tr key={a.id}>
                <th scope="row" className="px-5 py-2.5 text-start font-semibold whitespace-nowrap text-ink"><span className="inline-flex items-center gap-2"><EntityLogo id={a.entityId} size="xs" />{l(entityName(a.entityId))}</span></th>
                <td className="px-5 py-2.5">{l(a.action)}</td>
                <td className="num px-5 py-2.5 whitespace-nowrap" dir="ltr" style={{ textAlign: 'start' }}>{dmy(a.date)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ================================================================== 5) الحالات المشتركة */
export function RegShared() {
  const { t, l } = usePrefs();
  const [view, setView] = useState<'' | 'owner' | 'overdue'>('');
  const list = SHARED_CASES.filter((c) => !view || (view === 'owner' ? c.ownerPending : c.aggregator.status === 'accept_overdue' || c.provider.status === 'accept_overdue'));
  const part = (who: string, p: { task: { ar: string; en: string }; status: keyof typeof PART_STATUS }) => (
    <div className="min-w-0">
      <p className="text-xs font-semibold text-ink-muted">{who}</p>
      <p className="mt-0.5 text-sm text-ink">{l(p.task)}</p>
      <Badge tone={PART_STATUS[p.status].tone} className="mt-1.5">{l(PART_STATUS[p.status].label)}</Badge>
    </div>
  );
  return (
    <div className="space-y-6">
      <section className="card" aria-labelledby="sh-sum">
        <SectionHead id="sh-sum" title={t('ملخص الحالات المشتركة', 'Shared cases summary')} sub={t('بين منصات الوساطة والمزودين', 'Between mediation platforms and providers')} />
        <SharedBoxes />
      </section>
      <Alert tone="info">{t('تُقسَّم الحالة المشتركة إلى جزأين يُعالَجان بالتوازي. تلتزم كل جهة بجزئها، ويمكنها فقط تقديم طلب إعادة إسناد مع ذكر السبب ويراجعه موظف وصل. تجاوز مهلة الاستلام يُصعِّد الجزء تلقائيًا.', 'A shared case is split into two parts handled in parallel. Each entity stays responsible for its part and can only submit a reassignment request with a reason, which WASL staff review. Missing the acceptance deadline auto-escalates the part.')}</Alert>
      <section className="card" aria-labelledby="sh-list">
        <SectionHead id="sh-list" title={t(`الحالات المشتركة (${list.length})`, `Shared cases (${list.length})`)}
          action={(
            <div role="group" aria-label={t('عرض', 'View')} className="flex flex-wrap gap-2">
              {([['', t('الكل', 'All')], ['owner', t('بانتظار تحديد المسؤول', 'Awaiting owner decision')], ['overdue', t('تجاوز مهلة الاستلام', 'Acceptance overdue')]] as const).map(([v, label]) => (
                <button key={v || 'all'} type="button" aria-pressed={view === v} onClick={() => setView(v)}
                  className={cn('min-h-10 rounded-md border px-3 text-sm font-semibold transition-colors', view === v ? 'border-brand-navy bg-brand-navy text-white' : 'border-line bg-surface text-brand-navy hover:bg-sky-50')}>{label}</button>
              ))}
            </div>
          )} />
        <ul className="divide-y divide-line">
          {list.map((c) => (
            <li key={c.id} className="grid gap-4 px-5 py-4 lg:grid-cols-[13rem_1fr_1fr]">
              <div>
                <p className="num font-bold text-brand-navy" dir="ltr" style={{ textAlign: 'start' }}>{c.id}</p>
                <p className="mt-0.5 text-sm text-ink">{l(SHARED_CAUSES[c.cause].label)} · {l(regionLabel(c.iso))}</p>
                <p className="mt-0.5 text-xs text-ink-muted">{t(`مفتوحة منذ ${c.openedH} س`, `Open for ${c.openedH} h`)}</p>
                {c.ownerPending && <Badge tone="critical" className="mt-1.5">{t('بانتظار تحديد المسؤول', 'Awaiting owner decision')}</Badge>}
              </div>
              {part(l(entityName(c.aggregatorId)), c.aggregator)}
              {part(l(entityName(c.providerId)), c.provider)}
            </li>
          ))}
        </ul>
        <p className="border-t border-line px-5 py-3 text-xs text-ink-muted">{l(ANON_NOTE)}</p>
      </section>
    </div>
  );
}

/* ================================================================== 6) التقارير */
export function RegReports() {
  const { t, l, announce } = usePrefs();
  const [kind, setKind] = useState<'' | 'monthly' | 'quarterly'>('');
  const [printing, setPrinting] = useState<RegReport | null>(null);
  const [err, setErr] = useState('');
  const doc = useRef<HTMLDivElement>(null);
  const { actions } = useRegActions();
  const list = REPORTS.filter((r) => !kind || r.kind === kind);

  useEffect(() => {
    if (!printing || !doc.current) return;
    let live = true;
    exportPdf(doc.current, `wasl-${printing.id.toLowerCase()}.pdf`)
      .then(() => announce(t('تم تجهيز ملف التقرير', 'The report file is ready')))
      .catch(() => live && setErr(t('تعذّر إنشاء الملف. حاول مرة أخرى.', 'Could not create the file. Please try again.')))
      .finally(() => live && setPrinting(null));
    return () => { live = false; };
  }, [printing]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-6">
      {err && <Alert tone="critical">{err}</Alert>}
      <section className="card" aria-labelledby="rp-h">
        <SectionHead id="rp-h" title={t('التقارير الدورية', 'Periodic reports')} sub={t('تُولَّد من بيانات مجمّعة ومجهولة الهوية', 'Generated from aggregated, anonymized data')}
          action={(
            <div role="group" aria-label={t('نوع التقرير', 'Report type')} className="flex flex-wrap gap-2">
              {([['', t('الكل', 'All')], ['monthly', t('شهرية', 'Monthly')], ['quarterly', t('ربعية', 'Quarterly')]] as const).map(([v, label]) => (
                <button key={v || 'all'} type="button" aria-pressed={kind === v} onClick={() => setKind(v)}
                  className={cn('min-h-10 rounded-md border px-3 text-sm font-semibold transition-colors', kind === v ? 'border-brand-navy bg-brand-navy text-white' : 'border-line bg-surface text-brand-navy hover:bg-sky-50')}>{label}</button>
              ))}
            </div>
          )} />
        <ul className="divide-y divide-line">
          {list.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
              <FileText className="size-6 shrink-0 text-brand-teal" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-bold text-ink">{l(r.title)} · {l(r.period)}</p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  <Badge tone={r.kind === 'quarterly' ? 'navy' : 'neutral'} className="me-2">{r.kind === 'quarterly' ? t('ربعي', 'Quarterly') : t('شهري', 'Monthly')}</Badge>
                  {t('تاريخ الإصدار:', 'Issued:')} <span className="num" dir="ltr">{dmy(r.issued)}</span>
                </p>
              </div>
              <Button size="sm" variant="outline" loading={printing?.id === r.id} disabled={!!printing} icon={<Download className="size-4" aria-hidden />}
                onClick={() => { setErr(''); setPrinting(r); }} aria-label={t(`تحميل PDF: ${l(r.title)} ${l(r.period)}`, `Download PDF: ${l(r.title)} ${l(r.period)}`)}>
                {t('تحميل PDF', 'Download PDF')}
              </Button>
            </li>
          ))}
        </ul>
      </section>
      {printing && (
        <div aria-hidden className="pointer-events-none fixed top-0 -z-10 w-[1000px] opacity-0" style={{ insetInlineStart: '-12000px' }}>
          <div ref={doc}><ReportDoc report={printing} actions={actions} /></div>
        </div>
      )}
    </div>
  );
}

/** The printable report body (captured to PDF). */
function ReportDoc({ report, actions }: { report: RegReport; actions: RegAction[] }) {
  const { t, l, prefs } = usePrefs();
  const rows = ranking(report.quarter);
  const alerts = ALERTS.slice(0, 5);
  return (
    <div className="space-y-5 bg-white p-8 text-ink">
      <div className="flex items-start justify-between border-b-2 border-brand-navy pb-4">
        <div>
          <p className="text-sm font-semibold text-brand-teal">{t('وصل · لوحة الرقابة والتشغيل', 'WASL · Oversight & operations')}</p>
          <h1 className="mt-1 text-2xl font-bold text-brand-navy">{l(report.title)} · {l(report.period)}</h1>
          <p className="mt-1 text-sm text-ink-muted">{t('تاريخ الإصدار:', 'Issued:')} <span dir="ltr">{dmy(report.issued)}</span></p>
        </div>
        <Badge tone="high">{t('بيانات تجريبية', 'Demo data')}</Badge>
      </div>
      <div className="grid grid-cols-4 gap-3">
        {[[t('حالات نشطة', 'Active cases'), fmtNumber(NATIONAL.activeCases, prefs.lang)], [t('تجاوز مهلة الحل', 'Resolution overdue'), `${NATIONAL.resolutionOverduePct}%`],
          [t('تجاوز مهلة الاستلام', 'Acceptance overdue'), String(NATIONAL.acceptanceOverdue)], [t('طلبات إعادة إسناد', 'Reassignment requests'), String(NATIONAL.reassignmentRequests)]].map(([k, v]) => (
          <div key={k} className="rounded-lg border border-line p-3"><p className="text-xs text-ink-muted">{k}</p><p className="mt-1 text-xl font-bold text-brand-navy" dir="ltr" style={{ textAlign: 'start' }}>{v}</p></div>
        ))}
      </div>
      <div>
        <h2 className="mb-2 font-bold text-brand-navy">{t('ترتيب أداء مقدمي الخدمة ومنصات الوساطة', 'Performance ranking')}</h2>
        <table className="w-full border border-line text-sm">
          <thead className="bg-canvas"><tr>{[t('الترتيب', 'Rank'), t('الجهة', 'Entity'), t('مؤشر الأداء', 'Index'), t('المستوى', 'Level'), t('الالتزام بالمهل', 'Compliance'), t('متوسط زمن الحل', 'Avg time')].map((h) => <th key={h} className="px-3 py-2 text-start">{h}</th>)}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.entity.id} className="border-t border-line">
              <td className="px-3 py-2">{r.rank}</td><td className="px-3 py-2 font-semibold">{l(r.entity.name)}</td><td className="px-3 py-2 font-bold">{r.score}</td>
              <td className="px-3 py-2">{l(PERF_LEVEL[r.level].label)}</td><td className="px-3 py-2" dir="ltr" style={{ textAlign: 'start' }}>{r.metrics.compliance}%</td><td className="px-3 py-2">{t(`${r.metrics.avgH} س`, `${r.metrics.avgH} h`)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <div className="grid grid-cols-2 gap-5">
        <div>
          <h2 className="mb-2 font-bold text-brand-navy">{t('أبرز تنبيهات الرقابة', 'Key oversight alerts')}</h2>
          <ul className="space-y-1.5 text-sm">{alerts.map((a) => <li key={a.id}>• <b>{l(ALERT_KIND[a.kind].label)}:</b> {l(a.text)}</li>)}</ul>
        </div>
        <div>
          <h2 className="mb-2 font-bold text-brand-navy">{t('الإجراءات المتخذة', 'Actions taken')}</h2>
          <ul className="space-y-1.5 text-sm">{actions.slice(0, 5).map((a) => <li key={a.id}>• <b>{l(entityName(a.entityId))}:</b> {l(a.action)} (<span dir="ltr">{dmy(a.date)}</span>)</li>)}</ul>
        </div>
      </div>
      <p className="border-t border-line pt-3 text-xs text-ink-muted">{l(ANON_NOTE)} · {t('طلب إعادة الإسناد يُعد غير مبرر إذا لم يعتمده موظف وصل بعد مراجعة السبب.', 'A reassignment request is unjustified if WASL staff do not approve it after reviewing the reason.')}</p>
    </div>
  );
}
