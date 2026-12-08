/**
 * WASL Intelligence — shared types of the explainable risk engine.
 *
 * Scores are RULE POINTS from transparent factors, not probabilities, and no model was trained or
 * validated. Every forecast is kept apart from DETECTED facts (open incidents, missed deadlines).
 */
import type { L, Region, ServiceType } from '../../types';

export type RiskLevel = 'low' | 'watch' | 'elevated' | 'high';
export type RiskKind = 'escalation' | 'sla' | 'institutional' | 'weather';

/** Where a factor's input came from. */
export type DataSource =
  | 'demo_cases' | 'demo_signals' | 'synthetic_history' | 'synthetic_baselines' | 'provider_mapping'
  /** synthetic infrastructure exposure + resilience profiles of institutional sites */
  | 'synthetic_exposure'
  /** contract terms in the demo data */
  | 'demo_contracts'
  /** editable economic assumptions (illustrative defaults) */
  | 'cost_assumptions'
  /** Open-Meteo forecast fetched live (or its cached copy) */
  | 'live_weather'
  /** deterministic severe-weather scenario for demonstrations — not a real forecast */
  | 'simulated_weather';

export interface RiskFactor {
  id: string;
  label: L;
  points: number;
  source: DataSource;
}

export interface AffectedScope {
  providerIds: string[];
  services: ServiceType[];
  regions: Region[];
  /** organizations (responsible, collaborating or client institutions) */
  orgIds: string[];
  entityIds: string[];
  siteIds: string[];
  /** institutional services (e.g. svc-main-lan) that may be affected next */
  serviceIds: string[];
  caseIds: string[];
}

export interface RiskAssessment {
  id: string;
  kind: RiskKind;
  /** always "forecast": detected facts live in IntelligenceResult.detected */
  status: 'forecast';
  level: RiskLevel;
  points: number;
  maxPoints: number;
  title: L;
  factors: RiskFactor[];
  /** expected risk time window (ISO) */
  window: { from: string; to: string };
  affected: AffectedScope;
  actions: L[];
  /** recommendations addressed to the provider (when they differ from the institution-facing actions) */
  providerActions?: L[];
  sources: DataSource[];
  limitations: L[];
  /** the numbers behind the factors, shown in "how was this calculated" */
  metrics: Record<string, number | string | null>;
  /** detected incident this forecast builds on, if any (the incident itself is not a forecast) */
  relatedIncidentId?: string;
}

export interface DetectedIncident { id: string; providerId: string; service: ServiceType; status: string; detectedAt: string; caseIds: string[]; title: L }

export interface IntelligenceResult {
  generatedAt: string;
  /** which weather data the weather forecasts used ('none' = no weather supplied) */
  weatherMode: 'live' | 'cached' | 'simulated' | 'unavailable' | 'none';
  forecasts: RiskAssessment[];
  /** forecast-based potential exposure + estimated cost of detected disruptions (kept apart) */
  impact?: import('./economics').ImpactReport;
  /** premium features removed from this result by the viewer's entitlements */
  locked?: import('./entitlements').Feature[];
  detected: {
    /** open shared incidents already detected by WASL's existing rules */
    incidents: DetectedIncident[];
    /** open cases already past their deadline (actual breaches, not forecasts) */
    breachedCaseIds: string[];
  };
  /** general notes that apply to every forecast */
  notes: L[];
}

export interface EngineOptions {
  now: number;
  /** institutional ↔ customer-side provider links (defaults to the confirmed links in the demo data) */
  links?: import('../../data/intelligence/providerLinks').ProviderLink[];
  /** normalized weather (live, cached or simulated); omit for no weather analysis */
  weather?: import('./weatherData').WeatherSnapshot;
  /** economic assumptions (defaults to the illustrative defaults) */
  assumptions?: import('../../data/intelligence/costAssumptions').CostAssumptions;
  /** synthetic site exposure profiles (defaults to the demo profiles) */
  profiles?: Record<string, import('../../data/intelligence/siteProfiles').SiteProfile>;
}

export interface Viewer {
  role: 'customer' | 'provider' | 'intermediary' | 'operations' | 'regulator' | 'government';
  orgId?: string;
}
