/**
 * Pure case-lifecycle operations applied to a draft AppState.
 * Used by both the live CaseService (via store.update) and the seed builder,
 * so seeded history follows exactly the same rules as live actions.
 */
import type {
  AppState, CaseEvent, CaseRecord, CaseSummary, CaseTask, ChatMessage, Channel, EventType, GovCaseMeta, L, Notification, Priority,
  ReviewDecision, ReviewKind, RoutingReview,
} from '../../types';
import { roleCan, type Perm } from '../../lib/permissions';
import { isCaseOrg } from '../../data/orgs';
import type { Actor } from '../contracts';
import { govPriority, priorityService, routingService, actionFor } from './priorityRouting';
import { PRIORITIES } from '../../lib/labels';
import { hoursFrom, uid } from '../../lib/utils';

export class WaslError extends Error {
  constructor(public msg: L) { super(msg.en); }
}

export const SYSTEM: Actor = { userId: 'system', name: 'وصل', role: 'system' };

const at = (s: AppState, iso?: string) => iso ?? new Date(Date.now()).toISOString() ?? s.seededAt;

export function orgOf(s: AppState, id?: string) { return s.orgs.find((o) => o.id === id); }
export function orgName(s: AppState, id?: string): L { return orgOf(s, id)?.name ?? { ar: 'جهة غير معروفة', en: 'Unknown organization' }; }
export function deptName(s: AppState, orgId?: string, deptId?: string): L | undefined {
  return orgOf(s, orgId)?.departments.find((d) => d.id === deptId)?.name;
}

export function addEvent(s: AppState, caseId: string, type: EventType, actor: Actor, message: L, customerVisible: boolean, when?: string): CaseEvent {
  const e: CaseEvent = {
    id: uid('ev'), caseId, at: at(s, when), type, actorName: actor.name, actorOrgId: actor.orgId,
    actorRole: actor.role, message, customerVisible,
  };
  s.events.push(e); // append-only
  const c = s.cases.find((x) => x.id === caseId);
  if (c && new Date(e.at) > new Date(c.lastUpdateAt)) c.lastUpdateAt = e.at;
  return e;
}

export function notify(s: AppState, n: Omit<Notification, 'id' | 'at' | 'read'> & { at?: string; read?: boolean }) {
  s.notifications.push({ id: uid('nt'), read: n.read ?? false, ...n, at: n.at ?? at(s) });
}

export function nextCaseId(s: AppState) {
  const id = `WSL-${s.idSeq}`;
  s.idSeq += 7 + Math.floor(Math.random() * 30);
  while (s.cases.some((c) => c.id === `WSL-${s.idSeq}`)) s.idSeq += 3;
  return id;
}

export function deadlineFor(s: AppState, p: Priority, from: string) { return hoursFrom(from, s.settings.deadlineHours[p]); }

function getCase(s: AppState, id: string) {
  const c = s.cases.find((x) => x.id === id);
  if (!c) throw new WaslError({ ar: 'الحالة غير موجودة', en: 'Case not found' });
  return c;
}
function assertResponsible(c: CaseRecord, actor: Actor) {
  if (actor.role !== 'system' && actor.orgId !== c.responsibleOrgId)
    throw new WaslError({ ar: 'هذا الإجراء متاح للجهة المسؤولة عن الحالة فقط', en: 'Only the responsible organization can perform this action' });
}
function assertActive(c: CaseRecord) {
  if (c.status === 'resolved') throw new WaslError({ ar: 'الحالة مغلقة', en: 'The case is already resolved' });
}

/* ------------------------------------------------------------------ create */
export function createCase(
  s: AppState,
  input: { customerId: string; summary: CaseSummary; conversation: ChatMessage[]; channel: Channel; when?: string; id?: string; incidentId?: string; gov?: GovCaseMeta },
): CaseRecord {
  const when = at(s, input.when);
  const id = input.id ?? nextCaseId(s);
  let incident = input.incidentId ? s.incidents.find((i) => i.id === input.incidentId) : routingService.detectIncident(s, input.summary, input.summary.region);
  const assess = (inc: typeof incident) => (input.gov ? govPriority(input.gov, inc, s) : priorityService.assess(input.summary, inc, s));
  const individual = assess(undefined);
  if (incident && !incident.caseIds.includes(id)) incident.caseIds.push(id);
  const priority = assess(incident);
  // government cases: the stricter of the priority deadline and the contract SLA
  const prDeadline = deadlineFor(s, priority.level, when);
  const slaDeadline = input.gov ? hoursFrom(when, input.gov.slaHours) : prDeadline;
  const route = routingService.route(input.summary, incident, s.orgs);
  const c: CaseRecord = {
    id, customerId: input.customerId, createdAt: when, approvedAt: when, channel: input.channel,
    summary: input.summary, status: 'submitted', priority,
    responsibleOrgId: route.suggestedOrgId, departmentId: route.suggestedDepartmentId,
    requiredAction: route.requiredAction, deadline: slaDeadline < prDeadline ? slaDeadline : prDeadline,
    overdue: false, escalated: false, incidentId: incident?.id, tasks: [], transfers: [],
    routing: { suggestedOrgId: route.suggestedOrgId, suggestedDepartmentId: route.suggestedDepartmentId, rules: route.rules },
    conversation: input.conversation, lastUpdateAt: when, descriptions: 1, reviews: [],
    ...(input.gov ? { gov: input.gov } : {}),
  };
  s.cases.push(c);
  const sys = SYSTEM;
  const owner = s.users.find((u) => u.id === input.customerId);
  const cust: Actor = { userId: input.customerId, name: owner?.name ?? '', role: owner?.role === 'government' ? 'government' : 'customer', orgId: owner?.role === 'government' ? owner.orgId : undefined };
  addEvent(s, id, 'summary_approved', cust, input.gov
    ? { ar: 'اعتمد فريق تقنية المعلومات في الجهة ملخص البلاغ', en: 'The entity’s IT team approved the report summary' }
    : { ar: 'اعتمد العميل ملخص المشكلة', en: 'Customer approved the problem summary' }, true, when);
  addEvent(s, id, 'passport_created', sys, { ar: `أُنشئ جواز الحالة ${id}`, en: `Case Passport ${id} created` }, true, when);
  if (incident) {
    addEvent(s, id, 'incident_linked', sys, {
      ar: `رُبطت الحالة ببلاغات متشابهة (${incident.id}) قد تشير إلى عطل مشترك`,
      en: `Linked to similar complaints (${incident.id}) that may indicate a shared outage`,
    }, true, when);
  }
  addEvent(s, id, 'priority_set', sys, {
    ar: incident && individual.level !== priority.level
      ? `الأولوية: ${PRIORITIES[priority.level].ar} (كانت ${PRIORITIES[individual.level].ar} كحالة فردية، وارتفعت بسبب حجم التأثير المجمّع)`
      : `الأولوية: ${PRIORITIES[priority.level].ar}`,
    en: incident && individual.level !== priority.level
      ? `Priority: ${PRIORITIES[priority.level].en} (was ${PRIORITIES[individual.level].en} as an individual case, raised by combined impact)`
      : `Priority: ${PRIORITIES[priority.level].en}`,
  }, false, when);
  const org = orgName(s, c.responsibleOrgId);
  const dept = deptName(s, c.responsibleOrgId, c.departmentId);
  addEvent(s, id, 'routed', sys, route.confident ? {
    ar: `وُجّهت الحالة إلى ${org.ar}${dept ? ` — ${dept.ar}` : ''} (توجيه آلي تجريبي)`,
    en: `Routed to ${org.en}${dept ? ` — ${dept.en}` : ''} (prototype automatic routing)`,
  } : {
    ar: 'تعذّر تحديد الجهة المختصة آليًا بشكل موثوق؛ يتولى فريق عمليات وصل مسؤولية الحالة مؤقتًا حتى تحديدها',
    en: 'The competent organization could not be determined reliably; WASL operations hold the case temporarily until it is',
  }, true, when);
  if (!route.confident) {
    c.reviews!.push({ id: uid('rv'), kind: 'unclear', status: 'pending', openedAt: when, openedBy: sys.name, reason: route.rules.map((r) => r.ar).join(' · '),
      recommendation: routingService.recommendAfterRejection(s, c, '', 'wasl-ops'), infoRequests: [], decisions: [] });
    notify(s, { recipient: 'wasl-ops', caseId: id, tone: 'info', at: when,
      title: { ar: `حالة تحتاج تحديد الجهة المختصة ${id}`, en: `Case needs a competent organization ${id}` },
      body: { ar: input.summary.title, en: input.summary.title } });
  }
  notify(s, { recipient: input.customerId, caseId: id, tone: 'success', at: when,
    title: { ar: 'تم إنشاء جواز حالتك', en: 'Your Case Passport was created' },
    body: { ar: `رقم حالتك ${id}. الجهة المسؤولة: ${org.ar}.`, en: `Your case number is ${id}. Responsible: ${org.en}.` } });
  if (route.confident) notify(s, { recipient: c.responsibleOrgId, caseId: id, tone: priority.level === 'critical' ? 'critical' : 'info', at: when,
    title: input.gov?.critical ? { ar: `حالة واردة جديدة — خدمة حرجة ${id}`, en: `New incoming case — critical service ${id}` } : { ar: `حالة واردة جديدة ${id}`, en: `New incoming case ${id}` },
    body: { ar: `${input.summary.title} — أولوية ${PRIORITIES[priority.level].ar}`, en: `${input.summary.title} — ${PRIORITIES[priority.level].en} priority` } });
  return c;
}

/* --------------------------------------------------------- permissions */
/** Service-layer authorization (prototype). The UI hides actions too, but this is the check that counts here. */
function assertPerm(actor: Actor, p: Perm) {
  if (!roleCan(actor.role, p)) throw new WaslError({ ar: 'لا تملك صلاحية تنفيذ هذا الإجراء', en: 'You are not authorized to perform this action' });
}
const reviewsOf = (c: CaseRecord) => (c.reviews ??= []);
export const openReview = (c: CaseRecord) => c.reviews?.find((r) => r.status === 'pending' && r.kind !== 'collaboration');
const ROUTING_KINDS: ReviewKind[] = ['rejection', 'scope_review', 'loop', 'dispute'];

/* ------------------------------------------------------------ org actions */
/**
 * Accept a newly assigned case, or accept a proposed reassignment.
 * Acceptance requires the single confirmation: "reviewed the summary; within our scope".
 */
export function accept(s: AppState, caseId: string, actor: Actor, confirmed: boolean, when?: string) {
  const c = getCase(s, caseId); assertActive(c); assertPerm(actor, 'case.accept');
  if (!confirmed) throw new WaslError({ ar: 'أكّد أنك راجعت ملخص الحالة وأنها ضمن اختصاص جهتك', en: 'Confirm you reviewed the summary and the case is within your scope' });
  const t = at(s, when);
  if (c.pendingTransfer && actor.orgId === c.pendingTransfer.toOrgId) { finalizeTransfer(s, c, actor, t); return; }
  assertResponsible(c, actor);
  if (c.pendingTransfer) throw new WaslError({ ar: 'الحالة مقترح نقلها إلى جهة أخرى وبانتظار قرارها', en: 'The case is proposed to another organization and awaits its decision' });
  if (openReview(c)) throw new WaslError({ ar: 'الحالة قيد مراجعة الاختصاص', en: 'The case is under routing review' });
  if (c.status !== 'submitted') return;
  c.status = 'accepted'; c.acceptedAt = t;
  const org = orgName(s, actor.orgId);
  addEvent(s, caseId, 'accepted', actor, { ar: `${org.ar} — استلام الحالة وقبول المسؤولية`, en: `${org.en} — case received, responsibility accepted` }, true, t);
  addEvent(s, caseId, 'jurisdiction_confirmed', actor, { ar: 'راجع الموظف ملخص الحالة وأكّد أنها ضمن اختصاص جهته', en: 'Staff reviewed the summary and confirmed the case is within scope' }, false, t);
  notify(s, { recipient: c.customerId, caseId, tone: 'info', at: t,
    title: { ar: 'استلمت الجهة حالتك دون الحاجة إلى إعادة شرح المشكلة', en: 'Your case was received — no need to explain again' },
    body: { ar: `${org.ar} استلمت جواز الحالة ${caseId} بكامل تفاصيله.`, en: `${org.en} received Case Passport ${caseId} with full details.` } });
}

/** The receiving organization accepted: ownership moves; ID, history and the overall deadline are preserved. */
function finalizeTransfer(s: AppState, c: CaseRecord, actor: Actor, t: string) {
  const pt = c.pendingTransfer!;
  const from = c.responsibleOrgId;
  c.transfers.push({ at: pt.at, fromOrgId: from, toOrgId: pt.toOrgId, reason: pt.reason, by: pt.by, acceptedAt: t });
  c.responsibleOrgId = pt.toOrgId; c.departmentId = pt.departmentId; c.requiredAction = actionFor(pt.departmentId);
  c.status = 'accepted'; c.acceptedAt = t; c.pendingTransfer = undefined;
  // NOTE: c.deadline is intentionally NOT reset or extended, and the overdue flag stays as it is.
  const f = orgName(s, from), to = orgName(s, pt.toOrgId);
  addEvent(s, c.id, 'transferred', actor, {
    ar: `انتقلت المسؤولية من ${f.ar} إلى ${to.ar} بعد قبولها، مع الاحتفاظ برقم الحالة وسجلها ومهلتها الأصلية — السبب: ${pt.reason}`,
    en: `Responsibility moved from ${f.en} to ${to.en} on acceptance, keeping the case ID, history and original deadline — reason: ${pt.reason}`,
  }, true, t);
  addEvent(s, c.id, 'accepted', actor, { ar: `${to.ar} — قبول المسؤولية عن الحالة`, en: `${to.en} — responsibility accepted` }, true, t);
  notify(s, { recipient: c.customerId, caseId: c.id, tone: 'info', at: t,
    title: { ar: 'تم تحديث حالة طلبك', en: 'Your case was updated' },
    body: { ar: `انتقلت حالتك إلى ${to.ar} بكامل تفاصيلها، ولن تحتاج إلى إعادة شرح المشكلة.`, en: `Your case moved to ${to.en} with all details — you won’t need to explain again.` } });
  notify(s, { recipient: from, caseId: c.id, tone: 'info', at: t,
    title: { ar: `انتقلت مسؤولية الحالة ${c.id}`, en: `Responsibility for ${c.id} moved` },
    body: { ar: `قبلت ${to.ar} الحالة وأصبحت الجهة المسؤولة.`, en: `${to.en} accepted the case and is now responsible.` } });
}

/** Record a proposed destination separately from the current accountable owner. */
function proposeTransfer(s: AppState, c: CaseRecord, toOrgId: string, departmentId: string | undefined, actor: Actor, reason: string, reviewId: string | undefined, t: string) {
  const target = orgOf(s, toOrgId);
  if (!target || !isCaseOrg(target)) throw new WaslError({ ar: 'الجهة المختارة غير مؤهلة لاستلام الحالات', en: 'The selected organization cannot own cases' });
  if (toOrgId === c.responsibleOrgId) throw new WaslError({ ar: 'الجهة المختارة هي الجهة المسؤولة حاليًا', en: 'That organization is already responsible' });
  const dept = departmentId && target.departments.some((d) => d.id === departmentId) ? departmentId
    : (target.departments.find((d) => d.id === (c.summary.service === 'billing' ? 'billing' : 'network')) ?? target.departments[0])?.id;
  c.pendingTransfer = { toOrgId, departmentId: dept, at: t, by: actor.name, reason, reviewId };
  const to = orgName(s, toOrgId), cur = orgName(s, c.responsibleOrgId);
  addEvent(s, c.id, 'reassignment_proposed', actor, {
    ar: `اقتُرح إسناد الحالة إلى ${to.ar}؛ تبقى ${cur.ar} مسؤولة حتى يقبل ${to.ar}`,
    en: `Reassignment to ${to.en} proposed; ${cur.en} stays accountable until ${to.en} accepts`,
  }, false, t);
  notify(s, { recipient: toOrgId, caseId: c.id, tone: c.priority.level === 'critical' ? 'critical' : 'info', at: t,
    title: { ar: `حالة مقترح إسنادها إليكم ${c.id}`, en: `Case proposed to you ${c.id}` },
    body: { ar: `${c.summary.title} — راجع الملخص ثم اقبل الحالة، أو قدّم طلب إعادة إسناد مع ذكر السبب.`, en: `${c.summary.title} — review the summary, then accept it or submit a reassignment request with a reason.` } });
}

export const REVIEW_KIND: Record<ReviewKind, L> = {
  unclear: { ar: 'جهة مسؤولة غير واضحة', en: 'Unclear responsible organization' },
  rejection: { ar: 'طلب إعادة إسناد', en: 'Reassignment request' },
  scope_review: { ar: 'طلب مراجعة الاختصاص', en: 'Scope review request' },
  loop: { ar: 'طلبات إعادة إسناد متكررة / توجيه دائري', en: 'Repeated reassignment requests / routing loop' },
  dispute: { ar: 'نزاع على المسؤولية', en: 'Responsibility dispute' },
  collaboration: { ar: 'تحديد جهة التعاون', en: 'Collaboration target' },
};

/**
 * Open a routing review and evaluate it with the central routing service.
 * Core rule: organizations can never reject a case. Every reassignment request goes to a
 * WASL operations reviewer, who sees the central recommendation and decides.
 */
function startRoutingReview(s: AppState, c: CaseRecord, kind: ReviewKind, actor: Actor, reason: string, evidence: string | undefined, t: string) {
  const prior = reviewsOf(c).filter((r) => ROUTING_KINDS.includes(r.kind));
  const retainedBefore = prior.some((r) => r.decisions.some((d) => d.outcome === 'retain'));
  const finalKind: ReviewKind = retainedBefore ? 'dispute' : prior.length >= 1 ? 'loop' : kind;
  const rec = routingService.recommendAfterRejection(s, c, `${reason} ${evidence ?? ''}`, actor.orgId ?? c.responsibleOrgId);
  if (finalKind === 'loop' || finalKind === 'dispute') rec.rules.push(finalKind === 'loop'
    ? { ar: `طلب إعادة إسناد متكرر (${prior.length + 1} مرات) ← توجيه دائري محتمل`, en: `Repeated reassignment request (${prior.length + 1} times) → possible routing loop` }
    : { ar: 'طلب جديد بعد قرار سابق بإبقاء الحالة ← نزاع على المسؤولية', en: 'New request after a decision to retain → responsibility dispute' });
  const review: RoutingReview = {
    id: uid('rv'), kind: finalKind, status: 'pending', openedAt: t, openedBy: actor.name, fromOrgId: actor.orgId,
    reason: reason.trim(), evidence: evidence?.trim() || undefined, recommendation: rec, infoRequests: [], decisions: [],
  };
  reviewsOf(c).push(review);
  // reassignment is never automatic — a WASL staff member always reviews the reason
  {
    addEvent(s, c.id, 'routing_review_opened', SYSTEM, {
      ar: 'نتحقق من الجهة المختصة بحالتك. تبقى حالتك متابَعة ولن تحتاج إلى إعادة شرح المشكلة.',
      en: 'We are confirming the competent organization for your case. It stays followed up and you won’t need to explain again.',
    }, true, t);
    notify(s, { recipient: 'wasl-ops', caseId: c.id, tone: finalKind === 'loop' || finalKind === 'dispute' ? 'warning' : 'info', at: t,
      title: { ar: `طلب مراجعة اختصاص ${c.id}`, en: `Routing review requested ${c.id}` },
      body: { ar: `${REVIEW_KIND[finalKind].ar}: ${reason.trim()}`, en: `${REVIEW_KIND[finalKind].en}: ${reason.trim()}` } });
  }
  return review;
}

/** Reassignment request (mandatory reason) on a newly assigned or proposed case. Never a rejection: WASL staff review it. */
export function reject(s: AppState, caseId: string, actor: Actor, reason: string, evidence?: string, when?: string) {
  const c = getCase(s, caseId); assertActive(c); assertPerm(actor, 'case.reject');
  if (!reason.trim()) throw new WaslError({ ar: 'سبب طلب إعادة الإسناد إلزامي', en: 'A reason for the reassignment request is required' });
  const t = at(s, when);
  const org = orgName(s, actor.orgId);
  const info = evidence?.trim() ? { ar: ` · معلومات داعمة: ${evidence.trim()}`, en: ` · supporting info: ${evidence.trim()}` } : { ar: '', en: '' };
  if (c.pendingTransfer && actor.orgId === c.pendingTransfer.toOrgId) {
    c.pendingTransfer = undefined;
    addEvent(s, caseId, 'reassignment_declined', actor, { ar: `${org.ar} قدّمت طلب إعادة إسناد للإسناد المقترح — السبب: ${reason.trim()}${info.ar} · يراجعه موظف وصل`, en: `${org.en} submitted a reassignment request on the proposed assignment — reason: ${reason.trim()}${info.en} · reviewed by WASL staff` }, false, t);
  } else {
    assertResponsible(c, actor);
    if (c.status !== 'submitted') throw new WaslError({ ar: 'بعد قبول الحالة استخدم «طلب إعادة إسناد» من إجراءات المعالجة', en: 'After acceptance, use “Request reassignment” from the processing actions' });
    if (openReview(c) || c.pendingTransfer) throw new WaslError({ ar: 'الحالة قيد مراجعة الاختصاص بالفعل', en: 'The case is already under routing review' });
    addEvent(s, caseId, 'rejected', actor, { ar: `${org.ar} قدّمت طلب إعادة إسناد — السبب: ${reason.trim()}${info.ar} · يراجعه موظف وصل`, en: `${org.en} submitted a reassignment request — reason: ${reason.trim()}${info.en} · reviewed by WASL staff` }, false, t);
  }
  startRoutingReview(s, c, 'rejection', actor, reason, evidence, t);
}

/** After acceptance: ask WASL to review whether the case is within scope. Same centralized workflow as a reassignment request. */
export function requestScopeReview(s: AppState, caseId: string, actor: Actor, reason: string, evidence?: string, when?: string) {
  const c = getCase(s, caseId); assertActive(c); assertResponsible(c, actor); assertPerm(actor, 'case.scope_review');
  if (!reason.trim()) throw new WaslError({ ar: 'سبب طلب المراجعة إلزامي', en: 'A reason is required' });
  if (c.status === 'submitted') throw new WaslError({ ar: 'للحالات الجديدة استخدم «طلب إعادة إسناد»', en: 'For new cases use “Request reassignment”' });
  if (openReview(c) || c.pendingTransfer) throw new WaslError({ ar: 'الحالة قيد مراجعة الاختصاص بالفعل', en: 'The case is already under routing review' });
  const t = at(s, when);
  const org = orgName(s, actor.orgId);
  addEvent(s, caseId, 'scope_review_requested', actor, { ar: `${org.ar} قدّمت طلب إعادة إسناد بعد القبول — السبب: ${reason.trim()} · يراجعه موظف وصل`, en: `${org.en} submitted a reassignment request after acceptance — reason: ${reason.trim()} · reviewed by WASL staff` }, false, t);
  startRoutingReview(s, c, 'scope_review', actor, reason, evidence, t);
}

/** WASL operations decision on a routing review. Never resolves the case. */
export function decideReview(s: AppState, caseId: string, reviewId: string, actor: Actor,
  d: { outcome: Exclude<ReviewDecision['outcome'], 'auto'>; orgId?: string; justification: string }, when?: string) {
  const c = getCase(s, caseId); assertActive(c); assertPerm(actor, 'routing.review');
  const r = reviewsOf(c).find((x) => x.id === reviewId);
  if (!r || r.status !== 'pending') throw new WaslError({ ar: 'طلب المراجعة غير موجود أو تم البت فيه', en: 'Review not found or already decided' });
  const why = d.justification.trim();
  if (!why) throw new WaslError({ ar: 'تبرير القرار إلزامي', en: 'A justification is required' });
  const t = at(s, when);
  const target = d.outcome === 'approve' ? r.recommendation.orgId : d.orgId;
  if ((d.outcome === 'approve' || d.outcome === 'other') && !target) throw new WaslError({ ar: 'اختر جهة مؤهلة', en: 'Choose an eligible organization' });

  if (d.outcome === 'info') {
    r.infoRequests.push({ at: t, by: actor.name, question: why });
    r.decisions.push({ at: t, by: actor.name, outcome: 'info', justification: why });
    addEvent(s, caseId, 'info_requested', actor, { ar: `طلب فريق عمليات وصل معلومات إضافية: ${why}`, en: `WASL operations requested more information: ${why}` }, false, t);
    const to = r.kind === 'collaboration' || r.kind === 'unclear' ? c.responsibleOrgId : r.fromOrgId ?? c.responsibleOrgId;
    if (to !== 'wasl-ops') notify(s, { recipient: to, caseId, tone: 'warning', at: t, title: { ar: `مطلوب معلومات إضافية ${caseId}`, en: `More information requested ${caseId}` }, body: { ar: why, en: why } });
    return;
  }

  if (r.kind === 'collaboration') {
    const task = c.tasks.find((x) => x.id === r.taskId);
    if (!task) throw new WaslError({ ar: 'مهمة التعاون غير موجودة', en: 'Collaboration task not found' });
    if (d.outcome === 'retain') {
      task.status = 'done'; task.completedAt = t; task.routingPending = false; task.mandatory = false;
      task.updates.push({ at: t, by: actor.name, text: `أُغلق الطلب دون إسناد: ${why}` });
    } else {
      const o = orgOf(s, target);
      if (!o || !isCaseOrg(o) || o.id === c.responsibleOrgId) throw new WaslError({ ar: 'الجهة المختارة غير مؤهلة', en: 'The selected organization is not eligible' });
      task.orgId = o.id; task.departmentId = o.departments[0]?.id; task.assignee = o.name.ar; task.routingPending = false;
      notify(s, { recipient: o.id, caseId, tone: 'info', at: t, title: { ar: `طلب تعاون جديد على ${caseId}`, en: `New collaboration request on ${caseId}` }, body: { ar: task.action, en: task.action } });
    }
    r.status = 'decided'; r.decisions.push({ at: t, by: actor.name, outcome: d.outcome, orgId: target, justification: why });
    addEvent(s, caseId, 'routing_decision', actor, {
      ar: d.outcome === 'retain' ? `أُغلق طلب التعاون دون إسناد — ${why}` : `حدّد فريق عمليات وصل الجهة المتعاونة: ${orgName(s, target).ar} — ${why}`,
      en: d.outcome === 'retain' ? `Collaboration request closed without assignment — ${why}` : `WASL operations set the collaborating organization: ${orgName(s, target).en} — ${why}`,
    }, false, t);
    notify(s, { recipient: c.responsibleOrgId, caseId, tone: 'info', at: t, title: { ar: `قرار طلب التعاون ${caseId}`, en: `Collaboration decision ${caseId}` }, body: { ar: why, en: why } });
    return;
  }

  if (d.outcome === 'retain') {
    if (c.responsibleOrgId === 'wasl-ops') throw new WaslError({ ar: 'الحالة لم تُسند لأي جهة بعد؛ اختر جهة مؤهلة', en: 'The case has no organization yet — choose an eligible one' });
    r.status = 'decided'; r.decisions.push({ at: t, by: actor.name, outcome: 'retain', orgId: c.responsibleOrgId, justification: why });
    addEvent(s, caseId, 'routing_decision', actor, { ar: `إعادة إسناد غير مبررة: راجع موظف وصل السبب وتبقى الحالة لدى ${orgName(s, c.responsibleOrgId).ar} — ${why}`, en: `Unjustified reassignment: WASL staff reviewed the reason; the case stays with ${orgName(s, c.responsibleOrgId).en} — ${why}` }, false, t);
    notify(s, { recipient: c.responsibleOrgId, caseId, tone: 'warning', at: t,
      title: { ar: `إعادة إسناد غير مبررة ${caseId}`, en: `Unjustified reassignment ${caseId}` },
      body: { ar: `راجع موظف وصل السبب، وتبقى الحالة لدى جهتكم. ${why}`, en: `WASL staff reviewed the reason; the case stays with your organization. ${why}` } });
    return;
  }

  const o = orgOf(s, target);
  if (!o || !isCaseOrg(o)) throw new WaslError({ ar: 'الجهة المختارة غير مؤهلة', en: 'The selected organization is not eligible' });
  r.status = 'decided'; r.decisions.push({ at: t, by: actor.name, outcome: d.outcome, orgId: o.id, justification: why });
  addEvent(s, caseId, 'routing_decision', actor, {
    ar: `قرار المراجعة: إسناد الحالة إلى ${o.name.ar}${d.outcome === 'approve' ? ' (اعتماد التوصية)' : ''} — ${why}`,
    en: `Review decision: assign to ${o.name.en}${d.outcome === 'approve' ? ' (recommendation approved)' : ''} — ${why}`,
  }, false, t);
  proposeTransfer(s, c, o.id, d.outcome === 'approve' ? r.recommendation.departmentId : undefined, actor, why, r.id, t);
  if (r.fromOrgId && r.fromOrgId !== o.id && r.fromOrgId !== 'wasl-ops') notify(s, { recipient: r.fromOrgId, caseId, tone: 'info', at: t,
    title: { ar: `قرار مراجعة الاختصاص ${caseId}`, en: `Routing review decision ${caseId}` },
    body: { ar: `اقتُرح إسناد الحالة إلى ${o.name.ar}. تبقى جهتكم مسؤولة حتى قبولها.`, en: `Proposed to ${o.name.en}. You stay accountable until they accept.` } });
}

/** The organization that asked for the review answers an information request. */
export function answerInfoRequest(s: AppState, caseId: string, reviewId: string, actor: Actor, answer: string, when?: string) {
  const c = getCase(s, caseId); assertActive(c);
  const r = reviewsOf(c).find((x) => x.id === reviewId);
  if (!r || r.status !== 'pending') throw new WaslError({ ar: 'طلب المراجعة غير موجود أو تم البت فيه', en: 'Review not found or already decided' });
  const allowed = actor.orgId && (actor.orgId === r.fromOrgId || actor.orgId === c.responsibleOrgId);
  if (!allowed) throw new WaslError({ ar: 'لا تملك صلاحية الرد على هذا الطلب', en: 'You cannot answer this request' });
  if (!answer.trim()) throw new WaslError({ ar: 'اكتب المعلومات المطلوبة', en: 'Write the requested information' });
  const q = [...r.infoRequests].reverse().find((x) => !x.answer);
  if (!q) throw new WaslError({ ar: 'لا يوجد طلب معلومات مفتوح', en: 'No open information request' });
  const t = at(s, when);
  q.answer = answer.trim(); q.answeredAt = t; q.answeredBy = actor.name;
  addEvent(s, caseId, 'info_provided', actor, { ar: `${orgName(s, actor.orgId).ar} قدّمت المعلومات المطلوبة: ${answer.trim()}`, en: `${orgName(s, actor.orgId).en} provided the requested information: ${answer.trim()}` }, false, t);
  notify(s, { recipient: 'wasl-ops', caseId, tone: 'info', at: t, title: { ar: `وصلت معلومات إضافية ${caseId}`, en: `Information received ${caseId}` }, body: { ar: answer.trim(), en: answer.trim() } });
}

export function startProcessing(s: AppState, caseId: string, actor: Actor, when?: string) {
  const c = getCase(s, caseId); assertResponsible(c, actor); assertActive(c); assertPerm(actor, 'case.start');
  if (c.status === 'in_progress') return;
  if (c.status !== 'accepted') throw new WaslError({ ar: 'اقبل الحالة أولًا', en: 'Accept the case first' });
  const t = at(s, when);
  c.status = 'in_progress';
  const org = orgName(s, actor.orgId);
  addEvent(s, caseId, 'processing_started', actor, { ar: `${org.ar} — بدء الإجراء المطلوب`, en: `${org.en} — processing started` }, true, t);
  notify(s, { recipient: c.customerId, caseId, tone: 'info', at: t,
    title: { ar: 'بدأت معالجة حالتك', en: 'Work on your case has started' },
    body: { ar: `${org.ar} بدأت العمل على حالتك ${caseId}.`, en: `${org.en} started working on case ${caseId}.` } });
}

export function addUpdate(s: AppState, caseId: string, actor: Actor, text: string, customerVisible: boolean, when?: string) {
  const c = getCase(s, caseId); assertActive(c); assertPerm(actor, 'case.update');
  const involved = c.responsibleOrgId === actor.orgId || c.tasks.some((t) => t.orgId === actor.orgId);
  if (!involved) throw new WaslError({ ar: 'لا تملك جهتك صلاحية التحديث على هذه الحالة', en: 'Your organization cannot update this case' });
  if (!text.trim()) throw new WaslError({ ar: 'اكتب نص التحديث', en: 'Write the update text' });
  const org = orgName(s, actor.orgId);
  addEvent(s, caseId, 'progress_update', actor, { ar: `${org.ar}: ${text}`, en: `${org.en}: ${text}` }, customerVisible, when);
  if (customerVisible) notify(s, { recipient: c.customerId, caseId, tone: 'info', at: when,
    title: { ar: 'تم تحديث حالة طلبك', en: 'Your case was updated' }, body: { ar: text, en: text } });
}

/** Low-level task creation (seed history and collaboration). Not exposed to organization employees directly. */
export function createTask(s: AppState, caseId: string, actor: Actor, t: { orgId: string; departmentId?: string; action: string; assignee: string; deadlineHours: number }, kind: CaseTask['kind'] = 'internal', when?: string) {
  const c = getCase(s, caseId); assertActive(c);
  if (kind === 'internal') assertResponsible(c, actor);
  if (!t.action.trim()) throw new WaslError({ ar: 'حدّد الإجراء المطلوب', en: 'Specify the required action' });
  const now = at(s, when);
  const task: CaseTask = {
    id: uid('tk'), orgId: t.orgId, departmentId: t.departmentId, action: t.action, assignee: t.assignee || '—',
    deadline: hoursFrom(now, t.deadlineHours), status: 'open', createdAt: now, createdByOrgId: actor.orgId ?? '', kind, updates: [], mandatory: true,
  };
  c.tasks.push(task);
  const dept = deptName(s, t.orgId, t.departmentId);
  const org = orgName(s, t.orgId);
  addEvent(s, caseId, 'task_created', actor, {
    ar: `مهمة جديدة لـ ${org.ar}${dept ? ` — ${dept.ar}` : ''}: ${t.action}`,
    en: `New task for ${org.en}${dept ? ` — ${dept.en}` : ''}: ${t.action}`,
  }, false, now);
  if (t.orgId !== actor.orgId && t.orgId !== 'wasl-ops') notify(s, { recipient: t.orgId, caseId, tone: 'info', at: now,
    title: { ar: `طلب تعاون جديد على ${caseId}`, en: `New collaboration request on ${caseId}` }, body: { ar: t.action, en: t.action } });
  return task;
}

/**
 * Request collaboration: the employee describes the help needed and why; WASL decides who receives it
 * (or sends it to WASL operations). Collaboration never transfers ownership.
 */
export function requestCollaboration(s: AppState, caseId: string, actor: Actor, t: { need: string; reason: string; deadlineHours: number }, when?: string) {
  const c = getCase(s, caseId); assertResponsible(c, actor); assertActive(c); assertPerm(actor, 'case.collaborate');
  if (c.status === 'submitted') throw new WaslError({ ar: 'اقبل الحالة أولًا', en: 'Accept the case first' });
  if (!t.need.trim()) throw new WaslError({ ar: 'صف المساعدة المطلوبة', en: 'Describe the help you need' });
  if (!t.reason.trim()) throw new WaslError({ ar: 'اذكر سبب الحاجة إلى التعاون', en: 'Explain why collaboration is needed' });
  const now = at(s, when);
  const rec = routingService.recommendCollaboration(s, c, `${t.need} ${t.reason}`, actor.orgId ?? '');
  const target = rec.confident && rec.orgId ? orgOf(s, rec.orgId)! : undefined;
  const task = createTask(s, caseId, actor, {
    orgId: target?.id ?? 'wasl-ops', departmentId: target ? rec.departmentId ?? target.departments[0]?.id : 'routing',
    action: t.need.trim(), assignee: target?.name.ar ?? 'فريق عمليات وصل', deadlineHours: Math.max(1, t.deadlineHours),
  }, 'cooperation', now);
  task.reason = t.reason.trim();
  task.updates.push({ at: now, by: actor.name, text: t.reason.trim() });
  if (target) {
    addEvent(s, caseId, 'cooperation_requested', actor, {
      ar: `طُلب تعاون ${target.name.ar} ضمن جواز الحالة نفسه (توجيه آلي بقواعد محاكاة) — ${t.reason.trim()}`,
      en: `Collaboration requested from ${target.name.en} within the same Case Passport (simulated rule-based routing) — ${t.reason.trim()}`,
    }, true, now);
  } else {
    task.routingPending = true;
    reviewsOf(c).push({ id: uid('rv'), kind: 'collaboration', status: 'pending', openedAt: now, openedBy: actor.name, fromOrgId: actor.orgId,
      reason: `${t.need.trim()} — ${t.reason.trim()}`, taskId: task.id, recommendation: rec, infoRequests: [], decisions: [] });
    addEvent(s, caseId, 'cooperation_requested', actor, {
      ar: `طُلب تعاون جهة أخرى — يحدد فريق عمليات وصل الجهة المناسبة — ${t.reason.trim()}`,
      en: `Collaboration requested — WASL operations will determine the right organization — ${t.reason.trim()}`,
    }, true, now);
    notify(s, { recipient: 'wasl-ops', caseId, tone: 'info', at: now, title: { ar: `طلب تعاون يحتاج تحديد جهة ${caseId}`, en: `Collaboration request needs a target ${caseId}` }, body: { ar: t.need.trim(), en: t.need.trim() } });
  }
  notify(s, { recipient: c.customerId, caseId, tone: 'info', at: now,
    title: { ar: 'تم تحديث حالة طلبك', en: 'Your case was updated' },
    body: { ar: 'تم إشراك جهة أخرى في معالجة حالتك بكامل تفاصيلها.', en: 'Another organization has been involved in your case with full details.' } });
}

/** Explicit-target collaboration, used only to build seeded history. Employees use requestCollaboration. */
export function requestCooperation(s: AppState, caseId: string, actor: Actor, t: { orgId: string; action: string; deadlineHours: number; reason: string }, when?: string) {
  const c = getCase(s, caseId); assertResponsible(c, actor); assertActive(c);
  if (t.orgId === actor.orgId) throw new WaslError({ ar: 'اختر جهة أخرى للتعاون', en: 'Choose another organization' });
  if (!t.reason.trim()) throw new WaslError({ ar: 'اذكر سبب طلب التعاون', en: 'State the reason for cooperation' });
  const org = orgName(s, t.orgId);
  const task = createTask(s, caseId, actor, { orgId: t.orgId, action: t.action, assignee: org.ar, deadlineHours: t.deadlineHours, departmentId: orgOf(s, t.orgId)?.departments[0]?.id }, 'cooperation', when);
  task.reason = t.reason; task.updates.push({ at: task.createdAt, by: actor.name, text: t.reason });
  addEvent(s, caseId, 'cooperation_requested', actor, {
    ar: `طُلب تعاون ${org.ar} ضمن جواز الحالة نفسه — ${t.reason}`,
    en: `Cooperation requested from ${org.en} within the same Case Passport — ${t.reason}`,
  }, true, when);
}

export function updateTask(s: AppState, caseId: string, taskId: string, actor: Actor, patch: { status?: CaseTask['status']; note?: string }, when?: string) {
  const c = getCase(s, caseId); assertActive(c);
  const task = c.tasks.find((t) => t.id === taskId);
  if (!task) throw new WaslError({ ar: 'المهمة غير موجودة', en: 'Task not found' });
  // the task's organization, or the accountable owner (so no case is ever blocked by an inaccessible legacy task)
  if (actor.orgId !== task.orgId && actor.orgId !== c.responsibleOrgId)
    throw new WaslError({ ar: 'هذه المهمة مسندة لجهة أخرى', en: 'This task belongs to another organization' });
  const now = at(s, when);
  if (patch.note?.trim()) task.updates.push({ at: now, by: actor.name, text: patch.note.trim() });
  const org = orgName(s, task.orgId);
  if (patch.status && patch.status !== task.status) {
    task.status = patch.status;
    if (patch.status === 'done') {
      task.completedAt = now; task.routingPending = false;
      const pr = reviewsOf(c).find((r) => r.kind === 'collaboration' && r.taskId === task.id && r.status === 'pending');
      if (pr) { pr.status = 'decided'; pr.decisions.push({ at: now, by: actor.name, outcome: 'retain', justification: 'أغلقت الجهة المسؤولة الطلب' }); }
      addEvent(s, caseId, 'task_completed', actor, { ar: `${org.ar} أكملت مهمتها: ${task.action}`, en: `${org.en} completed its task: ${task.action}` }, true, now);
      if (task.orgId !== c.responsibleOrgId) notify(s, { recipient: c.responsibleOrgId, caseId, tone: 'success', at: now,
        title: { ar: `اكتملت مهمة التعاون على ${caseId}`, en: `Collaboration task completed on ${caseId}` }, body: { ar: `${org.ar}: ${task.action}`, en: `${org.en}: ${task.action}` } });
      const remaining = c.tasks.filter((x) => x.status !== 'done' && x.mandatory !== false).length;
      if (remaining) addEvent(s, caseId, 'task_updated', SYSTEM, { ar: `تبقّت ${remaining} مهمة إلزامية قبل إمكانية إكمال المعالجة`, en: `${remaining} mandatory task(s) remain before processing can be completed` }, false, now);
    } else {
      addEvent(s, caseId, 'task_updated', actor, { ar: `${org.ar}: المهمة "${task.action}" أصبحت قيد التنفيذ`, en: `${org.en}: task "${task.action}" is now in progress` }, false, now);
    }
  } else if (patch.note?.trim()) {
    addEvent(s, caseId, 'task_updated', actor, { ar: `${org.ar} — تحديث على المهمة: ${patch.note.trim()}`, en: `${org.en} — task update: ${patch.note.trim()}` }, false, now);
  }
}

/** Complete processing: resolution explanation + all mandatory tasks done. */
export function resolve(s: AppState, caseId: string, actor: Actor, text: string, when?: string) {
  const c = getCase(s, caseId); assertResponsible(c, actor); assertActive(c); assertPerm(actor, 'case.resolve');
  if (['home_internet', 'mobile_network', 'enterprise'].includes(c.summary.service) && !roleCan(actor.role, 'case.resolve.technical'))
    throw new WaslError({ ar: 'الحالات الفنية تُحل لدى مقدم الخدمة', en: 'Technical cases are resolved by the service provider' });
  if (c.status !== 'in_progress') throw new WaslError({ ar: 'ابدأ المعالجة أولًا', en: 'Start processing first' });
  if (openReview(c) || c.pendingTransfer) throw new WaslError({ ar: 'لا يمكن إكمال المعالجة أثناء مراجعة الاختصاص', en: 'Processing cannot be completed during a routing review' });
  const open = c.tasks.filter((t) => t.status !== 'done' && t.mandatory !== false);
  if (open.length) throw new WaslError({
    ar: `لا يمكن إكمال المعالجة: توجد ${open.length} مهمة إلزامية غير مكتملة لدى ${[...new Set(open.map((t) => orgName(s, t.orgId).ar))].join('، ')}`,
    en: `Cannot complete: ${open.length} mandatory task(s) still open at ${[...new Set(open.map((t) => orgName(s, t.orgId).en))].join(', ')}`,
  });
  if (!text.trim()) throw new WaslError({ ar: 'اكتب تفاصيل الحل', en: 'Describe the resolution' });
  const now = at(s, when);
  c.status = 'resolved'; c.overdue = false;
  c.resolution = { at: now, by: actor.name, orgId: actor.orgId ?? '', text: text.trim() };
  const org = orgName(s, actor.orgId);
  addEvent(s, caseId, 'resolved', actor, { ar: `${org.ar} — تم حل الحالة: ${text.trim()}`, en: `${org.en} — case resolved: ${text.trim()}` }, true, now);
  notify(s, { recipient: c.customerId, caseId, tone: 'success', at: now,
    title: { ar: 'تم حل مشكلتك', en: 'Your problem has been resolved' }, body: { ar: text.trim(), en: text.trim() } });
  if (c.escalated) notify(s, { recipient: 'regulator', caseId, tone: 'success', at: now,
    title: { ar: `أُغلقت حالة مصعّدة ${caseId}`, en: `Escalated case closed ${caseId}` }, body: { ar: `${org.ar}: ${text.trim()}`, en: `${org.en}: ${text.trim()}` } });
  if (c.incidentId) {
    const inc = s.incidents.find((i) => i.id === c.incidentId);
    if (inc && inc.status === 'monitoring') inc.status = 'confirmed';
  }
}

/* ------------------------------------------------------ customer actions */
function assertOwner(c: CaseRecord, actor: Actor) {
  if (c.customerId !== actor.userId) throw new WaslError({ ar: 'هذه الحالة لا تخصك', en: 'This case is not yours' });
}

/** The customer adds information to an open case; the responsible organization is notified. */
export function customerAddInfo(s: AppState, caseId: string, actor: Actor, text: string, when?: string) {
  const c = getCase(s, caseId); assertOwner(c, actor); assertActive(c);
  const v = text.trim();
  if (!v) throw new WaslError({ ar: 'اكتب المعلومة التي تريد إضافتها', en: 'Write the information you want to add' });
  const gov = actor.role === 'government';
  addEvent(s, caseId, 'progress_update', actor, gov ? { ar: `أضاف فريق تقنية المعلومات في الجهة معلومة: ${v}`, en: `The entity’s IT team added information: ${v}` } : { ar: `أضاف العميل معلومة: ${v}`, en: `The customer added information: ${v}` }, true, when);
  notify(s, { recipient: c.responsibleOrgId, caseId, tone: 'info', at: when,
    title: { ar: `معلومة جديدة من العميل على ${caseId}`, en: `New customer information on ${caseId}` }, body: { ar: v, en: v } });
}

/** The customer rates the resolution of a resolved case (once; a new rating replaces the old one). */
export function rateResolution(s: AppState, caseId: string, actor: Actor, score: number, comment: string, when?: string) {
  const c = getCase(s, caseId); assertOwner(c, actor);
  if (c.status !== 'resolved') throw new WaslError({ ar: 'يمكن تقييم الحل بعد حل الحالة فقط', en: 'You can rate the solution once the case is resolved' });
  if (!(score >= 1 && score <= 5)) throw new WaslError({ ar: 'اختر تقييمًا من 1 إلى 5', en: 'Choose a rating from 1 to 5' });
  const now = at(s, when);
  c.rating = { score, comment: comment.trim() || undefined, at: now };
  addEvent(s, caseId, 'progress_update', actor, { ar: `قيّم العميل الحل: ${score} من 5`, en: `The customer rated the solution ${score} of 5` }, true, now);
  if (c.resolution?.orgId) notify(s, { recipient: c.resolution.orgId, caseId, tone: score >= 3 ? 'success' : 'warning', at: now,
    title: { ar: `تقييم العميل للحل على ${caseId}: ${score} من 5`, en: `Customer rating for ${caseId}: ${score} of 5` },
    body: { ar: comment.trim() || 'بدون تعليق', en: comment.trim() || 'No comment' } });
}

/* ---------------------------------------------------------- deadlines */
export function markOverdue(s: AppState, c: CaseRecord, when?: string) {
  const now = at(s, when);
  c.overdue = true;
  const org = orgName(s, c.responsibleOrgId);
  addEvent(s, c.id, 'overdue', SYSTEM, { ar: `تجاوزت ${org.ar} مهلة الحل المحددة دون إغلاق الحالة`, en: `${org.en} exceeded the assigned deadline` }, true, now);
  notify(s, { recipient: c.responsibleOrgId, caseId: c.id, tone: 'critical', at: now,
    title: { ar: `تجاوز المهلة: ${c.id}`, en: `Deadline exceeded: ${c.id}` }, body: { ar: 'تم تصعيد الحالة إلى الجهة المنظمة.', en: 'The case was escalated to the regulator.' } });
  if (!c.escalated) {
    c.escalated = true;
    addEvent(s, c.id, 'escalated', SYSTEM, { ar: 'صُعّدت الحالة تلقائيًا إلى الجهة المنظمة بسبب تجاوز المهلة', en: 'Automatically escalated to the regulator due to the missed deadline' }, true, now);
    notify(s, { recipient: 'regulator', caseId: c.id, tone: 'critical', at: now,
      title: { ar: `تصعيد جديد ${c.id}`, en: `New escalation ${c.id}` }, body: { ar: `${org.ar} — ${c.summary.title}`, en: `${org.en} — ${c.summary.title}` } });
    notify(s, { recipient: c.customerId, caseId: c.id, tone: 'warning', at: now,
      title: { ar: 'تم تصعيد الحالة بسبب تجاوز المهلة', en: 'Your case was escalated due to a missed deadline' },
      body: { ar: 'نتابع حالتك مع الجهة المنظمة لضمان معالجتها.', en: 'Your case is now being followed up with the regulator.' } });
  }
}

export function runDeadlineCheck(s: AppState, nowMs = Date.now()) {
  for (const c of s.cases) {
    if (c.status === 'resolved') continue;
    const dl = new Date(c.deadline).getTime();
    if (dl < nowMs && !c.overdue) { markOverdue(s, c); continue; }
    const total = dl - new Date(c.createdAt).getTime(); // one overall deadline, never reset by reassignment
    const left = dl - nowMs;
    const warned = s.events.some((e) => e.caseId === c.id && e.type === 'deadline_warning' && new Date(e.at).getTime() > dl - total);
    if (!c.overdue && left > 0 && left < total * s.settings.warnAtFraction && !warned) {
      addEvent(s, c.id, 'deadline_warning', SYSTEM, { ar: 'تنبيه: اقتربت المهلة المحددة من الانتهاء', en: 'Warning: the deadline is approaching' }, false);
      notify(s, { recipient: c.responsibleOrgId, caseId: c.id, tone: 'warning',
        title: { ar: `اقتراب المهلة: ${c.id}`, en: `Deadline approaching: ${c.id}` }, body: { ar: c.summary.title, en: c.summary.title } });
    }
  }
}

export function regulatorReview(s: AppState, caseId: string, actor: Actor, note: string, requestPlan: boolean, when?: string) {
  const c = getCase(s, caseId);
  assertPerm(actor, 'escalation.review');
  if (!note.trim()) throw new WaslError({ ar: 'اكتب ملاحظة المراجعة', en: 'Write a review note' });
  const now = at(s, when);
  c.escalationReviewed = { at: now, by: actor.name, note: note.trim() };
  addEvent(s, caseId, 'regulator_reviewed', actor, {
    ar: requestPlan ? `الجهة المنظمة طلبت خطة معالجة عاجلة: ${note.trim()}` : `الجهة المنظمة راجعت التصعيد: ${note.trim()}`,
    en: requestPlan ? `Regulator requested an urgent remediation plan: ${note.trim()}` : `Regulator reviewed the escalation: ${note.trim()}`,
  }, true, now);
  notify(s, { recipient: c.responsibleOrgId, caseId, tone: requestPlan ? 'critical' : 'info', at: now,
    title: { ar: requestPlan ? `الجهة المنظمة تطلب خطة معالجة ${caseId}` : `مراجعة الجهة المنظمة ${caseId}`, en: requestPlan ? `Regulator requests a remediation plan ${caseId}` : `Regulator review ${caseId}` },
    body: { ar: note.trim(), en: note.trim() } });
}

export const isActive = (c: CaseRecord) => c.status !== 'resolved';
export type { CaseSummary };
