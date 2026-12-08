/**
 * WASL Intelligence — incident ESCALATION FORECASTING (rule-based, explainable).
 *
 * For each provider + service, every region is compared with its own synthetic hourly history:
 *   observed (6 h)  = synthetic background for those hours + live demo signals and cases
 *   baseline (6 h)  = median of the SAME 6 hours (same weekday, same time) in the 4 previous weeks
 *   ratio           = observed / baseline
 *   growth          = last 3 h vs the 3 h before (all regions together)
 *   projection 6 h  = range from the smoothed hourly rate (EWMA) — a trend continuation, not a prediction
 * Points from ratio, growth, regional spread, severity, critical institutions and an already-detected
 * incident give the level. Scores are NOT probabilities.
 */
import type { AppState, CaseRecord, L, Region, ServiceType } from '../../types';
import { REGIONS, SERVICES } from '../../lib/labels';
import { SERIES, historyCount, hourIndex, type SeriesSpec } from '../../data/intelligence/history';
import { PROVIDER_LINKS, confirmedLinks, type ProviderLink } from '../../data/intelligence/providerLinks';
import { ewma, levelFor, median, round1 } from './stats';
import type { DataSource, RiskAssessment, RiskFactor } from './types';

const HOUR = 3_600_000;
const WINDOW_H = 6;
const WEEKS = 4;
export const ESCALATION_THRESHOLDS = { watch: 3, elevated: 5, high: 7 } as const;
export const ESCALATION_MAX_POINTS = 11;
/** a region is "elevated" from this ratio upwards (with enough volume) */
export const ELEVATED_RATIO = 1.8;

const OUTAGE_SYMPTOMS = new Set(['full_outage', 'intermittent', 'degraded']);

interface RegionStat {
  spec: SeriesSpec;
  hourly: number[];      // observed per hour, oldest first (6 values)
  live: number;          // live demo counts in the window
  liveFull: number;      // of which full outages
  observed: number;
  baseline: number;
  ratio: number;
  elevated: boolean;
}

const caseRegion = (s: AppState, c: CaseRecord): Region | undefined => {
  if (c.summary.region) return c.summary.region;
  const site = c.gov ? s.gov.find((e) => e.id === c.gov!.entityId)?.sites.find((x) => x.id === c.gov!.siteId) : undefined;
  return site?.region;
};

/** Live demo counts per hour bucket for one series (signals: their report count; cases: 1 each). */
function liveBuckets(s: AppState, spec: SeriesSpec, firstHour: number, now: number) {
  const counts = Array(WINDOW_H).fill(0) as number[];
  let full = 0;
  const add = (atIso: string, n: number, isFull: boolean) => {
    const t = new Date(atIso).getTime();
    if (t > now || t <= now - WINDOW_H * HOUR) return;
    const i = hourIndex(t) - firstHour;
    if (i < 0 || i >= WINDOW_H) return;
    counts[i] += n;
    if (isFull) full += n;
  };
  for (const g of s.signals) {
    if (g.providerId === spec.providerId && g.service === spec.service && g.region === spec.region) add(g.at, g.reports, g.symptom === 'full_outage');
  }
  for (const c of s.cases) {
    if (c.summary.providerId !== spec.providerId || c.summary.service !== spec.service || caseRegion(s, c) !== spec.region) continue;
    if (!c.gov && !OUTAGE_SYMPTOMS.has(c.summary.symptom ?? '')) continue;
    add(c.createdAt, 1, c.summary.symptom === 'full_outage');
  }
  return { counts, full };
}

export function regionStat(s: AppState, spec: SeriesSpec, now: number): RegionStat {
  const anchor = new Date(s.seededAt).getTime();
  const lastHour = hourIndex(now);
  const firstHour = lastHour - WINDOW_H + 1;
  const { counts, full } = liveBuckets(s, spec, firstHour, now);
  const hourly = counts.map((n, i) => n + historyCount(spec, firstHour + i, anchor));
  const weeks = Array.from({ length: WEEKS }, (_, k) => {
    let n = 0;
    for (let i = 0; i < WINDOW_H; i++) n += historyCount(spec, firstHour + i - 168 * (k + 1), anchor);
    return n;
  });
  const baseline = Math.max(median(weeks), spec.minBaseline6h);
  const observed = hourly.reduce((a, b) => a + b, 0);
  const ratio = observed / baseline;
  const live = counts.reduce((a, b) => a + b, 0);
  return { spec, hourly, live, liveFull: full, observed, baseline, ratio, elevated: ratio >= ELEVATED_RATIO && observed >= spec.minVolume6h };
}

const fmt = (n: number) => n.toLocaleString('en');

export function escalationForecasts(s: AppState, now: number, links: ProviderLink[] = PROVIDER_LINKS): RiskAssessment[] {
  const groups = new Map<string, SeriesSpec[]>();
  for (const spec of SERIES) {
    const k = `${spec.providerId}|${spec.service}`;
    groups.set(k, [...(groups.get(k) ?? []), spec]);
  }
  const linkMap = confirmedLinks(links);
  const out: RiskAssessment[] = [];

  for (const [key, specs] of groups) {
    const [providerId, service] = key.split('|') as [string, ServiceType];
    const stats = specs.map((spec) => regionStat(s, spec, now));
    const elevated = stats.filter((r) => r.elevated).sort((a, b) => b.ratio - a.ratio);
    if (!elevated.length) continue; // nothing unusual: no forecast at all

    const factors: RiskFactor[] = [];
    const sources = new Set<DataSource>(['synthetic_history']);
    const top = elevated[0];
    const regionName = (r: RegionStat) => REGIONS[r.spec.region];

    // 1. volume against the region's own history
    const rPts = top.ratio >= 5 ? 3 : top.ratio >= 3 ? 2 : 1;
    factors.push({ id: 'ratio', points: rPts, source: top.live ? (service === 'enterprise' ? 'demo_cases' : 'demo_signals') : 'synthetic_history', label: {
      ar: `البلاغات في ${regionName(top).ar} خلال آخر 6 ساعات: ${fmt(top.observed)} مقابل ${fmt(round1(top.baseline))} في المعتاد (${round1(top.ratio)}×)`,
      en: `Reports in ${regionName(top).en} in the last 6 h: ${fmt(top.observed)} vs ${fmt(round1(top.baseline))} usually (${round1(top.ratio)}×)`,
    } });
    if (top.live) sources.add(service === 'enterprise' ? 'demo_cases' : 'demo_signals');

    // 2. growth over the window (all regions of this provider + service)
    const last3 = stats.reduce((a, r) => a + r.hourly[3] + r.hourly[4] + r.hourly[5], 0);
    const prev3 = stats.reduce((a, r) => a + r.hourly[0] + r.hourly[1] + r.hourly[2], 0);
    const growth = (last3 + 1) / (prev3 + 1);
    const enough = last3 >= specs[0].minVolume6h / 2;
    const gPts = !enough ? 0 : growth >= 1.5 ? 2 : growth >= 1.2 ? 1 : 0;
    if (gPts) factors.push({ id: 'growth', points: gPts, source: 'demo_signals', label: {
      ar: `تسارع: آخر 3 ساعات ${fmt(last3)} بلاغًا مقابل ${fmt(prev3)} في الثلاث التي قبلها (${round1(growth)}×)`,
      en: `Accelerating: ${fmt(last3)} reports in the last 3 h vs ${fmt(prev3)} in the 3 h before (${round1(growth)}×)`,
    } });

    // 3. geographic spread
    const sPts = elevated.length >= 3 ? 2 : elevated.length === 2 ? 1 : 0;
    if (sPts) factors.push({ id: 'spread', points: sPts, source: 'demo_signals', label: {
      ar: `ارتفاع متزامن في ${elevated.length} مناطق: ${elevated.map((r) => regionName(r).ar).join('، ')}`,
      en: `Simultaneous rise in ${elevated.length} regions: ${elevated.map((r) => regionName(r).en).join(', ')}`,
    } });

    // 4. severity of live reports
    const live = elevated.reduce((a, r) => a + r.live, 0);
    const fullShare = live ? elevated.reduce((a, r) => a + r.liveFull, 0) / live : 0;
    if (live && fullShare >= 0.5) factors.push({ id: 'severity', points: 1, source: 'demo_signals', label: {
      ar: `${Math.round(fullShare * 100)}٪ من البلاغات الحية انقطاع كامل`, en: `${Math.round(fullShare * 100)}% of live reports are full outages`,
    } });

    // 5. critical institutions (directly, or through a CONFIRMED provider link only)
    const instProvider = service === 'enterprise' ? providerId : linkMap.get(providerId);
    const openInst = instProvider ? s.cases.filter((c) => c.gov && c.status !== 'resolved' && c.summary.providerId === instProvider) : [];
    const instSites = instProvider ? s.gov.flatMap((e) => e.sites.flatMap((site) => site.services.filter((v) => v.providerId === instProvider).map((v) => ({ e, site, v })))) : [];
    if (openInst.some((c) => c.gov!.critical)) {
      if (service !== 'enterprise') sources.add('provider_mapping');
      factors.push({ id: 'critical', points: 2, source: service === 'enterprise' ? 'demo_cases' : 'provider_mapping', label: {
        ar: `حالات مفتوحة لدى جهات تقدم خدمات حرجة (${openInst.filter((c) => c.gov!.critical).length})`,
        en: `Open cases at organizations providing critical services (${openInst.filter((c) => c.gov!.critical).length})`,
      } });
    } else if (service !== 'enterprise' && instProvider && instSites.length) {
      factors.push({ id: 'linked', points: 1, source: 'provider_mapping', label: {
        ar: `المزود نفسه (ربط مؤكد) يخدم ${new Set(instSites.map((x) => x.site.id)).size} مواقع مؤسسية`,
        en: `The same provider (confirmed link) serves ${new Set(instSites.map((x) => x.site.id)).size} institutional sites`,
      } });
      sources.add('provider_mapping');
    }
    if (openInst.length) sources.add('demo_cases');

    // 6. an incident already detected for this provider + service
    const incident = s.incidents.find((i) => i.status !== 'resolved' && i.providerId === providerId && i.service === service);
    if (incident) factors.push({ id: 'incident', points: 1, source: 'demo_cases', label: {
      ar: `توجد حادثة مرصودة بالفعل (${incident.id}) — هذا توقع لاحتمال توسّعها وليس الحادثة نفسها`,
      en: `An incident is already detected (${incident.id}) — this forecasts its possible growth, not the incident itself`,
    } });

    const points = factors.reduce((a, f) => a + f.points, 0);
    const level = levelFor(points, ESCALATION_THRESHOLDS);
    if (level === 'low') continue;

    // 6-hour trend continuation range (not a probability)
    const rate = ewma(stats.reduce((acc, r) => acc.map((v, i) => v + r.hourly[i]), Array(WINDOW_H).fill(0) as number[]));
    const base = stats.reduce((a, r) => a + r.baseline, 0) / WINDOW_H;
    const projLow = Math.round(WINDOW_H * Math.max(base, rate * 0.5));
    const projHigh = Math.round(WINDOW_H * Math.max(rate, base) * Math.min(Math.max(growth, 1), 2));

    // institutional services of this provider with no open case yet = what may be hit next
    const hitSites = new Set(openInst.map((c) => c.gov!.serviceId));
    const nextServices = instSites.filter((x) => !hitSites.has(x.v.id));

    const actions: L[] = [];
    if (top.ratio >= 3) actions.push({ ar: 'تجهيز فريق الحوادث وإعداد رسالة إبلاغ استباقية للعملاء في المناطق المتأثرة', en: 'Prepare the incident team and a proactive notice for customers in the affected regions' });
    if (elevated.length >= 2) actions.push({ ar: 'فحص المسارات والمكونات المشتركة بين المناطق المتأثرة', en: 'Check routes and components shared by the affected regions' });
    if (incident) actions.push({ ar: `ربط البلاغات الجديدة بالحادثة ${incident.id} بدل معالجتها منفردة`, en: `Link new reports to incident ${incident.id} instead of handling them one by one` });
    if (openInst.some((c) => c.gov!.critical)) actions.push({ ar: 'التواصل مع الجهات الحرجة للتأكد من جاهزية الخطوط الاحتياطية', en: 'Contact critical organizations to confirm their backup lines are ready' });
    if (nextServices.length) actions.push({
      ar: `فحص خدمات المزود في المواقع التي لم تُبلغ بعد (${nextServices.length} خدمة)`,
      en: `Check the provider's services at sites that have not reported yet (${nextServices.length} services)`,
    });
    if (gPts) actions.push({ ar: 'زيادة المناوبة ومراجعة البلاغات كل ساعة خلال الساعات الست القادمة', en: 'Increase on-call staff and review reports hourly for the next 6 hours' });

    const svcName = SERVICES[service];
    out.push({
      id: `esc:${providerId}:${service}`,
      kind: 'escalation', status: 'forecast', level, points, maxPoints: ESCALATION_MAX_POINTS,
      title: { ar: `خطر توسّع الأعطال — ${svcName.ar}`, en: `Escalation risk — ${svcName.en}` },
      factors,
      window: { from: new Date(now).toISOString(), to: new Date(now + WINDOW_H * HOUR).toISOString() },
      affected: {
        providerIds: [providerId, ...(instProvider && instProvider !== providerId ? [instProvider] : [])],
        services: [service],
        regions: elevated.map((r) => r.spec.region),
        orgIds: [providerId],
        entityIds: [...new Set([...openInst.map((c) => c.gov!.entityId), ...instSites.map((x) => x.e.id)])],
        siteIds: [...new Set([...openInst.map((c) => c.gov!.siteId), ...nextServices.map((x) => x.site.id)])],
        serviceIds: nextServices.map((x) => x.v.id),
        caseIds: openInst.map((c) => c.id),
      },
      actions,
      sources: [...sources],
      limitations: [
        { ar: 'النقاط مؤشر قائم على قواعد شفافة وليست احتمالًا معايَرًا لحدوث العطل.', en: 'Points are a transparent rule-based indicator, not a calibrated probability of an outage.' },
        { ar: 'السجل التاريخي افتراضي لأغراض العرض؛ النطاق المتوقع استمرار للاتجاه الحالي فقط.', en: 'The history is synthetic demo data; the projected range only continues the current trend.' },
        { ar: 'البلاغات تعكس سلوك الإبلاغ، والموقع على مستوى المدينة فقط.', en: 'Reports reflect reporting behaviour, and location is city-level only.' },
      ],
      metrics: {
        topRegion: top.spec.region, observed6h: top.observed, baseline6h: round1(top.baseline), ratio: round1(top.ratio),
        growth: round1(growth), elevatedRegions: elevated.length, projectedLow6h: projLow, projectedHigh6h: projHigh,
        unit: top.spec.unit,
      },
      relatedIncidentId: incident?.id,
    });
  }
  return out;
}

