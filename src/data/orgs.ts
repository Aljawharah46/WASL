import type { Organization, User } from '../types';

/**
 * ALL organizations, people and numbers below are FICTIONAL demonstration data.
 * They do not represent real companies, customers or regulators.
 */
export const ORGS: Organization[] = [
  {
    id: 'sahab', type: 'provider',
    name: { ar: 'سحاب للاتصالات', en: 'Sahab Telecom' }, short: { ar: 'سحاب', en: 'Sahab' },
    handles: ['home_internet', 'mobile_network', 'billing'],
    departments: [
      { id: 'network', name: { ar: 'فريق الشبكات', en: 'Network team' } },
      { id: 'field', name: { ar: 'الدعم الفني الميداني', en: 'Field technical support' } },
      { id: 'care', name: { ar: 'خدمة العملاء', en: 'Customer care' } },
      { id: 'billing', name: { ar: 'الفوترة', en: 'Billing' } },
    ],
  },
  {
    id: 'ofoq', type: 'provider',
    name: { ar: 'ضياء موبايل', en: 'Diyaa Mobile' }, short: { ar: 'ضياء', en: 'Diyaa' },
    handles: ['mobile_network', 'billing'],
    departments: [
      { id: 'radio', name: { ar: 'شبكة الراديو والتغطية', en: 'Radio & coverage' } },
      { id: 'care', name: { ar: 'خدمة العملاء', en: 'Customer care' } },
      { id: 'billing', name: { ar: 'الفوترة', en: 'Billing' } },
    ],
  },
  {
    id: 'madar', type: 'provider',
    name: { ar: 'سُرى نت', en: 'Sura Net' }, short: { ar: 'سُرى', en: 'Sura' },
    handles: ['home_internet', 'billing'],
    departments: [
      { id: 'network', name: { ar: 'فريق الشبكات', en: 'Network team' } },
      { id: 'care', name: { ar: 'خدمة العملاء', en: 'Customer care' } },
      { id: 'billing', name: { ar: 'الفوترة', en: 'Billing' } },
    ],
  },
  {
    id: 'nitaq', type: 'provider',
    name: { ar: 'ركيزة للبنية التحتية', en: 'Rakeezah Infrastructure' }, short: { ar: 'ركيزة', en: 'Rakeezah' },
    handles: ['home_internet'],
    departments: [
      { id: 'backbone', name: { ar: 'مركز عمليات الشبكة الرئيسية', en: 'Backbone operations centre' } },
      { id: 'fiber', name: { ar: 'صيانة الألياف', en: 'Fiber maintenance' } },
    ],
  },
  {
    id: 'rabet', type: 'intermediary',
    name: { ar: 'منصة رابط للوساطة', en: 'Rabet Mediation Platform' }, short: { ar: 'رابط', en: 'Rabet' },
    handles: ['other', 'billing', 'home_internet', 'mobile_network'],
    departments: [
      { id: 'mediation', name: { ar: 'مكتب الوساطة', en: 'Mediation desk' } },
      { id: 'followup', name: { ar: 'المتابعة', en: 'Follow-up' } },
    ],
  },
  {
    // WASL's own operations team: holds temporary review responsibility, never resolves customer issues itself
    id: 'wasl-ops', type: 'operations',
    name: { ar: 'فريق عمليات وصل', en: 'WASL Operations' }, short: { ar: 'عمليات وصل', en: 'WASL Ops' },
    handles: [],
    departments: [{ id: 'routing', name: { ar: 'مراجعة الاختصاص', en: 'Routing review' } }],
  },
  {
    id: 'regulator', type: 'regulator',
    name: { ar: 'الجهة التنظيمية (عرض توضيحي)', en: 'Regulatory Authority (demo)' }, short: { ar: 'الجهة المنظمة', en: 'Regulator' },
    handles: [],
    departments: [{ id: 'compliance', name: { ar: 'مراقبة الالتزام', en: 'Compliance monitoring' } }],
  },
];

/** Demo password shared by all demonstration accounts. Prototype only — not secure. */
export const DEMO_PASSWORD = 'demo1234';

export const USERS: User[] = [
  {
    id: 'u-noura', role: 'customer', name: 'نورة القحطاني', email: 'customer@wasl.demo', password: DEMO_PASSWORD,
    phoneMasked: '05• ••• 4821', region: 'riyadh',
    // fictional demo identity — always shown masked
    fullName: 'نورة عبدالله القحطاني', phone: '0551234821', nationalId: '1012345652',
    services: [
      { type: 'home_internet', providerId: 'sahab', label: { ar: 'ألياف منزلية 200 ميجا — سحاب للاتصالات', en: 'Home fiber 200 Mbps — Sahab Telecom' } },
      { type: 'mobile_network', providerId: 'ofoq', label: { ar: 'باقة جوال مفوترة — ضياء موبايل', en: 'Postpaid mobile — Diyaa Mobile' } },
    ],
  },
  { id: 'u-khalid', role: 'provider', orgId: 'sahab', name: 'خالد المطيري', email: 'ops@sahab.demo', password: DEMO_PASSWORD, title: { ar: 'مشرف عمليات الدعم', en: 'Support operations supervisor' } },
  { id: 'u-layan', role: 'provider', orgId: 'nitaq', name: 'ليان الشهري', email: 'noc@nitaq.demo', password: DEMO_PASSWORD, title: { ar: 'مهندسة مركز عمليات الشبكة', en: 'Network operations engineer' } },
  { id: 'u-majed', role: 'provider', orgId: 'ofoq', name: 'ماجد العنزي', email: 'care@ofoq.demo', password: DEMO_PASSWORD, title: { ar: 'قائد فريق خدمة العملاء', en: 'Customer care lead' } },
  { id: 'u-sultan', role: 'provider', orgId: 'madar', name: 'سلطان الغامدي', email: 'care@madar.demo', password: DEMO_PASSWORD, title: { ar: 'أخصائي حالات العملاء', en: 'Customer case specialist' } },
  { id: 'u-abdullah', role: 'intermediary', orgId: 'rabet', name: 'عبدالله الدوسري', email: 'agent@rabet.demo', password: DEMO_PASSWORD, title: { ar: 'أخصائي وساطة', en: 'Mediation specialist' } },
  { id: 'u-rayan', role: 'operations', orgId: 'wasl-ops', name: 'ريان الحربي', email: 'ops@wasl.demo', password: DEMO_PASSWORD, title: { ar: 'أخصائي عمليات التوجيه', en: 'Routing operations specialist' } },
  { id: 'u-hind', role: 'regulator', orgId: 'regulator', name: 'م. هند السبيعي', email: 'supervisor@regulator.demo', password: DEMO_PASSWORD, title: { ar: 'مراقبة الالتزام', en: 'Compliance monitoring' } },
  // other fictional customers referenced by seeded cases (no login needed)
  { id: 'c-fahad', role: 'customer', name: 'فهد الزهراني', email: 'fahad@example.test', password: DEMO_PASSWORD, region: 'riyadh' },
  { id: 'c-reem', role: 'customer', name: 'ريم الحارثي', email: 'reem@example.test', password: DEMO_PASSWORD, region: 'jeddah' },
  { id: 'c-omar', role: 'customer', name: 'عمر الشمري', email: 'omar@example.test', password: DEMO_PASSWORD, region: 'dammam' },
  { id: 'c-amal', role: 'customer', name: 'أمل باوزير', email: 'amal@example.test', password: DEMO_PASSWORD, region: 'makkah' },
  { id: 'c-yousef', role: 'customer', name: 'يوسف العمري', email: 'yousef@example.test', password: DEMO_PASSWORD, region: 'madinah' },
  { id: 'c-sara', role: 'customer', name: 'سارة المالكي', email: 'sara@example.test', password: DEMO_PASSWORD, region: 'jeddah' },
  { id: 'c-turki', role: 'customer', name: 'تركي السهلي', email: 'turki@example.test', password: DEMO_PASSWORD, region: 'riyadh' },
];

export const DEMO_ACCOUNTS = {
  customer: 'customer@wasl.demo',
  provider: 'ops@sahab.demo',
  infrastructure: 'noc@nitaq.demo',
  intermediary: 'agent@rabet.demo',
  operations: 'ops@wasl.demo',
  regulator: 'supervisor@regulator.demo',
} as const;

/** Organizations that can own or collaborate on customer cases (excludes WASL operations and the regulator). */
export const isCaseOrg = (o: { type: string }) => o.type === 'provider' || o.type === 'intermediary';
