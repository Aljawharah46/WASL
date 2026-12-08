/**
 * WASL Intelligence — EDITABLE economic assumptions for potential-loss scenarios.
 *
 * The defaults are ILLUSTRATIVE round numbers for the demo, not measured costs of any real
 * institution. Each organization is expected to replace them with its own figures. Results computed
 * from them are scenario estimates, never guaranteed losses or savings.
 */
import type { SiteRole } from './siteProfiles';

export interface CostAssumptions {
  currency: 'SAR';
  /** lost productivity per affected user (staff / device) per hour of disruption */
  costPerUserHour: number;
  /** extra operating cost per hour of disruption by site role (diverted patients, manual processes…) */
  fixedPerHour: Record<SiteRole, number>;
  /** one-off cost per disruption (recovery, overtime, reporting) */
  recoveryPerIncident: number;
  /** share of the hourly loss avoided while the site runs on a WORKING backup link (0–1) */
  backupMitigation: number;
  /** minutes until traffic is on the backup link: automatic vs manual switch-over */
  switchoverMinutes: { automatic: number; manual: number };
  /** disruption durations (hours) to calculate scenarios for */
  scenarioHours: number[];
}

export const DEFAULT_COST_ASSUMPTIONS: CostAssumptions = {
  currency: 'SAR',
  costPerUserHour: 40,
  fixedPerHour: { emergency: 15_000, inpatient: 12_000, datacenter: 20_000, outpatient: 5_000 },
  recoveryPerIncident: 5_000,
  backupMitigation: 0.7,
  switchoverMinutes: { automatic: 5, manual: 45 },
  scenarioHours: [1, 4, 8, 24],
};

export const COST_ASSUMPTIONS_STORAGE_KEY = 'wasl.intelligence.costAssumptions.v1';

const num = (v: unknown, min: number, max: number, fallback: number, path: string, errors: string[]) => {
  if (v === undefined) return fallback;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) { errors.push(path); return fallback; }
  return v;
};

/**
 * Validate user edits (from a form or storage). Invalid or missing values keep the default and are
 * reported in `errors`, so a bad edit can never produce NaN or negative losses.
 */
export function normalizeAssumptions(input: unknown, base: CostAssumptions = DEFAULT_COST_ASSUMPTIONS): { assumptions: CostAssumptions; errors: string[] } {
  const errors: string[] = [];
  const o = (input && typeof input === 'object' ? input : {}) as Partial<Record<keyof CostAssumptions, unknown>>;
  const fixedIn = (o.fixedPerHour && typeof o.fixedPerHour === 'object' ? o.fixedPerHour : {}) as Record<string, unknown>;
  const swIn = (o.switchoverMinutes && typeof o.switchoverMinutes === 'object' ? o.switchoverMinutes : {}) as Record<string, unknown>;
  const fixedPerHour = { ...base.fixedPerHour };
  for (const k of Object.keys(fixedPerHour) as SiteRole[]) fixedPerHour[k] = num(fixedIn[k], 0, 10_000_000, base.fixedPerHour[k], `fixedPerHour.${k}`, errors);
  let scenarioHours = base.scenarioHours;
  if (o.scenarioHours !== undefined) {
    const xs = Array.isArray(o.scenarioHours) ? o.scenarioHours : [];
    const ok = xs.filter((x): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0 && x <= 720);
    if (!ok.length || ok.length !== xs.length) errors.push('scenarioHours');
    if (ok.length) scenarioHours = [...new Set(ok)].sort((a, b) => a - b).slice(0, 8);
  }
  return {
    assumptions: {
      currency: 'SAR',
      costPerUserHour: num(o.costPerUserHour, 0, 100_000, base.costPerUserHour, 'costPerUserHour', errors),
      fixedPerHour,
      recoveryPerIncident: num(o.recoveryPerIncident, 0, 100_000_000, base.recoveryPerIncident, 'recoveryPerIncident', errors),
      backupMitigation: num(o.backupMitigation, 0, 1, base.backupMitigation, 'backupMitigation', errors),
      switchoverMinutes: {
        automatic: num(swIn.automatic, 0, 1440, base.switchoverMinutes.automatic, 'switchoverMinutes.automatic', errors),
        manual: num(swIn.manual, 0, 1440, base.switchoverMinutes.manual, 'switchoverMinutes.manual', errors),
      },
      scenarioHours,
    },
    errors,
  };
}

/** Browser persistence for the editable assumptions (separate from the shared demo state). */
export function loadAssumptions(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): CostAssumptions {
  try {
    const raw = storage?.getItem(COST_ASSUMPTIONS_STORAGE_KEY);
    return raw ? normalizeAssumptions(JSON.parse(raw)).assumptions : DEFAULT_COST_ASSUMPTIONS;
  } catch { return DEFAULT_COST_ASSUMPTIONS; }
}
export function saveAssumptions(input: unknown, storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage, base: CostAssumptions = DEFAULT_COST_ASSUMPTIONS) {
  const r = normalizeAssumptions(input, base);
  try { storage?.setItem(COST_ASSUMPTIONS_STORAGE_KEY, JSON.stringify(r.assumptions)); } catch { /* storage full / disabled */ }
  return r;
}
