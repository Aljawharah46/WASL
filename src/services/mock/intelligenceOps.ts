/**
 * WASL Intelligence — demo subscription switch and preventive coordination (prototype).
 *
 * Plans: activation is SIMULATED (no payment, billing or pricing). Only a member of the organization
 * can change its own plan. Core features are never affected.
 *
 * Preventive coordination: an institution asks a CONTRACTED provider to verify something before a
 * forecast risk window. This is deliberately separate from cases: it never creates a case, outage,
 * incident or SLA clock, and nothing is marked as done until the provider reports it in its own words.
 *   sent → acknowledged → reviewing → action_reported → closed (by the institution)
 */
import type { AppState, CoordinationAsk, CoordinationRequest, CoordinationStatus, IntelligenceState, L, PlanRecord, User } from '../../types';
import { DEMO_ENTITLEMENTS, hasFeature, planTable } from '../intelligence/entitlements';
import type { RiskAssessment } from '../intelligence/types';
import { notify, orgName, WaslError } from './caseOps';

type Actor = Pick<User, 'id' | 'name' | 'role' | 'orgId'>;
const err = (ar: string, en: string) => new WaslError({ ar, en });
const nowIso = (at?: string) => at ?? new Date().toISOString();

export function intel(s: AppState): IntelligenceState {
  s.intelligence ??= { coordination: [], coordSeq: 1001, weatherSimulation: null };
  return s.intelligence;
}

/* ------------------------------------------------------------------ plans */
/** Simulated activation / deactivation of WASL Intelligence for the actor's OWN organization. */
export function setDemoPlan(s: AppState, a: Actor, plan: 'core' | 'intelligence', at?: string) {
  if (!a.orgId || !['government', 'provider', 'intermediary'].includes(a.role)) throw err('لا يمكن تغيير الاشتراك لهذا الحساب', 'This account cannot change a subscription');
  const st = intel(s);
  const table: PlanRecord[] = structuredClone(st.plans ?? DEMO_ENTITLEMENTS);
  const rec: PlanRecord = { orgId: a.orgId, plan, changedAt: nowIso(at), changedBy: a.name, simulated: true,
    note: plan === 'intelligence' ? 'Simulated demo activation — no payment' : 'Simulated demo deactivation' };
  const i = table.findIndex((x) => x.orgId === a.orgId);
  if (i >= 0) table[i] = rec; else table.push(rec);
  st.plans = table;
}

/* ----------------------------------------------------- weather simulation */
export function setWeatherSimulation(s: AppState, a: Actor, on: boolean, at?: string) {
  if (!['government', 'operations', 'regulator'].includes(a.role)) throw err('لا تملك صلاحية تشغيل المحاكاة', 'You cannot switch the simulation');
  const t = nowIso(at);
  intel(s).weatherSimulation = on ? { anchor: new Date(Math.floor(new Date(t).getTime() / 3_600_000) * 3_600_000).toISOString(), by: a.name } : null;
}

/* --------------------------------------------------- preventive coordination */
export const ASKS: Record<CoordinationAsk, L> = {
  verify_route: { ar: 'التحقق من سلامة مسار الألياف المغذّي للموقع', en: 'Verify the fiber route feeding the site' },
  standby_team: { ar: 'تجهيز فريق ميداني قريب خلال نافذة الخطر', en: 'Have a field team on standby during the risk window' },
  test_backup: { ar: 'التنسيق لاختبار الخط الاحتياطي قبل النافذة', en: 'Coordinate a backup-link test before the window' },
  check_cabinets: { ar: 'فحص الكبائن الخارجية وغرف التفتيش', en: 'Inspect street cabinets and handholes' },
  other: { ar: 'طلب آخر (موضح في الملاحظة)', en: 'Other (see the note)' },
};

export interface NewCoordination { riskId: string; siteId: string; providerId: string; asks: CoordinationAsk[]; note: string }

/** Institution → contracted provider. `risk` must be the current forecast the request is based on. */
export function requestCoordination(s: AppState, a: Actor, input: NewCoordination, risk: RiskAssessment | undefined, at?: string): CoordinationRequest {
  if (a.role !== 'government' || !a.orgId) throw err('الطلبات الوقائية تُرسل من حساب الجهة فقط', 'Preventive requests are sent from the institution’s account only');
  const entity = (s.gov ?? []).find((e) => e.id === a.orgId);
  const site = entity?.sites.find((x) => x.id === input.siteId);
  if (!entity || !site) throw err('الموقع غير موجود لدى الجهة', 'The site does not belong to this institution');
  if (!hasFeature({ role: a.role, orgId: a.orgId }, 'preventive_recommendations', new Date(nowIso(at)).getTime(), planTable(s)))
    throw err('الطلبات الوقائية جزء من وصل إنتليجنس', 'Preventive requests are part of WASL Intelligence');
  // only a provider with a contracted service at THIS site — never an unrelated or merely similar-named provider
  const services = site.services.filter((v) => v.providerId === input.providerId && entity.contracts.some((c) => c.id === v.contractId && c.providerId === input.providerId));
  if (!services.length) throw err('هذا المزود غير متعاقد معه لهذا الموقع', 'This provider has no contract for this site');
  if (!risk || risk.status !== 'forecast' || !risk.affected.siteIds.includes(site.id)) throw err('لم يعد هذا التوقع قائمًا لهذا الموقع', 'This forecast no longer applies to the site');
  if (!input.asks.length) throw err('اختر طلبًا واحدًا على الأقل', 'Choose at least one request');
  const st = intel(s);
  if (st.coordination.some((r) => r.risk.id === risk.id && r.providerId === input.providerId && r.status !== 'closed'))
    throw err('يوجد طلب مفتوح لهذا المزود عن نفس الخطر', 'There is already an open request to this provider for the same risk');
  const t = nowIso(at);
  const req: CoordinationRequest = {
    id: `PCR-${st.coordSeq++}`,
    entityId: entity.id, siteId: site.id, serviceIds: services.map((v) => v.id), providerId: input.providerId,
    risk: { id: risk.id, kind: risk.kind, level: risk.level, title: risk.title, window: { ...risk.window }, factors: risk.factors.filter((f) => f.points > 0).map((f) => f.label),
      weatherSource: typeof risk.metrics.weatherSource === 'string' ? risk.metrics.weatherSource : undefined },
    asks: [...new Set(input.asks)], note: input.note.trim().slice(0, 600),
    createdAt: t, createdBy: { userId: a.id, name: a.name }, status: 'sent',
    history: [{ at: t, status: 'sent', by: a.name, orgId: entity.id }],
  };
  st.coordination.push(req);
  notify(s, { recipient: input.providerId, tone: 'info', at: t,
    title: { ar: `طلب تحقق وقائي ${req.id}`, en: `Preventive verification request ${req.id}` },
    body: { ar: `${entity.name.ar} — ${site.name.ar}: طلب تحقق قبل نافذة خطر متوقعة (ليس بلاغ عطل)`, en: `${entity.name.en} — ${site.name.en}: verification requested before a forecast risk window (not an outage report)` } });
  return req;
}

const NEXT: Record<CoordinationStatus, CoordinationStatus[]> = {
  sent: ['acknowledged'], acknowledged: ['reviewing'], reviewing: ['action_reported'], action_reported: ['closed'], closed: [],
};

function find(s: AppState, id: string) {
  const r = intel(s).coordination.find((x) => x.id === id);
  if (!r) throw err('الطلب غير موجود', 'Request not found');
  return r;
}
function move(r: CoordinationRequest, to: CoordinationStatus, a: Actor, at?: string, note?: string) {
  if (!NEXT[r.status].includes(to)) throw err('لا يمكن تنفيذ هذه الخطوة الآن', 'This step is not possible now');
  const t = nowIso(at);
  r.status = to;
  r.history.push({ at: t, status: to, by: a.name, orgId: a.orgId!, note });
  return t;
}
const assertProvider = (r: CoordinationRequest, a: Actor) => {
  if (!['provider', 'intermediary'].includes(a.role) || a.orgId !== r.providerId) throw err('هذا الطلب موجّه لمزود آخر', 'This request is addressed to another provider');
};

export function acknowledgeCoordination(s: AppState, id: string, a: Actor, at?: string) {
  const r = find(s, id); assertProvider(r, a);
  const t = move(r, 'acknowledged', a, at);
  notify(s, { recipient: r.createdBy.userId, tone: 'info', at: t, title: { ar: `تم استلام الطلب ${r.id}`, en: `Request ${r.id} acknowledged` },
    body: { ar: `${orgName(s, r.providerId).ar} استلم طلب التحقق الوقائي`, en: `${orgName(s, r.providerId).en} acknowledged the preventive request` } });
}

export function startCoordinationReview(s: AppState, id: string, a: Actor, at?: string) {
  const r = find(s, id); assertProvider(r, a);
  move(r, 'reviewing', a, at);
}

/** The provider states what it did (or why nothing was needed). WASL records it; it does not verify it. */
export function reportCoordination(s: AppState, id: string, a: Actor, outcome: 'action_taken' | 'no_action_needed', text: string, at?: string) {
  const r = find(s, id); assertProvider(r, a);
  const body = text.trim();
  if (body.length < 10) throw err('اكتب وصفًا واضحًا لما تم (10 أحرف على الأقل)', 'Describe what was done (at least 10 characters)');
  const t = move(r, 'action_reported', a, at);
  r.report = { at: t, by: a.name, outcome, text: body.slice(0, 1000) };
  notify(s, { recipient: r.createdBy.userId, tone: 'success', at: t, title: { ar: `رد المزود على الطلب ${r.id}`, en: `Provider replied to ${r.id}` },
    body: outcome === 'action_taken'
      ? { ar: `${orgName(s, r.providerId).ar} أفاد بتنفيذ إجراء وقائي`, en: `${orgName(s, r.providerId).en} reported a preventive action` }
      : { ar: `${orgName(s, r.providerId).ar} أفاد بعدم الحاجة لإجراء`, en: `${orgName(s, r.providerId).en} reported no action was needed` } });
}

export function closeCoordination(s: AppState, id: string, a: Actor, at?: string) {
  const r = find(s, id);
  if (a.role !== 'government' || a.orgId !== r.entityId) throw err('يغلق الطلب من أرسله فقط', 'Only the requesting institution can close the request');
  move(r, 'closed', a, at);
}

export const coordinationFor = (s: AppState, orgId?: string) =>
  (s.intelligence?.coordination ?? []).filter((r) => r.entityId === orgId || r.providerId === orgId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
