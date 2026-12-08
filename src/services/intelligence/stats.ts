/** Small deterministic statistics helpers for the risk engine (no sampling, no randomness). */
import type { RiskLevel } from './types';

/** Linear-interpolated quantile of a non-empty list (q in 0..1). */
export function quantile(xs: number[], q: number) {
  const a = [...xs].sort((x, y) => x - y);
  if (!a.length) return NaN;
  const pos = (a.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return a[lo] + (a[hi] - a[lo]) * (pos - lo);
}
export const median = (xs: number[]) => quantile(xs, 0.5);

/** Exponentially weighted average, oldest value first. */
export function ewma(xs: number[], alpha = 0.5) {
  let v = xs[0] ?? 0;
  for (let i = 1; i < xs.length; i++) v = alpha * xs[i] + (1 - alpha) * v;
  return v;
}

export const round1 = (n: number) => Math.round(n * 10) / 10;

/** Points → level. Thresholds are shared by every risk kind so levels read the same everywhere. */
export function levelFor(points: number, t: { watch: number; elevated: number; high: number }): RiskLevel {
  return points >= t.high ? 'high' : points >= t.elevated ? 'elevated' : points >= t.watch ? 'watch' : 'low';
}

export const LEVEL_RANK: Record<RiskLevel, number> = { low: 0, watch: 1, elevated: 2, high: 3 };
