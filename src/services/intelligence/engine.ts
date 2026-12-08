/**
 * WASL Intelligence — shared risk engine.
 *
 * assessRisk() is a pure function of (state, now, provider links, weather snapshot, assumptions,
 * site profiles): the same inputs always give the same output (no Math.random, no hidden clock,
 * no network — weather is fetched separately and passed in). It returns
 *   forecasts — explainable rule-point assessments: escalation, SLA breach, weather, institutional
 *   impact    — forecast-based potential exposure and, separately, the cost of detected disruptions
 *   detected  — facts WASL already knows: open shared incidents and missed deadlines
 * Forecasts and detected facts are never mixed.
 */
import type { AppState, L } from '../../types';
import { PROVIDER_LINKS } from '../../data/intelligence/providerLinks';
import { DEFAULT_COST_ASSUMPTIONS } from '../../data/intelligence/costAssumptions';
import { SITE_PROFILES } from '../../data/intelligence/siteProfiles';
import { escalationForecasts } from './escalation';
import { slaForecasts } from './sla';
import { weatherForecasts } from './weather';
import { institutionalForecasts } from './institutional';
import { economicImpact } from './economics';
import { LEVEL_RANK } from './stats';
import { applyEntitlements, type Entitlement } from './entitlements';
import type { EngineOptions, IntelligenceResult, RiskAssessment, Viewer } from './types';

export const GENERAL_NOTES: L[] = [
  { ar: 'هذه تقديرات قاعدية قابلة للتفسير وليست نموذج تعلّم آلي مدرّبًا أو معتمدًا.', en: 'These are explainable rule-based estimates, not a trained or validated machine-learning model.' },
  { ar: 'مستوى الخطر يُحسب من نقاط عوامل معلنة، ولا يمثّل احتمالًا معايَرًا.', en: 'Risk levels come from points of stated factors and are not calibrated probabilities.' },
  { ar: 'التوقعات منفصلة عن الحوادث المكتشفة والمهل المتجاوزة فعليًا.', en: 'Forecasts are kept separate from detected incidents and deadlines actually missed.' },
  { ar: 'السجل التاريخي ومدد المراحل وملفات تعرّض المواقع في هذا النموذج الأولي افتراضية لأغراض العرض.', en: 'Historical volumes, stage durations and site exposure profiles in this prototype are synthetic, for demonstration.' },
  { ar: 'الطقس عامل خطر وليس دليلًا على انقطاع، والتقديرات الاقتصادية سيناريوهات وليست وفورات مضمونة.', en: 'Weather is a hazard, not evidence of an outage; economic figures are scenarios, not guaranteed savings.' },
];

const byRisk = (a: RiskAssessment, b: RiskAssessment) =>
  LEVEL_RANK[b.level] - LEVEL_RANK[a.level] || b.points - a.points || a.id.localeCompare(b.id);

export function assessRisk(s: AppState, opts: EngineOptions): IntelligenceResult {
  const { now } = opts;
  const links = opts.links ?? PROVIDER_LINKS;
  const profiles = opts.profiles ?? SITE_PROFILES;
  const timeBound = [
    ...escalationForecasts(s, now, links),
    ...slaForecasts(s, now),
    ...(opts.weather ? weatherForecasts(s, opts.weather, now, profiles) : []),
  ];
  const forecasts = [...timeBound, ...institutionalForecasts(s, now, timeBound, profiles)].sort(byRisk);
  const impact = economicImpact(s, now, forecasts, opts.assumptions ?? DEFAULT_COST_ASSUMPTIONS, profiles);
  const incidents = s.incidents
    .filter((i) => i.status !== 'resolved')
    .map((i) => ({ id: i.id, providerId: i.providerId, service: i.service, status: i.status, detectedAt: i.detectedAt, caseIds: [...i.caseIds], title: i.title }))
    .sort((a, b) => a.id.localeCompare(b.id));
  const breachedCaseIds = s.cases
    .filter((c) => c.status !== 'resolved' && (c.overdue || new Date(c.deadline).getTime() <= now))
    .map((c) => c.id)
    .sort();
  return {
    generatedAt: new Date(now).toISOString(), weatherMode: opts.weather ? opts.weather.source : 'none',
    forecasts, impact, detected: { incidents, breachedCaseIds }, notes: GENERAL_NOTES,
  };
}

/**
 * What one viewer may see. Customers see no internal forecasts; providers see only what involves
 * their organization (not the institution's economic figures); client institutions only what
 * touches their entity; WASL staff and the regulator see everything.
 */
export function forViewer(result: IntelligenceResult, viewer: Viewer, s: AppState): IntelligenceResult {
  const { role, orgId } = viewer;
  if (role === 'operations' || role === 'intermediary' || role === 'regulator') return result;
  if (role === 'customer' || !orgId) return { ...result, forecasts: [], impact: undefined, detected: { incidents: [], breachedCaseIds: [] } };
  const caseOrg = new Map(s.cases.map((c) => [c.id, c] as const));
  if (role === 'provider') {
    return {
      ...result,
      // institutional assessments describe the client's own premises and backup arrangements: not shown to providers
      forecasts: result.forecasts.filter((f) => f.kind !== 'institutional' && (f.affected.orgIds.includes(orgId) || f.affected.providerIds.includes(orgId))),
      impact: undefined,
      detected: {
        incidents: result.detected.incidents.filter((i) => i.providerId === orgId),
        breachedCaseIds: result.detected.breachedCaseIds.filter((id) => caseOrg.get(id)?.responsibleOrgId === orgId),
      },
    };
  }
  // government / client institution
  const im = result.impact;
  return {
    ...result,
    forecasts: result.forecasts.filter((f) => f.affected.entityIds.includes(orgId)),
    impact: im && {
      ...im,
      sites: im.sites.filter((x) => x.entityId === orgId),
      potential: (() => {
        const episodes = im.potential.episodes.filter((x) => x.entityId === orgId);
        return { episodes, totals: im.assumptions.scenarioHours.map((hours, i) => ({ hours, expected: episodes.reduce((t, e) => t + e.scenarios[i].expected, 0), withWorkingBackup: episodes.reduce((t, e) => t + e.scenarios[i].withWorkingBackup, 0), withoutBackup: episodes.reduce((t, e) => t + e.scenarios[i].withoutBackup, 0) })) };
      })(),
      detected: (() => {
        const disruptions = im.detected.disruptions.filter((x) => x.entityId === orgId);
        return { disruptions, totalToDate: disruptions.reduce((t, d) => t + d.estimatedCostToDate, 0) };
      })(),
    },
    detected: {
      incidents: result.detected.incidents.filter((i) => i.caseIds.some((id) => caseOrg.get(id)?.gov?.entityId === orgId)),
      breachedCaseIds: result.detected.breachedCaseIds.filter((id) => caseOrg.get(id)?.gov?.entityId === orgId),
    },
  };
}

/** Role scope first, then the organization's plan (Core keeps detected facts; Intelligence adds the rest). */
export function visibleTo(result: IntelligenceResult, viewer: Viewer, s: AppState, table?: Entitlement[]): IntelligenceResult {
  return applyEntitlements(forViewer(result, viewer, s), viewer, table);
}

export type { IntelligenceResult, RiskAssessment, Viewer } from './types';
