/**
 * Regulator dashboard (لوحة الرقابة والتشغيل) — FICTIONAL, aggregated and anonymized demo data.
 * National-scale figures only: no customer data. Entity names are placeholders
 * (مزود أ/ب/ج، منصة وساطة س/ص/ع). Core rule: entities never turn a case away — they can only
 * submit a reassignment request with a reason that a WASL staff member reviews.
 */
import type { L } from '../types';

export type EntityKind = 'provider' | 'aggregator';
export interface RegEntity { id: string; kind: EntityKind; name: L }

export const REG_ENTITIES: RegEntity[] = [
  { id: 'prov-a', kind: 'provider', name: { ar: 'مزود (أ)', en: 'Provider (A)' } },
  { id: 'prov-b', kind: 'provider', name: { ar: 'مزود (ب)', en: 'Provider (B)' } },
  { id: 'prov-c', kind: 'provider', name: { ar: 'مزود (ج)', en: 'Provider (C)' } },
  { id: 'agg-s', kind: 'aggregator', name: { ar: 'منصة وساطة (س)', en: 'Mediation platform (X)' } },
  { id: 'agg-y', kind: 'aggregator', name: { ar: 'منصة وساطة (ص)', en: 'Mediation platform (Y)' } },
  { id: 'agg-z', kind: 'aggregator', name: { ar: 'منصة وساطة (ع)', en: 'Mediation platform (Z)' } },
];
export const ENTITY_KIND: Record<EntityKind, L> = {
  provider: { ar: 'مزود خدمة', en: 'Service provider' },
  aggregator: { ar: 'منصة وساطة', en: 'Mediation platform' },
};
export const entityName = (id: string): L => REG_ENTITIES.find((e) => e.id === id)?.name ?? { ar: id, en: id };

/* ------------------------------------------------------------------ regions (13, ISO 3166-2:SA) */
export type IssueId = 'home_outage' | 'mobile' | 'billing' | 'activation';
export const ISSUES: Record<IssueId, L> = {
  home_outage: { ar: 'انقطاع الإنترنت المنزلي', en: 'Home internet outage' },
  mobile: { ar: 'ضعف تغطية الجوال', en: 'Weak mobile coverage' },
  billing: { ar: 'الفوترة والخصومات', en: 'Billing & charges' },
  activation: { ar: 'التفعيل ونقل الرقم', en: 'Activation & number porting' },
};
export const ISSUE_IDS = Object.keys(ISSUES) as IssueId[];

export interface RegRegion {
  iso: string; name: L; active: number; per100k: number; topIssue: IssueId;
  /** share of active cases per issue type */
  shares: Record<IssueId, number>;
  /** label anchor [lon, lat] — the label is placed here instead of the centroid where the shape is irregular */
  label?: [number, number];
}
const sh = (home_outage: number, mobile: number, billing: number, activation: number) => ({ home_outage, mobile, billing, activation });
export const REG_REGIONS: RegRegion[] = [
  { iso: 'SA-01', name: { ar: 'الرياض', en: 'Riyadh' }, active: 4210, per100k: 96, topIssue: 'home_outage', shares: sh(0.44, 0.18, 0.24, 0.14), label: [45.6, 23.2] },
  { iso: 'SA-02', name: { ar: 'مكة المكرمة', en: 'Makkah' }, active: 3020, per100k: 71, topIssue: 'mobile', shares: sh(0.26, 0.38, 0.22, 0.14), label: [41.0, 21.6] },
  { iso: 'SA-04', name: { ar: 'المنطقة الشرقية', en: 'Eastern Province' }, active: 2180, per100k: 64, topIssue: 'billing', shares: sh(0.24, 0.16, 0.42, 0.18), label: [50.6, 22.4] },
  { iso: 'SA-03', name: { ar: 'المدينة المنورة', en: 'Madinah' }, active: 860, per100k: 41, topIssue: 'home_outage', shares: sh(0.40, 0.26, 0.20, 0.14), label: [39.6, 25.2] },
  { iso: 'SA-14', name: { ar: 'عسير', en: 'Asir' }, active: 690, per100k: 42, topIssue: 'mobile', shares: sh(0.22, 0.44, 0.20, 0.14), label: [43.1, 19.2] },
  { iso: 'SA-05', name: { ar: 'القصيم', en: 'Qassim' }, active: 520, per100k: 33, topIssue: 'billing', shares: sh(0.24, 0.20, 0.38, 0.18), label: [43.2, 26.2] },
  { iso: 'SA-07', name: { ar: 'تبوك', en: 'Tabuk' }, active: 240, per100k: 22, topIssue: 'mobile', shares: sh(0.22, 0.42, 0.22, 0.14), label: [36.9, 28.0] },
  { iso: 'SA-09', name: { ar: 'جازان', en: 'Jazan' }, active: 210, per100k: 18, topIssue: 'mobile', shares: sh(0.20, 0.46, 0.20, 0.14) },
  { iso: 'SA-06', name: { ar: 'حائل', en: 'Hail' }, active: 180, per100k: 19, topIssue: 'home_outage', shares: sh(0.38, 0.28, 0.20, 0.14), label: [41.8, 27.4] },
  { iso: 'SA-10', name: { ar: 'نجران', en: 'Najran' }, active: 120, per100k: 16, topIssue: 'mobile', shares: sh(0.22, 0.44, 0.20, 0.14), label: [46.8, 18.4] },
  { iso: 'SA-12', name: { ar: 'الجوف', en: 'Al Jouf' }, active: 110, per100k: 17, topIssue: 'activation', shares: sh(0.24, 0.24, 0.20, 0.32), label: [39.5, 30.0] },
  { iso: 'SA-11', name: { ar: 'الباحة', en: 'Al Baha' }, active: 90, per100k: 15, topIssue: 'billing', shares: sh(0.24, 0.26, 0.36, 0.14) },
  { iso: 'SA-08', name: { ar: 'الحدود الشمالية', en: 'Northern Borders' }, active: 50, per100k: 12, topIssue: 'mobile', shares: sh(0.22, 0.44, 0.20, 0.14), label: [42.6, 30.4] },
];
export const regionByIso = (iso: string) => REG_REGIONS.find((r) => r.iso === iso);

/** Density scale (cases per 100k subscriptions): grey base + four steps of the site palette. */
export const DENSITY_COLORS = ['#F2F4F6', '#DCEEF0', '#A9D3D8', '#278797', '#053350'] as const;
export const densityLevel = (per100k: number) => (per100k >= 80 ? 4 : per100k >= 55 ? 3 : per100k >= 40 ? 2 : per100k >= 30 ? 1 : 0);

/** Concentrations of similar reports (last 24 hours). */
export interface Hotspot { id: string; city: L; iso: string; at: [number, number]; count: number; level: 'critical' | 'high'; issue: IssueId }
export const HOTSPOTS: Hotspot[] = [
  { id: 'ruh', city: { ar: 'الرياض', en: 'Riyadh' }, iso: 'SA-01', at: [46.72, 24.69], count: 1240, level: 'critical', issue: 'home_outage' },
  { id: 'jed', city: { ar: 'جدة', en: 'Jeddah' }, iso: 'SA-02', at: [39.19, 21.54], count: 980, level: 'critical', issue: 'mobile' },
  { id: 'dmm', city: { ar: 'الدمام', en: 'Dammam' }, iso: 'SA-04', at: [50.10, 26.43], count: 610, level: 'high', issue: 'billing' },
  { id: 'abh', city: { ar: 'أبها', en: 'Abha' }, iso: 'SA-14', at: [42.50, 18.22], count: 420, level: 'high', issue: 'mobile' },
  { id: 'med', city: { ar: 'المدينة المنورة', en: 'Madinah' }, iso: 'SA-03', at: [39.61, 24.47], count: 260, level: 'high', issue: 'home_outage' },
];

/** Share of the national case volume handled by each entity (for the map's entity filter). */
export const ENTITY_SHARE: Record<string, number> = { 'prov-a': 0.24, 'prov-b': 0.2, 'prov-c': 0.16, 'agg-s': 0.15, 'agg-y': 0.14, 'agg-z': 0.11 };
export type MapPeriod = '24h' | '7d' | '30d';
export const MAP_PERIODS: Record<MapPeriod, { label: L; factor: number }> = {
  '24h': { label: { ar: 'آخر 24 ساعة', en: 'Last 24 hours' }, factor: 1 },
  '7d': { label: { ar: 'آخر 7 أيام', en: 'Last 7 days' }, factor: 5.2 },
  '30d': { label: { ar: 'آخر 30 يومًا', en: 'Last 30 days' }, factor: 19.5 },
};

/* ------------------------------------------------------------------ national KPIs */
export const NATIONAL = {
  activeCases: 12480,
  linkedEntities: REG_ENTITIES.length,
  resolutionOverduePct: 3.2,
  resolutionOverdueDelta: -1.1,
  acceptanceOverdue: 41,
  reassignmentRequests: 128,
  updatedAt: '2026-12-07',
};

/* ------------------------------------------------------------------ oversight alerts */
export type AlertKind = 'resolution_overdue' | 'resolution_near' | 'acceptance_overdue' | 'spike';
export const ALERT_KIND: Record<AlertKind, { label: L; tone: 'critical' | 'high' }> = {
  resolution_overdue: { label: { ar: 'تجاوز مهلة الحل', en: 'Resolution overdue' }, tone: 'critical' },
  acceptance_overdue: { label: { ar: 'تجاوز مهلة الاستلام', en: 'Acceptance overdue' }, tone: 'critical' },
  spike: { label: { ar: 'ارتفاع غير طبيعي', en: 'Abnormal spike' }, tone: 'high' },
  resolution_near: { label: { ar: 'قرب تجاوز مهلة الحل', en: 'Near resolution deadline' }, tone: 'high' },
};
export interface OversightAlert { id: string; kind: AlertKind; entityId?: string; iso: string; minutesAgo: number; text: L }
export const ALERTS: OversightAlert[] = [
  { id: 'AL-3107', kind: 'resolution_overdue', entityId: 'prov-b', iso: 'SA-02', minutesAgo: 12,
    text: { ar: 'مزود (ب) · 37 حالة تجاوزت مهلة الحل في منطقة مكة المكرمة', en: 'Provider (B) · 37 cases exceeded the resolution deadline in Makkah' } },
  { id: 'AL-3106', kind: 'acceptance_overdue', entityId: 'agg-y', iso: 'SA-01', minutesAgo: 40,
    text: { ar: 'منصة وساطة (ص) لم تستلم 9 حالات مشتركة خلال مهلة الاستلام · صُعّدت تلقائيًا', en: 'Mediation platform (Y) did not accept 9 shared cases within the acceptance deadline · auto-escalated' } },
  { id: 'AL-3105', kind: 'spike', iso: 'SA-01', minutesAgo: 60,
    text: { ar: 'ارتفاع 340% في بلاغات انقطاع الألياف · الرياض (حي النرجس وما حوله)', en: '340% rise in fiber outage reports · Riyadh (Al Narjis and surroundings)' } },
  { id: 'AL-3104', kind: 'resolution_near', entityId: 'prov-a', iso: 'SA-04', minutesAgo: 120,
    text: { ar: 'مزود (أ) · 112 حالة تجاوزت 80% من مهلة الحل', en: 'Provider (A) · 112 cases passed 80% of the resolution deadline' } },
  { id: 'AL-3103', kind: 'acceptance_overdue', entityId: 'prov-a', iso: 'SA-04', minutesAgo: 185,
    text: { ar: 'مزود (أ) · 14 حالة تجاوزت مهلة الاستلام في المنطقة الشرقية · صُعّدت تلقائيًا', en: 'Provider (A) · 14 cases exceeded the acceptance deadline in the Eastern Province · auto-escalated' } },
  { id: 'AL-3102', kind: 'spike', iso: 'SA-14', minutesAgo: 240,
    text: { ar: 'ارتفاع 180% في بلاغات ضعف تغطية الجوال · أبها', en: '180% rise in weak mobile coverage reports · Abha' } },
  { id: 'AL-3101', kind: 'resolution_overdue', entityId: 'agg-z', iso: 'SA-03', minutesAgo: 310,
    text: { ar: 'منصة وساطة (ع) · 11 حالة مشتركة تجاوزت مهلة الحل في المدينة المنورة', en: 'Mediation platform (Z) · 11 shared cases exceeded the resolution deadline in Madinah' } },
  { id: 'AL-3100', kind: 'resolution_near', entityId: 'prov-c', iso: 'SA-02', minutesAgo: 420,
    text: { ar: 'مزود (ج) · 46 حالة تجاوزت 80% من مهلة الحل في جدة', en: 'Provider (C) · 46 cases passed 80% of the resolution deadline in Jeddah' } },
  { id: 'AL-3099', kind: 'acceptance_overdue', entityId: 'agg-y', iso: 'SA-02', minutesAgo: 560,
    text: { ar: 'منصة وساطة (ص) · 6 حالات تجاوزت مهلة الاستلام · صُعّدت تلقائيًا', en: 'Mediation platform (Y) · 6 cases exceeded the acceptance deadline · auto-escalated' } },
  { id: 'AL-3098', kind: 'spike', iso: 'SA-04', minutesAgo: 720,
    text: { ar: 'ارتفاع 120% في بلاغات الخصم المكرر بعد الشراء · الدمام', en: '120% rise in duplicate charge reports after purchase · Dammam' } },
];

/* ------------------------------------------------------------------ shared cases (aggregator + provider) */
export const SHARED_SUMMARY = { active: 2140, coordinationH: 6.4, parallelPct: 83, awaitingOwner: 96 };
export const SHARED_ESCALATIONS_12W = [402, 391, 372, 355, 333, 310, 292, 271, 254, 236, 215, 201];
export const SHARED_CAUSES: { label: L; pct: number }[] = [
  { label: { ar: 'انقطاع بعد الشراء', en: 'Outage after purchase' }, pct: 34 },
  { label: { ar: 'خصم مكرر', en: 'Duplicate charge' }, pct: 27 },
  { label: { ar: 'تفعيل متأخر', en: 'Late activation' }, pct: 19 },
  { label: { ar: 'نقل رقم', en: 'Number porting' }, pct: 12 },
  { label: { ar: 'أخرى', en: 'Other' }, pct: 8 },
];

export type PartStatus = 'done' | 'in_progress' | 'awaiting_accept' | 'accept_overdue' | 'reassign_review';
export const PART_STATUS: Record<PartStatus, { label: L; tone: 'success' | 'teal' | 'neutral' | 'critical' | 'high' }> = {
  done: { label: { ar: 'مكتمل', en: 'Completed' }, tone: 'success' },
  in_progress: { label: { ar: 'قيد المعالجة', en: 'In progress' }, tone: 'teal' },
  awaiting_accept: { label: { ar: 'بانتظار الاستلام', en: 'Awaiting acceptance' }, tone: 'neutral' },
  accept_overdue: { label: { ar: 'تجاوز مهلة الاستلام · صُعّد تلقائيًا', en: 'Acceptance overdue · auto-escalated' }, tone: 'critical' },
  reassign_review: { label: { ar: 'طلب إعادة إسناد · يراجعه موظف وصل', en: 'Reassignment request · WASL staff review' }, tone: 'high' },
};
export interface SharedCase {
  id: string; aggregatorId: string; providerId: string; cause: number; iso: string; openedH: number;
  aggregator: { task: L; status: PartStatus }; provider: { task: L; status: PartStatus }; ownerPending?: boolean;
}
const tk = (ar: string, en: string): L => ({ ar, en });
export const SHARED_CASES: SharedCase[] = [
  { id: 'SH-24817', aggregatorId: 'agg-s', providerId: 'prov-a', cause: 0, iso: 'SA-01', openedH: 3.5,
    aggregator: { task: tk('التحقق من عملية الشراء والتفعيل', 'Verify purchase and activation'), status: 'done' },
    provider: { task: tk('فحص الخط وإعادة الخدمة', 'Check the line and restore service'), status: 'in_progress' } },
  { id: 'SH-24811', aggregatorId: 'agg-y', providerId: 'prov-b', cause: 1, iso: 'SA-02', openedH: 9,
    aggregator: { task: tk('مطابقة عمليات الدفع واسترداد المبلغ المكرر', 'Reconcile payments and refund the duplicate'), status: 'accept_overdue' },
    provider: { task: tk('تأكيد الرسوم المسجلة على الحساب', 'Confirm the charges on the account'), status: 'done' } },
  { id: 'SH-24806', aggregatorId: 'agg-z', providerId: 'prov-c', cause: 2, iso: 'SA-04', openedH: 14,
    aggregator: { task: tk('إرسال طلب التفعيل المتأخر', 'Resend the delayed activation request'), status: 'in_progress' },
    provider: { task: tk('تفعيل الباقة على الشبكة', 'Activate the plan on the network'), status: 'in_progress' } },
  { id: 'SH-24799', aggregatorId: 'agg-s', providerId: 'prov-b', cause: 3, iso: 'SA-01', openedH: 20, ownerPending: true,
    aggregator: { task: tk('تحديد الجهة المسؤولة عن تأخر نقل الرقم', 'Determine who owns the porting delay'), status: 'reassign_review' },
    provider: { task: tk('استكمال نقل الرقم', 'Complete the number port'), status: 'awaiting_accept' } },
  { id: 'SH-24792', aggregatorId: 'agg-y', providerId: 'prov-a', cause: 0, iso: 'SA-03', openedH: 26,
    aggregator: { task: tk('تأكيد نجاح عملية الشراء', 'Confirm the purchase succeeded'), status: 'done' },
    provider: { task: tk('معالجة الانقطاع بعد التفعيل', 'Fix the outage after activation'), status: 'in_progress' } },
  { id: 'SH-24785', aggregatorId: 'agg-z', providerId: 'prov-b', cause: 1, iso: 'SA-02', openedH: 31,
    aggregator: { task: tk('استرداد المبلغ المخصوم مرتين', 'Refund the double charge'), status: 'done' },
    provider: { task: tk('إلغاء الرسوم المكررة', 'Cancel the duplicate fee'), status: 'done' } },
  { id: 'SH-24778', aggregatorId: 'agg-s', providerId: 'prov-c', cause: 2, iso: 'SA-14', openedH: 38, ownerPending: true,
    aggregator: { task: tk('مراجعة سجل الطلب', 'Review the order log'), status: 'in_progress' },
    provider: { task: tk('تفعيل الخدمة', 'Activate the service'), status: 'reassign_review' } },
  { id: 'SH-24770', aggregatorId: 'agg-y', providerId: 'prov-c', cause: 4, iso: 'SA-05', openedH: 44,
    aggregator: { task: tk('التواصل مع العميل بشأن الطلب', 'Contact the customer about the order'), status: 'accept_overdue' },
    provider: { task: tk('فحص حالة الشريحة', 'Check the SIM status'), status: 'in_progress' } },
];

/* ------------------------------------------------------------------ performance ranking */
export interface PerfMetrics { compliance: number; avgH: number; ftr: number; acceptance: number; unjust: number; csat: number }
/** Weights of the composite index (sum = 100). */
export const WEIGHTS: { key: keyof PerfMetrics; w: number; label: L; how: L }[] = [
  { key: 'compliance', w: 30, label: { ar: 'الالتزام بمهل الحل', en: 'Resolution deadline compliance' }, how: { ar: 'نسبة الحالات المحلولة ضمن مهلة الحل', en: 'Share of cases resolved within the resolution deadline' } },
  { key: 'avgH', w: 20, label: { ar: 'متوسط زمن الحل', en: 'Average resolution time' }, how: { ar: 'من الاستلام حتى تأكيد الحل · كل ساعة إضافية تخفض المعيار نقطتين', en: 'From acceptance to confirmed resolution · each extra hour lowers it by 2 points' } },
  { key: 'ftr', w: 20, label: { ar: 'الحل من أول مرة', en: 'First-time resolution' }, how: { ar: 'حالات لم يُعَد فتحها بعد الحل', en: 'Cases not reopened after resolution' } },
  { key: 'csat', w: 15, label: { ar: 'رضا العملاء', en: 'Customer satisfaction' }, how: { ar: 'متوسط تقييم العملاء بعد الحل (من 5)', en: 'Average customer rating after resolution (out of 5)' } },
  { key: 'acceptance', w: 10, label: { ar: 'الاستلام ضمن المهلة', en: 'Accepted within deadline' }, how: { ar: 'الحالات المستلمة قبل انتهاء مهلة الاستلام', en: 'Cases accepted before the acceptance deadline' } },
  { key: 'unjust', w: 5, label: { ar: 'إعادة الإسناد غير المبررة', en: 'Unjustified reassignment' }, how: { ar: 'طلبات إعادة إسناد لم يعتمدها موظف وصل بعد مراجعة السبب', en: 'Reassignment requests WASL staff did not approve after reviewing the reason' } },
];

const clamp = (x: number) => Math.max(0, Math.min(100, x));
/** Each criterion normalized to 0–100, then weighted. */
export function criterionScores(m: PerfMetrics): Record<keyof PerfMetrics, number> {
  return {
    compliance: clamp(m.compliance),
    avgH: clamp(100 - (m.avgH - 1) * 2),
    ftr: clamp(m.ftr),
    csat: clamp(((m.csat - 1) / 4) * 100),
    acceptance: clamp(100 - (100 - m.acceptance) * 6),
    unjust: clamp(100 - m.unjust * 11),
  };
}
export function compositeScore(m: PerfMetrics) {
  const c = criterionScores(m);
  return Math.round(WEIGHTS.reduce((sum, x) => sum + (c[x.key] * x.w) / 100, 0));
}
export type PerfLevel = 'excellent' | 'good' | 'below';
export const perfLevel = (score: number): PerfLevel => (score >= 85 ? 'excellent' : score >= 75 ? 'good' : 'below');
export const PERF_LEVEL: Record<PerfLevel, { label: L; tone: 'success' | 'teal' | 'critical' }> = {
  excellent: { label: { ar: 'متميز', en: 'Excellent' }, tone: 'success' },
  good: { label: { ar: 'جيد', en: 'Good' }, tone: 'teal' },
  below: { label: { ar: 'دون المستهدف', en: 'Below target' }, tone: 'critical' },
};

export const QUARTERS = [
  { id: '2026-Q4', label: { ar: 'الربع الرابع 2026', en: 'Q4 2026' }, updated: '2026-12-07' },
  { id: '2026-Q3', label: { ar: 'الربع الثالث 2026', en: 'Q3 2026' }, updated: '2026-09-30' },
  { id: '2026-Q2', label: { ar: 'الربع الثاني 2026', en: 'Q2 2026' }, updated: '2026-06-30' },
  { id: '2026-Q1', label: { ar: 'الربع الأول 2026', en: 'Q1 2026' }, updated: '2026-03-31' },
] as const;
export type QuarterId = (typeof QUARTERS)[number]['id'];

/** Latest-quarter metrics per entity. */
const Q4: Record<string, PerfMetrics> = {
  'prov-b': { compliance: 94, avgH: 3.2, ftr: 88, acceptance: 99.6, unjust: 2.1, csat: 4.6 },
  'agg-s': { compliance: 90, avgH: 4.1, ftr: 85, acceptance: 99.2, unjust: 3.0, csat: 4.5 },
  'prov-c': { compliance: 89, avgH: 5.1, ftr: 82, acceptance: 99.1, unjust: 3.4, csat: 4.3 },
  'prov-a': { compliance: 81, avgH: 9.5, ftr: 74, acceptance: 98.4, unjust: 4.8, csat: 4.0 },
  'agg-z': { compliance: 79, avgH: 7.8, ftr: 71, acceptance: 97.9, unjust: 5.5, csat: 3.9 },
  'agg-y': { compliance: 67, avgH: 14.2, ftr: 58, acceptance: 93.7, unjust: 9.1, csat: 3.2 },
};
/** Index-point movement per quarter, oldest first: [Q1, Q2, Q3, Q4] (change vs. the previous quarter). */
const TREND: Record<string, number[]> = {
  'prov-b': [1, 2, 1, 3], 'agg-s': [2, 1, 3, 5], 'prov-c': [0, 2, -1, 1.4],
  'prov-a': [1, -1, 0, -2], 'agg-z': [-1, 1, 1, 2], 'agg-y': [-2, -1, -3, -6],
};
/** One index point expressed as a move in every criterion (keeps the history consistent with the formula). */
const UNIT = { compliance: 1, avgH: -0.25, ftr: 1, acceptance: 0.1, unjust: -0.15, csat: 0.04 };
const UNIT_POINTS = 0.3 + 0.2 * 0.5 + 0.2 + 0.15 * 1 + 0.1 * 0.6 + 0.05 * 1.65;
const round1 = (x: number) => Math.round(x * 10) / 10;

function shift(m: PerfMetrics, points: number): PerfMetrics {
  const f = points / UNIT_POINTS;
  return {
    compliance: Math.round(m.compliance + UNIT.compliance * f), avgH: round1(Math.max(1, m.avgH + UNIT.avgH * f)), ftr: Math.round(m.ftr + UNIT.ftr * f),
    acceptance: round1(Math.min(100, m.acceptance + UNIT.acceptance * f)), unjust: round1(Math.max(0, m.unjust + UNIT.unjust * f)), csat: round1(Math.min(5, m.csat + UNIT.csat * f)),
  };
}
/** Deterministic regional variation (no randomness: same filter → same table). */
function regionOffset(iso: string, entityId: string) {
  let h = 0; for (const ch of iso + entityId) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return (h % 9) - 4; // −4 … +4 index points
}
/** quarter index 0 = Q1 … 3 = Q4; −1 = the quarter before Q1 */
function metricsAt(entityId: string, qi: number, iso: string): PerfMetrics {
  const trend = TREND[entityId];
  const back = trend.slice(Math.max(0, qi + 1)).reduce((a, b) => a + b, 0);
  const m = shift(Q4[entityId], -back);
  return iso ? shift(m, regionOffset(iso, entityId)) : m;
}

export interface RankRow { entity: RegEntity; metrics: PerfMetrics; score: number; level: PerfLevel; change: number; rank: number }
export function ranking(quarter: QuarterId, kind: EntityKind | '' = '', iso = ''): RankRow[] {
  const qi = 3 - QUARTERS.findIndex((q) => q.id === quarter);
  return REG_ENTITIES.filter((e) => !kind || e.kind === kind)
    .map((entity) => {
      const metrics = metricsAt(entity.id, qi, iso);
      const prev = metricsAt(entity.id, qi - 1, iso);
      const score = compositeScore(metrics);
      const prevScore = compositeScore(prev);
      return { entity, metrics, score, level: perfLevel(score), change: score - prevScore, rank: 0 };
    })
    .sort((a, b) => b.score - a.score || a.entity.id.localeCompare(b.entity.id))
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

/* ------------------------------------------------------------------ actions taken (seed + stored locally) */
export interface RegAction { id: string; entityId: string; action: L; date: string; alertId?: string }
export const ACTION_TYPES: L[] = [
  { ar: 'إشعار تحسين أداء', en: 'Performance improvement notice' },
  { ar: 'طلب خطة معالجة', en: 'Remediation plan request' },
  { ar: 'متابعة دورية', en: 'Periodic follow-up' },
];
export const SEED_ACTIONS: RegAction[] = [
  { id: 'ACT-1', entityId: 'agg-y', date: '2026-12-02',
    action: { ar: 'إشعار تحسين أداء بسبب تأخر الاستلام وتكرار طلبات إعادة إسناد غير مبررة', en: 'Performance improvement notice for late acceptance and repeated unjustified reassignment requests' } },
  { id: 'ACT-2', entityId: 'prov-a', date: '2026-11-24',
    action: { ar: 'طلب خطة معالجة لتأخر الحل في المنطقة الشرقية', en: 'Remediation plan requested for late resolution in the Eastern Province' } },
  { id: 'ACT-3', entityId: 'agg-z', date: '2026-11-15', action: { ar: 'متابعة دورية', en: 'Periodic follow-up' } },
];

/* ------------------------------------------------------------------ reports */
export interface RegReport { id: string; kind: 'monthly' | 'quarterly'; title: L; period: L; issued: string; quarter: QuarterId }
export const REPORTS: RegReport[] = [
  { id: 'RPT-2026-11', kind: 'monthly', title: { ar: 'التقرير الشهري للرقابة', en: 'Monthly oversight report' }, period: { ar: 'نوفمبر 2026', en: 'November 2026' }, issued: '2026-12-01', quarter: '2026-Q4' },
  { id: 'RPT-2026-10', kind: 'monthly', title: { ar: 'التقرير الشهري للرقابة', en: 'Monthly oversight report' }, period: { ar: 'أكتوبر 2026', en: 'October 2026' }, issued: '2026-11-02', quarter: '2026-Q4' },
  { id: 'RPT-2026-Q3', kind: 'quarterly', title: { ar: 'التقرير الربعي لأداء مقدمي الخدمة', en: 'Quarterly provider performance report' }, period: { ar: 'الربع الثالث 2026', en: 'Q3 2026' }, issued: '2026-10-05', quarter: '2026-Q3' },
  { id: 'RPT-2026-09', kind: 'monthly', title: { ar: 'التقرير الشهري للرقابة', en: 'Monthly oversight report' }, period: { ar: 'سبتمبر 2026', en: 'September 2026' }, issued: '2026-10-01', quarter: '2026-Q3' },
  { id: 'RPT-2026-08', kind: 'monthly', title: { ar: 'التقرير الشهري للرقابة', en: 'Monthly oversight report' }, period: { ar: 'أغسطس 2026', en: 'August 2026' }, issued: '2026-09-01', quarter: '2026-Q3' },
  { id: 'RPT-2026-Q2', kind: 'quarterly', title: { ar: 'التقرير الربعي لأداء مقدمي الخدمة', en: 'Quarterly provider performance report' }, period: { ar: 'الربع الثاني 2026', en: 'Q2 2026' }, issued: '2026-07-06', quarter: '2026-Q2' },
];
