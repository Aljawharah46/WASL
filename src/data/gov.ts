import type { GovEntity, Organization, User } from '../types';
import { DEMO_PASSWORD } from './orgs';

/**
 * Government portal demo data — ENTIRELY FICTIONAL. No real ministry, hospital, logo or contract.
 * The demo entity is a government hospital with 4 sites; its connectivity is contracted from the
 * (fictional) telecom providers already used by the prototype.
 */
export const GOV_ENTITY_ID = 'gov-hospital';

export const GOV_ENTITIES: GovEntity[] = [
  {
    id: GOV_ENTITY_ID,
    name: { ar: 'مستشفى حكومي تجريبي', en: 'Demo Government Hospital' },
    code: 'GH-1001',
    kind: { ar: 'مستشفى — خدمة صحية', en: 'Hospital — health service' },
    critical: true,
    // three fictional providers — the portal is a neutral single window across all of them
    contracts: [
      { id: 'CT-A-2041', providerId: 'prov-a', slaHours: 4 },
      { id: 'CT-B-1187', providerId: 'prov-b', slaHours: 6 },
      { id: 'CT-C-0932', providerId: 'prov-c', slaHours: 4 },
    ],
    sites: [
      {
        id: 'site-main', name: { ar: 'المبنى الرئيسي', en: 'Main building' }, region: 'riyadh', map: { x: 57, y: 47 }, users: 1200,
        services: [
          { id: 'svc-main-fiber', kind: 'fiber', providerId: 'prov-a', contractId: 'CT-A-2041' },
          { id: 'svc-main-backup', kind: 'backup', providerId: 'prov-b', contractId: 'CT-B-1187' },
          { id: 'svc-main-lan', kind: 'lan', providerId: 'prov-a', contractId: 'CT-A-2041' },
        ],
      },
      {
        id: 'site-er', name: { ar: 'مركز الطوارئ', en: 'Emergency centre' }, region: 'riyadh', map: { x: 62, y: 53 }, users: 350,
        services: [
          { id: 'svc-er-fiber', kind: 'fiber', providerId: 'prov-a', contractId: 'CT-A-2041' },
          { id: 'svc-er-backup', kind: 'backup', providerId: 'prov-b', contractId: 'CT-B-1187' },
        ],
      },
      {
        id: 'site-clinics', name: { ar: 'مركز العيادات الخارجية', en: 'Outpatient clinics centre' }, region: 'jeddah', map: { x: 17, y: 62 }, users: 480,
        services: [
          { id: 'svc-cl-fiber', kind: 'fiber', providerId: 'prov-a', contractId: 'CT-A-2041' },
          { id: 'svc-cl-lan', kind: 'lan', providerId: 'prov-c', contractId: 'CT-C-0932' },
        ],
      },
      {
        id: 'site-dc', name: { ar: 'مركز البيانات', en: 'Data centre' }, region: 'dammam', map: { x: 80, y: 36 }, users: 60,
        services: [
          { id: 'svc-dc-fiber', kind: 'fiber', providerId: 'prov-c', contractId: 'CT-C-0932' },
          { id: 'svc-dc-backup', kind: 'backup', providerId: 'prov-b', contractId: 'CT-B-1187' },
        ],
      },
    ],
  },
];

/**
 * The three FICTIONAL providers of the demo entity — deliberately named only by letter (no real company,
 * brand or logo). They handle government connectivity only, so they never appear in customer flows.
 */
export const GOV_PROVIDER_IDS = ['prov-a', 'prov-b', 'prov-c'] as const;
export const GOV_PROVIDERS: Organization[] = (['أ', 'ب', 'ج'] as const).map((ar, i) => {
  const en = 'ABC'[i];
  return {
    id: GOV_PROVIDER_IDS[i], type: 'provider' as const,
    name: { ar: `مزود (${ar})`, en: `Provider (${en})` }, short: { ar: `مزود (${ar})`, en: `Provider ${en}` },
    handles: ['enterprise'],
    departments: [
      { id: 'network', name: { ar: 'مركز عمليات الشبكة', en: 'Network operations centre' } },
      { id: 'field', name: { ar: 'الفرق الميدانية', en: 'Field teams' } },
    ],
  };
});
export const GOV_PROVIDER_USERS: User[] = [
  { id: 'u-prov-a', role: 'provider', orgId: 'prov-a', name: 'فهد العتيبي', email: 'noc@prov-a.demo', password: DEMO_PASSWORD, title: { ar: 'مهندس مركز عمليات الشبكة', en: 'Network operations engineer' } },
  { id: 'u-prov-b', role: 'provider', orgId: 'prov-b', name: 'ريم الزهراني', email: 'noc@prov-b.demo', password: DEMO_PASSWORD, title: { ar: 'مهندسة مركز عمليات الشبكة', en: 'Network operations engineer' } },
  { id: 'u-prov-c', role: 'provider', orgId: 'prov-c', name: 'ماجد القرني', email: 'noc@prov-c.demo', password: DEMO_PASSWORD, title: { ar: 'مهندس مركز عمليات الشبكة', en: 'Network operations engineer' } },
];

/** The entity as an organization record, so names resolve everywhere (it never owns or handles cases). */
export const GOV_ORGS: Organization[] = GOV_ENTITIES.map((e) => ({
  id: e.id, type: 'government', name: e.name, short: e.name, departments: [], handles: [],
}));

export const GOV_USERS: User[] = [
  {
    id: 'u-gov-it', role: 'government', orgId: GOV_ENTITY_ID, name: 'م. عبدالرحمن الشهري', email: 'it@gov-hospital.demo', password: DEMO_PASSWORD,
    title: { ar: 'فريق تقنية المعلومات', en: 'IT team' }, phoneMasked: '05• ••• 7310',
  },
];

/** Organization sign-in: entity code + employee ID → demo account (prototype only, not real security). */
export const GOV_ACCOUNTS: Record<string, string> = { 'GH-1001|IT-4401': 'it@gov-hospital.demo' };
export const GOV_DEMO = { code: 'GH-1001', employeeId: 'IT-4401' } as const;
