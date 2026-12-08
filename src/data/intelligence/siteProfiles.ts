/**
 * WASL Intelligence — SYNTHETIC infrastructure exposure and resilience profiles of the demo
 * institution's sites. Fictional values for demonstration: they are not surveys of real buildings
 * or networks. The site list, services, providers and contracts themselves come from the existing
 * demo data (src/data/gov.ts) and are not changed here.
 */
import type { L } from '../../types';

export type SiteRole = 'emergency' | 'inpatient' | 'outpatient' | 'datacenter';

export interface SiteProfile {
  siteId: string;
  role: SiteRole;
  /** 1 = life-safety / whole-institution dependency, 2 = important, 3 = supporting */
  tier: 1 | 2 | 3;
  /** how the primary fiber reaches the site */
  fiberRoute: 'underground' | 'mixed' | 'aerial';
  /** number of physically separate fiber entry points */
  fiberEntries: 1 | 2;
  /** street-level cabinets / handholes on the primary route */
  outdoorCabinets: number;
  /** low-lying area where rainwater collects (synthetic) */
  floodProne: 'low' | 'medium' | 'high';
  /** rooftop antennas / microwave or wireless backup equipment */
  rooftopEquipment: boolean;
  /** cooling margin of the communications room */
  coolingMargin: 'good' | 'limited';
  /** generator / UPS autonomy for network equipment, hours */
  powerBackupHours: number;
  /** automatic failover from primary to backup link */
  autoFailover: boolean;
  /** days since the backup link was last tested (null = never) */
  backupTestedDaysAgo: number | null;
  note: L;
}

export const SITE_PROFILES: Record<string, SiteProfile> = {
  'site-main': {
    siteId: 'site-main', role: 'inpatient', tier: 1, fiberRoute: 'mixed', fiberEntries: 1, outdoorCabinets: 3, floodProne: 'medium',
    rooftopEquipment: true, coolingMargin: 'good', powerBackupHours: 8, autoFailover: false, backupTestedDaysAgo: 120,
    note: { ar: 'مدخل ألياف واحد، والتحويل إلى الخط الاحتياطي يدوي', en: 'Single fiber entry; switching to the backup link is manual' },
  },
  'site-er': {
    siteId: 'site-er', role: 'emergency', tier: 1, fiberRoute: 'underground', fiberEntries: 2, outdoorCabinets: 2, floodProne: 'high',
    rooftopEquipment: true, coolingMargin: 'limited', powerBackupHours: 24, autoFailover: true, backupTestedDaysAgo: 30,
    note: { ar: 'مدخلان للألياف وتحويل تلقائي، لكن الموقع في منطقة منخفضة', en: 'Two fiber entries and automatic failover, but the site is low-lying' },
  },
  'site-clinics': {
    siteId: 'site-clinics', role: 'outpatient', tier: 2, fiberRoute: 'aerial', fiberEntries: 1, outdoorCabinets: 4, floodProne: 'low',
    rooftopEquipment: false, coolingMargin: 'limited', powerBackupHours: 2, autoFailover: false, backupTestedDaysAgo: null,
    note: { ar: 'جزء من مسار الألياف هوائي ولا يوجد خط احتياطي', en: 'Part of the fiber route is aerial and there is no backup link' },
  },
  'site-dc': {
    siteId: 'site-dc', role: 'datacenter', tier: 1, fiberRoute: 'underground', fiberEntries: 2, outdoorCabinets: 1, floodProne: 'low',
    rooftopEquipment: false, coolingMargin: 'good', powerBackupHours: 48, autoFailover: true, backupTestedDaysAgo: 14,
    note: { ar: 'مساران مستقلان وتحويل تلقائي واختبار حديث للخط الاحتياطي', en: 'Two separate routes, automatic failover and a recent backup test' },
  },
};

export const SITE_ROLE_LABEL: Record<SiteRole, L> = {
  emergency: { ar: 'طوارئ', en: 'Emergency' },
  inpatient: { ar: 'تنويم وخدمات رئيسية', en: 'Inpatient and core services' },
  outpatient: { ar: 'عيادات خارجية', en: 'Outpatient clinics' },
  datacenter: { ar: 'مركز بيانات', en: 'Data centre' },
};
