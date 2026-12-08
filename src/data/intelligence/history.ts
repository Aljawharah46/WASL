/**
 * WASL Intelligence — SYNTHETIC hourly complaint history (hackathon demo data, not real measurements).
 *
 * Every series is a deterministic function of the hour: a daily profile (Riyadh local time), a weekday
 * factor and a small hash-based variation. The same hour always yields the same count, on every device
 * and every reload — there is no Math.random. A few labelled past incidents are added BEFORE the demo
 * anchor (state.seededAt) so the history is not perfectly flat.
 *
 * This stream stands for complaints arriving through channels the demo does not model (call centres,
 * apps, social media). Live demo signals and cases are added ON TOP of it by the risk engine.
 */
import type { Region, ServiceType } from '../../types';

export interface SeriesSpec {
  /** providerId|service|region */
  key: string;
  providerId: string;
  service: ServiceType;
  region: Region;
  /** what one count means: reports from other channels, or institutional cases */
  unit: 'reports' | 'cases';
  /** average count per hour at a profile factor of 1 */
  basePerHour: number;
  /** smallest 6-hour baseline used for ratios (keeps very quiet series from producing huge ratios) */
  minBaseline6h: number;
  /** fewest observed counts in 6 h before a rise may count as "significant" */
  minVolume6h: number;
}

const s = (providerId: string, service: ServiceType, region: Region, basePerHour: number, unit: SeriesSpec['unit'] = 'reports'): SeriesSpec => ({
  key: `${providerId}|${service}|${region}`, providerId, service, region, unit, basePerHour,
  minBaseline6h: unit === 'cases' ? 0.5 : 6,
  minVolume6h: unit === 'cases' ? 2 : 12,
});

/** Outage-type services only: billing and "other" complaints do not signal network incidents. */
export const SERIES: SeriesSpec[] = [
  // customer-side providers (complaints from other channels)
  s('sahab', 'home_internet', 'riyadh', 14), s('sahab', 'home_internet', 'jeddah', 10), s('sahab', 'home_internet', 'dammam', 6),
  s('sahab', 'home_internet', 'makkah', 6), s('sahab', 'home_internet', 'madinah', 3),
  s('ofoq', 'mobile_network', 'riyadh', 8), s('ofoq', 'mobile_network', 'jeddah', 7), s('ofoq', 'mobile_network', 'makkah', 5), s('ofoq', 'mobile_network', 'dammam', 4),
  s('madar', 'home_internet', 'riyadh', 5), s('madar', 'home_internet', 'jeddah', 4), s('madar', 'home_internet', 'dammam', 3),
  // institutional providers (cases raised by organizations; the demo entity is in Riyadh)
  s('prov-a', 'enterprise', 'riyadh', 0.03, 'cases'), s('prov-b', 'enterprise', 'riyadh', 0.025, 'cases'), s('prov-c', 'enterprise', 'riyadh', 0.02, 'cases'),
];
export const seriesKey = (providerId: string, service: ServiceType, region: Region) => `${providerId}|${service}|${region}`;

/** Share of the average hourly volume by local hour (Riyadh, UTC+3): quiet nights, evening peak. */
const DAY_PROFILE = [0.35, 0.25, 0.2, 0.2, 0.25, 0.4, 0.6, 0.85, 1.05, 1.15, 1.2, 1.2, 1.15, 1.1, 1.1, 1.15, 1.25, 1.35, 1.5, 1.6, 1.55, 1.35, 0.95, 0.6];
/** Sunday … Saturday (local). Friday and Saturday slightly lower for institutional sites, higher for homes. */
const WEEKDAY_HOME = [1, 1, 1, 1, 1.05, 1.15, 1.1];
const WEEKDAY_ORG = [1.1, 1.05, 1.05, 1, 1, 0.55, 0.6];

/** Labelled synthetic past incidents (hours BEFORE the demo anchor). */
export const PAST_EVENTS: { key: string; startHBefore: number; durationH: number; factor: number; label: string }[] = [
  { key: 'sahab|home_internet|jeddah', startHBefore: 9 * 24 + 6, durationH: 5, factor: 4, label: 'synthetic: past outage, Jeddah' },
  { key: 'ofoq|mobile_network|riyadh', startHBefore: 15 * 24 + 3, durationH: 8, factor: 3, label: 'synthetic: past coverage degradation, Riyadh' },
  { key: 'madar|home_internet|dammam', startHBefore: 20 * 24 + 10, durationH: 4, factor: 3.5, label: 'synthetic: past outage, Dammam' },
];

const HOUR = 3_600_000;
export const hourIndex = (ms: number) => Math.floor(ms / HOUR);

/** Deterministic value in [0, 1) from a string and an hour index (FNV-1a style hash). */
export function unitHash(key: string, hour: number) {
  let h = 2166136261 ^ hour;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/**
 * Synthetic count for one series in the hour starting at `hour` (hour index since epoch).
 * Integer counts: the expected value is rounded up or down deterministically (hash-based), so quiet
 * series still produce occasional single reports while their long-run average stays correct.
 */
export function historyCount(spec: SeriesSpec, hour: number, anchorMs: number) {
  const local = new Date((hour * HOUR) + 3 * HOUR); // Riyadh is UTC+3 all year
  const weekday = (spec.service === 'enterprise' ? WEEKDAY_ORG : WEEKDAY_HOME)[local.getUTCDay()];
  let expected = spec.basePerHour * DAY_PROFILE[local.getUTCHours()] * weekday * (0.85 + 0.3 * unitHash(spec.key, hour));
  const anchorHour = hourIndex(anchorMs);
  for (const ev of PAST_EVENTS) {
    if (ev.key !== spec.key) continue;
    const start = anchorHour - ev.startHBefore;
    if (hour >= start && hour < start + ev.durationH) expected *= ev.factor;
  }
  return Math.floor(expected + unitHash(`${spec.key}#r`, hour));
}

/** Sum of the synthetic counts over `hours` whole hours ending just before `endHour` (exclusive). */
export function historyWindow(spec: SeriesSpec, endHour: number, hours: number, anchorMs: number) {
  let n = 0;
  for (let h = endHour - hours; h < endHour; h++) n += historyCount(spec, h, anchorMs);
  return n;
}
