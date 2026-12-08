/**
 * Oversight portal — aggregated WASL Intelligence indicators.
 * Calculated live from the DEMO data by the shared engine; kept visibly apart from the static
 * national statistics on the other oversight pages. No customer identities and no institutional
 * financial data are shown (the economic report is deliberately not rendered here).
 */
import { useMemo } from 'react';
import { usePrefs } from '../../app/providers';
import { useIntelligence } from '../../hooks/useIntelligence';
import { Badge } from '../../components/ui';
import { KpiCard, SectionHead } from './RegParts';
import { Attribution, countText, ForecastNote, LevelBadge, NOUNS, RiskItem, SyntheticTag, WeatherIndicator } from '../../components/intelligence/IntelUI';
import { orgName } from '../../services/mock/caseOps';
import { LEVEL_RANK } from '../../services/intelligence/stats';
import { HAZARD_RULES, type Hazard } from '../../services/intelligence/weather';
import { REGIONS, SERVICES } from '../../lib/labels';
import type { RiskAssessment, RiskLevel } from '../../services/intelligence/types';
import type { Region } from '../../types';

const max = (xs: RiskLevel[]) => xs.sort((a, b) => LEVEL_RANK[b] - LEVEL_RANK[a])[0];
const atLeastElevated = (f: RiskAssessment) => LEVEL_RANK[f.level] >= LEVEL_RANK.elevated;

export function RegIntelligence() {
  const { t, l, prefs } = usePrefs();
  const { s, visible, weather, weatherLoading, sim } = useIntelligence();
  const F = visible.forecasts;
  const esc = F.filter((f) => f.kind === 'escalation');
  const sla = F.filter((f) => f.kind === 'sla');
  const wx = F.filter((f) => f.kind === 'weather');

  const providers = useMemo(() => {
    const ids = new Set(F.filter((f) => f.kind !== 'institutional').flatMap((f) => (f.kind === 'sla' ? f.affected.orgIds.slice(0, 1) : f.affected.providerIds)));
    return [...ids].map((id) => {
      const e = esc.filter((f) => f.affected.providerIds.includes(id));
      const sl = sla.filter((f) => f.affected.orgIds[0] === id);
      const w = wx.filter((f) => f.affected.providerIds.includes(id));
      const breached = visible.detected.breachedCaseIds.filter((cid) => s.cases.find((c) => c.id === cid)?.responsibleOrgId === id).length;
      const levels = [...e, ...sl, ...w].map((f) => f.level);
      return { id, esc: e.length ? max(e.map((f) => f.level)) : null, sla: sl.length, slaHigh: sl.filter(atLeastElevated).length, wx: w.length, breached, top: max(levels) };
    }).sort((a, b) => LEVEL_RANK[b.top] - LEVEL_RANK[a.top] || b.sla - a.sla);
  }, [F, s.cases, visible.detected.breachedCaseIds]); // eslint-disable-line

  const regions = useMemo(() => {
    const m = new Map<Region, { esc: RiskLevel[]; sla: number; sites: number }>();
    const get = (r: Region) => m.get(r) ?? (m.set(r, { esc: [], sla: 0, sites: 0 }), m.get(r)!);
    for (const f of esc) for (const r of f.affected.regions) get(r).esc.push(f.level);
    for (const f of sla) for (const r of f.affected.regions) get(r).sla++;
    for (const f of wx) for (const r of f.affected.regions) get(r).sites++;
    return [...m].map(([r, v]) => ({ r, ...v, top: v.esc.length ? max([...v.esc]) : null })).sort((a, b) => (b.top ? LEVEL_RANK[b.top] : 0) - (a.top ? LEVEL_RANK[a.top] : 0) || b.sla - a.sla);
  }, [esc, sla, wx]);

  const hazards = [...new Set(wx.flatMap((f) => String(f.metrics.hazards ?? '').split(',').filter(Boolean)))] as Hazard[];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-line-strong bg-surface px-4 py-3 text-sm">
        <Badge tone="info">{t('محسوب من بيانات العرض', 'Calculated from demo data')}</Badge>
        <span className="text-ink-muted">{t('هذه المؤشرات تُحسب الآن من حالات وبلاغات العرض، وهي منفصلة عن الإحصاءات الوطنية الثابتة في "النظرة العامة".', 'These indicators are calculated now from the demo cases and reports, separately from the static national statistics in "Overview".')}</span>
      </div>

      <section aria-label={t('مؤشرات الرصد الاستباقي', 'Proactive indicators')} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label={t('مقدمو خدمة بمخاطر مرتفعة أو أعلى', 'Providers at elevated risk or above')} value={<span className="num">{providers.filter((p) => LEVEL_RANK[p.top] >= LEVEL_RANK.elevated).length}</span>} note={t(`من ${providers.length} مقدمي خدمة لديهم تقييمات`, `of ${providers.length} providers with assessments`)} />
        <KpiCard label={t('مناطق بتوقع توسّع حادثة', 'Regions with an escalation forecast')} value={<span className="num">{regions.filter((r) => r.top).length}</span>} note={t('مستوى "تحت المراقبة" أو أعلى', 'Watch level or above')} />
        <KpiCard label={t('حالات بخطر تجاوز المهلة', 'Cases at risk of a deadline breach')} tone={sla.some(atLeastElevated) ? 'critical' : 'default'} value={<span className="num">{sla.length}</span>}
          note={t(`توقع — منفصل عن الحالات التي تجاوزت المهلة فعلًا (${visible.detected.breachedCaseIds.length})`, `Forecast — separate from ${visible.detected.breachedCaseIds.length} cases already past the deadline`)} />
        <KpiCard label={t('مواقع مؤسسية معرضة لمخاطر طقس', 'Institutional sites exposed to weather risk')} value={<span className="num">{wx.length}</span>} note={sim ? t('من سيناريو محاكى', 'From a simulated scenario') : t('من توقعات الطقس الحالية', 'From the current weather forecast')} />
      </section>

      <div className="flex flex-wrap items-center gap-2"><WeatherIndicator weather={weather} loading={weatherLoading} /><SyntheticTag /></div>
      <ForecastNote />

      <section className="card" aria-labelledby="ri-prov">
        <SectionHead id="ri-prov" title={t('مقدمو الخدمة المعرضون للمخاطر', 'Providers at risk')} sub={t('أعلى مستوى لكل نوع تقييم — التجاوز الفعلي معروض منفصلًا', 'Highest level per assessment type — actual breaches shown separately')} />
        <div className="relative overflow-x-auto p-5">
          <table className="w-full min-w-[40rem] text-sm">
            <caption className="sr-only">{t('مقدمو الخدمة المعرضون للمخاطر', 'Providers at risk')}</caption>
            <thead><tr className="border-b border-line text-xs text-ink-muted">
              <th scope="col" className="px-3 py-2 text-start font-semibold">{t('مقدم الخدمة', 'Provider')}</th>
              <th scope="col" className="px-3 py-2 text-start font-semibold">{t('توسّع حادثة', 'Incident escalation')}</th>
              <th scope="col" className="px-3 py-2 text-start font-semibold">{t('خطر تجاوز المهلة', 'Deadline-breach risk')}</th>
              <th scope="col" className="px-3 py-2 text-start font-semibold">{t('تعرّض طقس لخدمات متعاقد عليها', 'Weather exposure of contracted services')}</th>
              <th scope="col" className="px-3 py-2 text-start font-semibold">{t('تجاوز فعلي (مكتشف)', 'Actual breaches (detected)')}</th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {providers.map((p) => (
                <tr key={p.id}>
                  <th scope="row" className="px-3 py-2 text-start font-semibold text-navy">{l(orgName(s, p.id))}</th>
                  <td className="px-3 py-2 text-start">{p.esc ? <LevelBadge level={p.esc} /> : '—'}</td>
                  <td className="num px-3 py-2 text-start">{p.sla ? t(`${countText(p.sla, NOUNS.openCase, 'ar')} (${p.slaHigh} بمستوى مرتفع أو أعلى)`, `${countText(p.sla, NOUNS.openCase, 'en')} (${p.slaHigh} elevated or above)`) : '—'}</td>
                  <td className="num px-3 py-2 text-start">{p.wx ? countText(p.wx, NOUNS.site, prefs.lang) : '—'}</td>
                  <td className="num px-3 py-2 text-start">{p.breached || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card" aria-labelledby="ri-reg">
          <SectionHead id="ri-reg" title={t('المناطق المعرضة للمخاطر', 'Regions at risk')} />
          <ul className="divide-y divide-line px-5 pb-3 pt-1 text-sm">
            {regions.map((r) => (
              <li key={r.r} className="flex flex-wrap items-center gap-2 py-2.5">
                <span className="min-w-0 flex-1 font-semibold text-navy">{l(REGIONS[r.r])}</span>
                {r.top && <LevelBadge level={r.top} />}
                {r.sla > 0 && <Badge tone="neutral">{t(`خطر مهلة: ${r.sla}`, `Deadline risks: ${r.sla}`)}</Badge>}
                {r.sites > 0 && <Badge tone="neutral">{t(`مواقع بخطر طقس: ${r.sites}`, `Sites with weather risk: ${r.sites}`)}</Badge>}
              </li>
            ))}
            {!regions.length && <li className="py-3 text-ink-muted">{t('لا توجد مناطق معرضة حاليًا.', 'No regions at risk right now.')}</li>}
          </ul>
        </section>
        <section className="card" aria-labelledby="ri-wx">
          <SectionHead id="ri-wx" title={t('التعرض لمخاطر الطقس', 'Weather-related exposure')} sub={t('مجمّع حسب المستوى — دون بيانات مالية للجهات', 'Aggregated by level — no institutional financial data')} />
          <div className="space-y-3 p-5 text-sm">
            <p className="flex flex-wrap items-center gap-2">
              {(['high', 'elevated', 'watch'] as const).map((lv) => <span key={lv} className="inline-flex items-center gap-1"><LevelBadge level={lv} /><span className="num font-bold">{wx.filter((f) => f.level === lv).length}</span></span>)}
            </p>
            <p className="text-ink-muted">{hazards.length ? t(`المخاطر المرصودة: ${hazards.map((h) => HAZARD_RULES[h].label.ar).join('، ')}`, `Hazards: ${hazards.map((h) => HAZARD_RULES[h].label.en).join(', ')}`) : t('لا توجد نوافذ خطر طقس.', 'No weather hazard windows.')}</p>
            <p className="text-xs text-ink-muted">{t('الطقس عامل خطر وليس دليلًا على انقطاع؛ دون نقطة ضعف مطابقة يبقى المستوى "تحت المراقبة".', 'Weather is a hazard, not evidence of an outage; without a matching vulnerability the level stays at "watch".')}</p>
            <Attribution weather={weather} />
          </div>
        </section>
      </div>

      <section className="card" aria-labelledby="ri-esc">
        <SectionHead id="ri-esc" title={t('مخاطر توسّع الحوادث المشتركة', 'Shared-incident escalation risks')} sub={t('توقعات مرتبطة بحوادث مكتشفة — الحادثة نفسها في "الأعطال المشتركة"', 'Forecasts linked to detected incidents — the incident itself is under "Shared incidents"')} />
        <ul className="space-y-2 p-5">
          {esc.map((f) => <li key={f.id}><RiskItem f={f} s={s} audience="oversight" /></li>)}
          {!esc.length && <li className="text-sm text-ink-muted">{t('لا توجد مخاطر توسّع حاليًا.', 'No escalation risks right now.')}</li>}
        </ul>
        {esc.length > 0 && <p className="border-t border-line px-5 py-3 text-xs text-ink-muted">{t(`الخدمات: ${[...new Set(esc.map((f) => l(SERVICES[f.affected.services[0]])))].join('، ') || '—'}`, `Services: ${[...new Set(esc.map((f) => l(SERVICES[f.affected.services[0]])))].join(', ') || '—'}`)}</p>}
      </section>

      <ul className="list-disc space-y-0.5 ps-5 text-xs text-ink-muted">{visible.notes.map((n, i) => <li key={i}>{l(n)}</li>)}</ul>
    </div>
  );
}
