/**
 * The ONE set of risk-level names used by every portal (engine texts and UI).
 * Engine levels are unchanged: low < watch < elevated < high. Only their display names live here.
 */
import type { L } from '../../types';
import type { RiskLevel } from './types';

export const LEVEL_NAME: Record<RiskLevel, L> = {
  low: { ar: 'منخفض', en: 'Low' },
  watch: { ar: 'تحت المراقبة', en: 'Watch' },
  elevated: { ar: 'مرتفع', en: 'Elevated' },
  high: { ar: 'مرتفع جدًا', en: 'Very high' },
};
