/**
 * WASL Intelligence — ECONOMIC IMPACT (scenario estimates from editable assumptions).
 *
 * Hourly loss of a site      = users × cost per user-hour + fixed hourly cost of the site's role
 * Loss of a D-hour disruption = recovery cost
 *                              + hourly loss × time until traffic is on the backup link
 *                              + hourly loss × (1 − backup mitigation) × rest of the D hours
 *   backup ready   → automatic switch-over time
 *   backup partial → manual switch-over time
 *   no / broken backup → no mitigation for the whole D hours
 * "Without backup" = recovery + hourly loss × D (shown for comparison — a scenario difference,
 * never a guaranteed saving).
 *
 * No double counting:
 *   • The loss is per SITE (not per service or per risk): every risk on the same site whose
 *     time windows overlap is merged into ONE exposure episode and counted once.
 *   • The standing 72-hour institutional assessment does not create episodes of its own; it is
 *     attached as context. Only time-bound risks (weather, escalation, SLA) create episodes.
 *   • DETECTED disruptions are costed separately, from their start until now. Potential exposure
 *     only covers time after now; for a site that is already disrupted the episode is a
 *     CONTINUATION (no second recovery cost, no second switch-over).
 */
import type { AppState, GovEntity, GovSite, L } from '../../types';
import { DEFAULT_COST_ASSUMPTIONS, type CostAssumptions } from '../../data/intelligence/costAssumptions';
import { SITE_PROFILES, type SiteProfile } from '../../data/intelligence/siteProfiles';
import { backupReadiness, type BackupReadiness } from './institutional';
import type { RiskAssessment } from './types';

const HOUR = 3_600_000;

/** expected = with the site's CURRENT backup readiness; withWorkingBackup = if a backup link were working; withoutBackup = no backup at all */
export interface ScenarioLoss { hours: number; expected: number; withWorkingBackup: number; withoutBackup: number }
export interface SiteScenarioTable {
  entityId: string; siteId: string; name: L; users: number; hourlyLoss: number;
  backup: BackupReadiness; switchoverMinutes: number | null; scenarios: ScenarioLoss[];
}
export interface ExposureEpisode {
  siteId: string; entityId: string; from: string; to: string;
  /** time-bound forecasts merged into this episode (counted once) */
  riskIds: string[];
  /** standing assessments of the site, shown as context only */
  contextRiskIds: string[];
  /** the site already has a detected disruption: costs continue it (no second recovery / switch-over) */
  continuesDetected: boolean;
  scenarios: ScenarioLoss[];
}
export interface DetectedDisruption {
  siteId: string; entityId: string; caseIds: string[]; since: string; hours: number;
  onBackup: boolean; estimatedCostToDate: number;
}
export interface ImpactReport {
  currency: 'SAR';
  assumptions: CostAssumptions;
  sites: SiteScenarioTable[];
  potential: {
    episodes: ExposureEpisode[];
    /** sum over episodes, for each scenario duration — an upper bound if every flagged site were disrupted */
    totals: ScenarioLoss[];
  };
  /** detected disruptions — facts, costed separately from forecasts */
  detected: { disruptions: DetectedDisruption[]; totalToDate: number };
  limitations: L[];
}

const r0 = (n: number) => Math.round(n);

export function hourlyLoss(site: GovSite, p: SiteProfile, a: CostAssumptions) {
  return site.users * a.costPerUserHour + a.fixedPerHour[p.role];
}

export function switchoverHours(b: BackupReadiness, p: SiteProfile, a: CostAssumptions): number | null {
  if (b === 'none') return null;
  return (p.autoFailover && b === 'ready' ? a.switchoverMinutes.automatic : a.switchoverMinutes.manual) / 60;
}

/** Loss of a D-hour disruption. `continuation`: already disrupted — no recovery cost, `onBackup` tells the current rate. */
export function disruptionLoss(hourly: number, D: number, sw: number | null, a: CostAssumptions, continuation?: { onBackup: boolean }) {
  if (continuation) return r0(hourly * D * (continuation.onBackup ? 1 - a.backupMitigation : 1));
  if (sw === null) return r0(a.recoveryPerIncident + hourly * D);
  const first = Math.min(D, sw);
  return r0(a.recoveryPerIncident + hourly * first + hourly * (1 - a.backupMitigation) * (D - first));
}

const TIME_BOUND = new Set<RiskAssessment['kind']>(['weather', 'escalation', 'sla']);

export function economicImpact(
  s: AppState, now: number, forecasts: RiskAssessment[],
  a: CostAssumptions = DEFAULT_COST_ASSUMPTIONS, profiles: Record<string, SiteProfile> = SITE_PROFILES,
): ImpactReport {
  const sites: SiteScenarioTable[] = [];
  const episodes: ExposureEpisode[] = [];
  const disruptions: DetectedDisruption[] = [];

  for (const e of (s.gov ?? []) as GovEntity[]) {
    for (const site of e.sites) {
      const p = profiles[site.id];
      if (!p) continue;
      const br = backupReadiness(s, site, p);
      const hourly = hourlyLoss(site, p, a);
      const sw = switchoverHours(br.state, p, a);
      // a WORKING backup: automatic switch-over if the site has it, otherwise manual
      const swWorking = (p.autoFailover ? a.switchoverMinutes.automatic : a.switchoverMinutes.manual) / 60;
      sites.push({
        entityId: e.id, siteId: site.id, name: site.name, users: site.users, hourlyLoss: r0(hourly), backup: br.state,
        switchoverMinutes: sw === null ? null : r0(sw * 60),
        scenarios: a.scenarioHours.map((D) => ({ hours: D, expected: disruptionLoss(hourly, D, sw, a), withWorkingBackup: disruptionLoss(hourly, D, swWorking, a), withoutBackup: disruptionLoss(hourly, D, null, a) })),
      });

      // detected: open cases at the site, merged into ONE disruption per site (earliest start)
      const open = s.cases.filter((c) => c.status !== 'resolved' && c.gov?.siteId === site.id);
      let detected: DetectedDisruption | null = null;
      if (open.length) {
        const since = open.map((c) => c.createdAt).sort()[0];
        const hours = Math.max(0, (now - new Date(since).getTime()) / HOUR);
        // on backup only if every open case reports a working backup and the backup itself is not down
        const onBackup = br.state !== 'none' && open.every((c) => c.gov!.backup === 'yes');
        detected = {
          siteId: site.id, entityId: e.id, caseIds: open.map((c) => c.id).sort(), since, hours: Math.round(hours * 10) / 10, onBackup,
          estimatedCostToDate: r0(a.recoveryPerIncident + hourly * hours * (onBackup ? 1 - a.backupMitigation : 1)),
        };
        disruptions.push(detected);
      }

      // potential: merge overlapping time-bound windows of this site (after now only)
      const touching = forecasts.filter((f) => f.affected.siteIds.includes(site.id));
      const context = touching.filter((f) => !TIME_BOUND.has(f.kind)).map((f) => f.id);
      const wins = touching.filter((f) => TIME_BOUND.has(f.kind))
        .map((f) => ({ id: f.id, from: Math.max(new Date(f.window.from).getTime(), now), to: new Date(f.window.to).getTime() }))
        .filter((w) => w.to > w.from)
        .sort((x, y) => x.from - y.from || x.id.localeCompare(y.id));
      const merged: { from: number; to: number; ids: string[] }[] = [];
      for (const w of wins) {
        const last = merged[merged.length - 1];
        if (last && w.from <= last.to) { last.to = Math.max(last.to, w.to); last.ids.push(w.id); }
        else merged.push({ from: w.from, to: w.to, ids: [w.id] });
      }
      for (const m of merged) {
        const continues = !!detected && m.from <= now;
        episodes.push({
          siteId: site.id, entityId: e.id, from: new Date(m.from).toISOString(), to: new Date(m.to).toISOString(),
          riskIds: [...new Set(m.ids)], contextRiskIds: context, continuesDetected: continues,
          scenarios: a.scenarioHours.map((D) => continues
            ? { hours: D, expected: disruptionLoss(hourly, D, sw, a, { onBackup: detected!.onBackup }), withWorkingBackup: disruptionLoss(hourly, D, sw, a, { onBackup: true }), withoutBackup: disruptionLoss(hourly, D, null, a, { onBackup: false }) }
            : { hours: D, expected: disruptionLoss(hourly, D, sw, a), withWorkingBackup: disruptionLoss(hourly, D, swWorking, a), withoutBackup: disruptionLoss(hourly, D, null, a) }),
        });
      }
    }
  }

  const totals = a.scenarioHours.map((D, i) => ({
    hours: D,
    expected: episodes.reduce((t, ep) => t + ep.scenarios[i].expected, 0),
    withWorkingBackup: episodes.reduce((t, ep) => t + ep.scenarios[i].withWorkingBackup, 0),
    withoutBackup: episodes.reduce((t, ep) => t + ep.scenarios[i].withoutBackup, 0),
  }));

  return {
    currency: 'SAR', assumptions: a, sites,
    potential: { episodes, totals },
    detected: { disruptions, totalToDate: disruptions.reduce((t, d) => t + d.estimatedCostToDate, 0) },
    limitations: [
      { ar: 'تقديرات سيناريوهات من افتراضات قابلة للتعديل (القيم الافتراضية توضيحية)، وليست خسائر أو وفورات مضمونة.', en: 'Scenario estimates from editable assumptions (defaults are illustrative), not guaranteed losses or savings.' },
      { ar: 'الإجماليات تفترض تعطل كل موقع مُنبَّه عليه للمدة المحددة — حد أعلى للتخطيط وليس قيمة متوقعة.', en: 'Totals assume every flagged site is disrupted for the given duration — a planning upper bound, not an expected value.' },
      { ar: 'كل موقع يُحتسب مرة واحدة لكل فترة متداخلة مهما تعددت المخاطر.', en: 'Each site is counted once per overlapping period, however many risks apply.' },
      { ar: 'تكلفة الأعطال المكتشفة منفصلة عن التعرض المحتمل، وتغطي من بدايتها حتى الآن فقط.', en: 'Detected disruptions are costed separately from potential exposure, from their start until now only.' },
    ],
  };
}
