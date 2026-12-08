/**
 * WASL Intelligence — SYNTHETIC historical stage durations (hours) per organization, used as a prior
 * for SLA breach-risk estimates. The risk engine adds the durations of cases resolved in the live demo
 * data to these samples, so the estimates move as the demo is used.
 *
 *  accept:   case created (or reassigned) → accepted by the responsible organization
 *  process:  processing started → resolved
 *  transfer: reassignment proposed → accepted by the receiving organization
 */
export interface StageSamples { accept: number[]; process: number[]; transfer: number[] }

export const STAGE_SAMPLES: Record<string, StageSamples> = {
  // customer-side providers (demo deadlines: 4 h critical, 24 h high, 72 h normal)
  sahab: { accept: [0.5, 1, 1.5, 2, 2.5, 3, 4, 6], process: [3, 6, 10, 14, 18, 22, 30, 44], transfer: [2, 3, 4, 6] },
  ofoq: { accept: [0.5, 1, 1, 1.5, 2, 3, 4, 5], process: [4, 8, 12, 16, 20, 26, 34, 48], transfer: [2, 3, 5, 8] },
  madar: { accept: [1, 2, 3, 4, 6, 8, 10, 14], process: [8, 14, 20, 28, 36, 48, 60, 80], transfer: [3, 5, 8, 12] },
  nitaq: { accept: [0.5, 1, 1.5, 2, 3, 4, 5, 6], process: [4, 8, 12, 18, 24, 30, 40, 52], transfer: [2, 3, 4, 6] },
  rabet: { accept: [0.5, 1, 1.5, 2, 2, 3, 4, 5], process: [6, 10, 16, 22, 28, 36, 44, 60], transfer: [2, 3, 4, 6] },
  'wasl-ops': { accept: [0.25, 0.5, 0.5, 1, 1, 1.5, 2, 3], process: [1, 2, 3, 4, 6, 8, 10, 12], transfer: [1, 2, 2, 3] },
  // institutional providers (contract SLAs of 4–6 h)
  'prov-a': { accept: [0.3, 0.4, 0.5, 0.5, 0.6, 0.8, 1, 1.2], process: [1.5, 2, 2.4, 2.8, 3, 3.6, 4.4, 5.5], transfer: [1, 1.5, 2, 3] },
  'prov-b': { accept: [0.8, 1, 1.4, 1.5, 1.8, 2, 2.2, 2.8], process: [2.5, 3, 3.5, 4, 5, 6, 8, 10], transfer: [1.5, 2, 3, 4] },
  'prov-c': { accept: [0.2, 0.2, 0.25, 0.3, 0.3, 0.4, 0.5, 0.6], process: [1, 1.3, 1.5, 1.8, 2, 2.2, 2.6, 3], transfer: [1, 1.5, 2, 2.5] },
};

/** Used for an organization without samples (labelled as a generic default in the explanation). */
export const DEFAULT_SAMPLES: StageSamples = { accept: [0.5, 1, 2, 3, 4, 6], process: [4, 8, 14, 20, 30, 44], transfer: [2, 3, 4, 6] };

/**
 * The customer-side samples above mix all priorities. Higher-priority cases are handled faster, so for
 * an individual customer case the synthetic samples are scaled by its priority (synthetic assumption).
 * Institutional samples already describe contract work (4–6 h SLAs) and are not scaled.
 */
export const PRIORITY_SCALE = { critical: 0.25, high: 0.6, normal: 1 } as const;
