import type { CaseStatus, GovServiceKind, L, Priority, Region, ServiceType, TaskStatus } from '../types';

export const REGIONS: Record<Region, L> = {
  riyadh: { ar: 'الرياض', en: 'Riyadh' },
  jeddah: { ar: 'جدة', en: 'Jeddah' },
  dammam: { ar: 'الدمام', en: 'Dammam' },
  makkah: { ar: 'مكة المكرمة', en: 'Makkah' },
  madinah: { ar: 'المدينة المنورة', en: 'Madinah' },
  other: { ar: 'منطقة أخرى', en: 'Other region' },
};

export const SERVICES: Record<ServiceType, L> = {
  home_internet: { ar: 'الإنترنت المنزلي', en: 'Home internet' },
  mobile_network: { ar: 'شبكة الجوال', en: 'Mobile network' },
  billing: { ar: 'الفواتير والرسوم', en: 'Billing & charges' },
  other: { ar: 'خدمة أخرى', en: 'Other service' },
  enterprise: { ar: 'اتصال المؤسسات والجهات', en: 'Enterprise connectivity' },
};

/** Services an individual customer can choose (government connectivity is raised from the government portal). */
export const CUSTOMER_SERVICES = (Object.keys(SERVICES) as ServiceType[]).filter((k) => k !== 'enterprise');

export const GOV_SERVICES: Record<GovServiceKind, L> = {
  fiber: { ar: 'ألياف', en: 'Fiber' },
  backup: { ar: 'خط احتياطي', en: 'Backup line' },
  lan: { ar: 'شبكة داخلية', en: 'Internal network' },
};

export const PRIORITIES: Record<Priority, L> = {
  normal: { ar: 'اعتيادية', en: 'Normal' },
  high: { ar: 'مرتفعة', en: 'High' },
  critical: { ar: 'حرجة', en: 'Critical' },
};

export const STATUSES: Record<CaseStatus, L> = {
  submitted: { ar: 'بانتظار استلام الجهة', en: 'Awaiting organization' },
  accepted: { ar: 'تم الاستلام', en: 'Accepted' },
  in_progress: { ar: 'قيد المعالجة', en: 'In progress' },
  resolved: { ar: 'تم الحل', en: 'Resolved' },
};

export const TASK_STATUSES: Record<TaskStatus, L> = {
  open: { ar: 'جديدة', en: 'Open' },
  in_progress: { ar: 'قيد التنفيذ', en: 'In progress' },
  done: { ar: 'مكتملة', en: 'Completed' },
};

export const SYMPTOMS: Record<string, L> = {
  full_outage: { ar: 'انقطاع تام', en: 'Complete outage' },
  intermittent: { ar: 'انقطاع متقطع', en: 'Intermittent' },
  degraded: { ar: 'بطء أو ضعف', en: 'Degraded / slow' },
  billing: { ar: 'اعتراض على رسوم', en: 'Charge dispute' },
  other: { ar: 'أخرى', en: 'Other' },
};

/** "ساعتين" / "3 ساعات" / "12 ساعة" — Arabic hour count with the right noun form. */
export const arHours = (h: number) => (h === 1 ? 'ساعة واحدة' : h === 2 ? 'ساعتين' : h >= 3 && h <= 10 ? `${h} ساعات` : `${h} ساعة`);
