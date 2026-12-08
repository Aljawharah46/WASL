/**
 * WASL Intelligence — organization-level entitlements (Freemium B2B).
 *
 *   WASL Core (free, always on): case management, smart assistant, Case Passport, routing,
 *     collaboration, existing SLA monitoring and DETECTED incident management.
 *   WASL Intelligence (premium): every forecast, economic impact estimates, weather-driven risk
 *     and preventive recommendations.
 *
 * This only decides what an organization may SEE. There is no payment, billing or subscription
 * screen; the plan table below is demo data that a real subscription service would later replace.
 * Core features can never be switched off by this module.
 */
import type { AppState, PlanRecord, Role } from '../../types';
import type { IntelligenceResult, RiskKind } from './types';

export type Plan = 'core' | 'intelligence';

export const CORE_FEATURES = [
  'case_management', 'smart_assistant', 'case_passport', 'routing', 'collaboration', 'sla_monitoring', 'detected_incidents',
] as const;
export const INTELLIGENCE_FEATURES = [
  'escalation_forecast', 'sla_forecast', 'institutional_risk', 'weather_risk', 'economic_impact', 'preventive_recommendations',
] as const;
export type CoreFeature = (typeof CORE_FEATURES)[number];
export type Feature = (typeof INTELLIGENCE_FEATURES)[number];

/** One organization's plan (same shape as the stored demo record). */
export type Entitlement = PlanRecord;

/**
 * Demo plan table (NOT real subscriptions). WASL's own operations team and the regulator use the
 * platform's internal view and are not subject to customer plans. Organizations not listed are on Core.
 */
export const DEMO_ENTITLEMENTS: Entitlement[] = [
  { orgId: 'gov-hospital', plan: 'intelligence', note: 'Demo: Intelligence enabled for the hospital scenario' },
  { orgId: 'prov-a', plan: 'intelligence', note: 'Demo: institutional provider with Intelligence' },
];

const KIND_FEATURE: Record<RiskKind, Feature> = {
  escalation: 'escalation_forecast', sla: 'sla_forecast', institutional: 'institutional_risk', weather: 'weather_risk',
};

/** Internal platform roles always have the full view. */
const PLATFORM_ROLES: Role[] = ['operations', 'regulator'];

export function planOf(orgId: string | undefined, at: number, table: Entitlement[] = DEMO_ENTITLEMENTS): Plan {
  const e = orgId ? table.find((x) => x.orgId === orgId) : undefined;
  if (!e) return 'core';
  if (e.until && new Date(e.until).getTime() <= at) return 'core';
  return e.plan;
}

export function hasFeature(viewer: { role: Role; orgId?: string }, feature: Feature | CoreFeature, at: number, table?: Entitlement[]) {
  if ((CORE_FEATURES as readonly string[]).includes(feature)) return true;
  if (PLATFORM_ROLES.includes(viewer.role)) return true;
  return planOf(viewer.orgId, at, table) === 'intelligence';
}

/**
 * Remove premium content the viewer is not entitled to. Detected incidents and missed deadlines are
 * Core and are always kept.
 */
export function applyEntitlements(r: IntelligenceResult, viewer: { role: Role; orgId?: string }, table?: Entitlement[]): IntelligenceResult {
  const at = new Date(r.generatedAt).getTime();
  const allowed = (f: Feature) => hasFeature(viewer, f, at, table);
  const locked = INTELLIGENCE_FEATURES.filter((f) => !allowed(f));
  if (!locked.length) return { ...r, locked: [] };
  const recs = allowed('preventive_recommendations');
  return {
    ...r,
    forecasts: r.forecasts.filter((f) => allowed(KIND_FEATURE[f.kind])).map((f) => (recs ? f : { ...f, actions: [] })),
    impact: allowed('economic_impact') ? r.impact : undefined,
    locked,
  };
}

/** The plan table in effect: the stored demo records, or the defaults when none were changed yet. */
export const planTable = (s: AppState): Entitlement[] => s.intelligence?.plans ?? DEMO_ENTITLEMENTS;
