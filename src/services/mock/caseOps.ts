/**
 * Pure case-lifecycle operations applied to a draft AppState.
 * Used by both the live CaseService (via store.update) and the seed builder,
 * so seeded history follows exactly the same rules as live actions.
 */
import type {
  AppState, CaseEvent, CaseRecord, CaseSummary, CaseTask, ChatMessage, Channel, EventType, L, Notification, Priority,
} from '../../types';
import type { Actor } from '../contracts';
import { priorityService, routingService, actionFor } from './priorityRouting';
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
  input: { customerId: string; summary: CaseSummary; conversation: ChatMessage[]; channel: Channel; when?: string; id?: string; incidentId?: string },
): CaseRecord {
  const when = at(s, input.when);
  const id = input.id ?? nextCaseId(s);
  let incident = input.incidentId ? s.incidents.find((i) => i.id === input.incidentId) : routingService.detectIncident(s, input.summary, input.summary.region);
  const individual = priorityService.assess(input.summary, undefined, s);
  if (incident && !incident.caseIds.includes(id)) incident.caseIds.push(id);
  const priority = priorityService.assess(input.summary, incident, s);
  const route = routingService.route(input.summary, incident, s.orgs);
  const c: CaseRecord = {
    id, customerId: input.customerId, createdAt: when, approvedAt: when, channel: input.channel,
    summary: input.summary, status: 'submitted', priority,
    responsibleOrgId: route.suggestedOrgId, departmentId: route.suggestedDepartmentId,
    requiredAction: route.requiredAction, deadline: deadlineFor(s, priority.level, when),
    overdue: false, escalated: false, incidentId: incident?.id, tasks: [], transfers: [],
    routing: { suggestedOrgId: route.suggestedOrgId, suggestedDepartmentId: route.suggestedDepartmentId, rules: route.rules },
    conversation: input.conversation, lastUpdateAt: when, descriptions: 1,
  };
  s.cases.push(c);
  const sys = SYSTEM;
  const cust: Actor = { userId: input.customerId, name: s.users.find((u) => u.id === input.customerId)?.name ?? '', role: 'customer' };
  addEvent(s, id, 'summary_approved', cust, { ar: 'اعتمد العميل ملخص المشكلة', en: 'Customer approved the problem summary' }, true, when);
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
  addEvent(s, id, 'routed', sys, {
    ar: `وُجّهت الحالة إلى ${org.ar}${dept ? ` — ${dept.ar}` : ''} (توجيه آلي تجريبي)`,
    en: `Routed to ${org.en}${dept ? ` — ${dept.en}` : ''} (prototype automatic routing)`,
  }, true, when);
  notify(s, { recipient: input.customerId, caseId: id, tone: 'success', at: when,
    title: { ar: 'تم إنشاء جواز حالتك', en: 'Your Case Passport was created' },
    body: { ar: `رقم حالتك ${id}. الجهة المسؤولة: ${org.ar}.`, en: `Your case number is ${id}. Responsible: ${org.en}.` } });
  notify(s, { recipient: c.responsibleOrgId, caseId: id, tone: priority.level === 'critical' ? 'critical' : 'info', at: when,
    title: { ar: `حالة واردة جديدة ${id}`, en: `New incoming case ${id}` },
    body: { ar: `${input.summary.title} — أولوية ${PRIORITIES[priority.level].ar}`, en: `${input.summary.title} — ${PRIORITIES[priority.level].en} priority` } });
  return c;
}

/* ------------------------------------------------------------ org actions */
export function accept(s: AppState, caseId: string, actor: Actor, when?: string) {
  const c = getCase(s, caseId); assertResponsible(c, actor); assertActive(c);
  if (c.status !== 'submitted') return;
  const t = at(s, when);
  c.status = 'accepted'; c.acceptedAt = t;
  const last = c.transfers[c.transfers.length - 1];
  if (last && last.toOrgId === actor.orgId && !last.acceptedAt) last.acceptedAt = t;
  const org = orgName(s, actor.orgId);
  addEvent(s, caseId, 'accepted', actor, { ar: `${org.ar} — استلام الحالة وقبول المسؤولية`, en: `${org.en} — case received, responsibility accepted` }, true, t);
  addEvent(s, caseId, 'jurisdiction_confirmed', actor, { ar: 'تأكيد أن الحالة ضمن اختصاص الجهة', en: 'Confirmed the case is within jurisdiction' }, false, t);
  notify(s, { recipient: c.customerId, caseId, tone: 'info', at: t,
    title: { ar: 'استلمت الجهة حالتك دون الحاجة إلى إعادة شرح المشكلة', en: 'Your case was received — no need to explain again' },
    body: { ar: `${org.ar} استلمت جواز الحالة ${caseId} بكامل تفاصيله.`, en: `${org.en} received Case Passport ${caseId} with full details.` } });
}

export function startProcessing(s: AppState, caseId: string, actor: Actor, when?: string) {
  const c = getCase(s, caseId); assertResponsible(c, actor); assertActive(c);
  if (c.status === 'submitted') accept(s, caseId, actor, when);
  if (c.status === 'in_progress') return;
  const t = at(s, when);
  c.status = 'in_progress';
  const org = orgName(s, actor.orgId);
  addEvent(s, caseId, 'processing_started', actor, { ar: `${org.ar} — بدء الإجراء المطلوب`, en: `${org.en} — processing started` }, true, t);
  notify(s, { recipient: c.customerId, caseId, tone: 'info', at: t,
    title: { ar: 'بدأت معالجة حالتك', en: 'Work on your case has started' },
    body: { ar: `${org.ar} بدأت العمل على حالتك ${caseId}.`, en: `${org.en} started working on case ${caseId}.` } });
}

export function addUpdate(s: AppState, caseId: string, actor: Actor, text: string, customerVisible: boolean, when?: string) {
  const c = getCase(s, caseId); assertActive(c);
  const involved = c.responsibleOrgId === actor.orgId || c.tasks.some((t) => t.orgId === actor.orgId);
  if (!involved) throw new WaslError({ ar: 'لا تملك جهتك صلاحية التحديث على هذه الحالة', en: 'Your organization cannot update this case' });
  if (!text.trim()) throw new WaslError({ ar: 'اكتب نص التحديث', en: 'Write the update text' });
  const org = orgName(s, actor.orgId);
  addEvent(s, caseId, 'progress_update', actor, { ar: `${org.ar}: ${text}`, en: `${org.en}: ${text}` }, customerVisible, when);
  if (customerVisible) notify(s, { recipient: c.customerId, caseId, tone: 'info', at: when,
    title: { ar: 'تم تحديث حالة طلبك', en: 'Your case was updated' }, body: { ar: text, en: text } });
}

export function createTask(s: AppState, caseId: string, actor: Actor, t: { orgId: string; departmentId?: string; action: string; assignee: string; deadlineHours: number }, kind: CaseTask['kind'] = 'internal', when?: string) {
  const c = getCase(s, caseId); assertActive(c);
  if (kind === 'internal') assertResponsible(c, actor);
  if (!t.action.trim()) throw new WaslError({ ar: 'حدّد الإجراء المطلوب', en: 'Specify the required action' });
  const now = at(s, when);
  const task: CaseTask = {
    id: uid('tk'), orgId: t.orgId, departmentId: t.departmentId, action: t.action, assignee: t.assignee || '—',
    deadline: hoursFrom(now, t.deadlineHours), status: 'open', createdAt: now, createdByOrgId: actor.orgId ?? '', kind, updates: [],
  };
  c.tasks.push(task);
  const dept = deptName(s, t.orgId, t.departmentId);
  const org = orgName(s, t.orgId);
  addEvent(s, caseId, 'task_created', actor, {
    ar: `مهمة جديدة لـ ${org.ar}${dept ? ` — ${dept.ar}` : ''}: ${t.action}`,
    en: `New task for ${org.en}${dept ? ` — ${dept.en}` : ''}: ${t.action}`,
  }, false, now);
  if (t.orgId !== actor.orgId) notify(s, { recipient: t.orgId, caseId, tone: 'info', at: now,
    title: { ar: `مهمة تنسيق جديدة على ${caseId}`, en: `New coordination task on ${caseId}` }, body: { ar: t.action, en: t.action } });
  return task;
}

export function requestCooperation(s: AppState, caseId: string, actor: Actor, t: { orgId: string; action: string; deadlineHours: number; reason: string }, when?: string) {
  const c = getCase(s, caseId); assertResponsible(c, actor); assertActive(c);
  if (t.orgId === actor.orgId) throw new WaslError({ ar: 'اختر جهة أخرى للتعاون', en: 'Choose another organization' });
  if (!t.reason.trim()) throw new WaslError({ ar: 'اذكر سبب طلب التعاون', en: 'State the reason for cooperation' });
  const org = orgName(s, t.orgId);
  const task = createTask(s, caseId, actor, { orgId: t.orgId, action: t.action, assignee: org.ar, deadlineHours: t.deadlineHours, departmentId: orgOf(s, t.orgId)?.departments[0]?.id }, 'cooperation', when);
  task.updates.push({ at: task.createdAt, by: actor.name, text: t.reason });
  addEvent(s, caseId, 'cooperation_requested', actor, {
    ar: `طُلب تعاون ${org.ar} ضمن جواز الحالة نفسه — ${t.reason}`,
    en: `Cooperation requested from ${org.en} within the same Case Passport — ${t.reason}`,
  }, true, when);
  notify(s, { recipient: c.customerId, caseId, tone: 'info', at: when,
    title: { ar: 'تم تحديث حالة طلبك', en: 'Your case was updated' },
    body: { ar: `تم إشراك ${org.ar} في معالجة حالتك بكامل تفاصيلها.`, en: `${org.en} has been involved in your case with full details.` } });
}

export function updateTask(s: AppState, caseId: string, taskId: string, actor: Actor, patch: { status?: CaseTask['status']; note?: string }, when?: string) {
  const c = getCase(s, caseId); assertActive(c);
  const task = c.tasks.find((t) => t.id === taskId);
  if (!task) throw new WaslError({ ar: 'المهمة غير موجودة', en: 'Task not found' });
  if (actor.orgId !== task.orgId && actor.orgId !== c.responsibleOrgId)
    throw new WaslError({ ar: 'هذه المهمة مسندة لجهة أخرى', en: 'This task belongs to another organization' });
  const now = at(s, when);
  if (patch.note?.trim()) task.updates.push({ at: now, by: actor.name, text: patch.note.trim() });
  const org = orgName(s, task.orgId);
  if (patch.status && patch.status !== task.status) {
    task.status = patch.status;
    if (patch.status === 'done') {
      addEvent(s, caseId, 'task_completed', actor, { ar: `${org.ar} أكملت مهمتها: ${task.action}`, en: `${org.en} completed its task: ${task.action}` }, true, now);
      if (task.orgId !== c.responsibleOrgId) notify(s, { recipient: c.responsibleOrgId, caseId, tone: 'success', at: now,
        title: { ar: `اكتملت مهمة التنسيق على ${caseId}`, en: `Coordination task completed on ${caseId}` }, body: { ar: `${org.ar}: ${task.action}`, en: `${org.en}: ${task.action}` } });
      const remaining = c.tasks.filter((x) => x.status !== 'done').length;
      if (remaining) addEvent(s, caseId, 'task_updated', SYSTEM, { ar: `تبقّت ${remaining} مهمة قبل إمكانية إغلاق الحالة`, en: `${remaining} task(s) remain before the case can be resolved` }, false, now);
    } else {
      addEvent(s, caseId, 'task_updated', actor, { ar: `${org.ar}: المهمة "${task.action}" أصبحت قيد التنفيذ`, en: `${org.en}: task "${task.action}" is now in progress` }, false, now);
    }
  } else if (patch.note?.trim()) {
    addEvent(s, caseId, 'task_updated', actor, { ar: `${org.ar} — تحديث على المهمة: ${patch.note.trim()}`, en: `${org.en} — task update: ${patch.note.trim()}` }, false, now);
  }
}

export function transfer(s: AppState, caseId: string, actor: Actor, toOrgId: string, reason: string, when?: string) {
  const c = getCase(s, caseId); assertResponsible(c, actor); assertActive(c);
  if (!reason.trim()) throw new WaslError({ ar: 'سبب النقل مطلوب لتوثيق المسؤولية', en: 'A reason is required to document responsibility' });
  if (toOrgId === c.responsibleOrgId) throw new WaslError({ ar: 'اختر جهة مختلفة', en: 'Choose a different organization' });
  const now = at(s, when);
  const from = c.responsibleOrgId;
  c.transfers.push({ at: now, fromOrgId: from, toOrgId, reason: reason.trim(), by: actor.name });
  const target = orgOf(s, toOrgId)!;
  const dept = target.departments.find((d) => d.id === (c.summary.service === 'billing' ? 'billing' : 'network')) ?? target.departments[0];
  c.responsibleOrgId = toOrgId; c.departmentId = dept?.id; c.requiredAction = actionFor(dept?.id);
  c.status = 'submitted'; c.acceptedAt = undefined; c.overdue = false;
  c.deadline = deadlineFor(s, c.priority.level, now);
  const f = orgName(s, from), to = orgName(s, toOrgId);
  addEvent(s, caseId, 'transferred', actor, {
    ar: `نُقلت الحالة من ${f.ar} إلى ${to.ar} بكامل سياقها — السبب: ${reason.trim()}`,
    en: `Case transferred from ${f.en} to ${to.en} with full context — reason: ${reason.trim()}`,
  }, true, now);
  notify(s, { recipient: c.customerId, caseId, tone: 'info', at: now,
    title: { ar: 'تم تحديث حالة طلبك', en: 'Your case was updated' },
    body: { ar: `انتقلت حالتك إلى ${to.ar} بكامل تفاصيلها، ولن تحتاج إلى إعادة شرح المشكلة.`, en: `Your case moved to ${to.en} with all details — you won’t need to explain again.` } });
  notify(s, { recipient: toOrgId, caseId, tone: 'info', at: now,
    title: { ar: `حالة محوّلة إليكم ${caseId}`, en: `Case transferred to you ${caseId}` }, body: { ar: `من ${f.ar}: ${reason.trim()}`, en: `From ${f.en}: ${reason.trim()}` } });
}

export function correctRouting(s: AppState, caseId: string, actor: Actor, toOrgId: string, departmentId: string | undefined, reason: string, when?: string) {
  const c = getCase(s, caseId); assertActive(c);
  if (!reason.trim()) throw new WaslError({ ar: 'اذكر سبب تصحيح التوجيه', en: 'State the reason for the correction' });
  if (actor.role !== 'system' && actor.orgId !== c.responsibleOrgId) assertResponsible(c, actor);
  const now = at(s, when);
  c.routing.corrected = { at: now, by: actor.name, reason: reason.trim(), fromOrgId: c.responsibleOrgId, fromDepartmentId: c.departmentId };
  if (toOrgId !== c.responsibleOrgId) { transfer(s, caseId, actor, toOrgId, reason, now); }
  c.departmentId = departmentId ?? c.departmentId; c.requiredAction = actionFor(c.departmentId);
  const d = deptName(s, c.responsibleOrgId, c.departmentId);
  addEvent(s, caseId, 'routing_corrected', actor, {
    ar: `صحّح الموظف التوجيه الآلي ← ${orgName(s, c.responsibleOrgId).ar}${d ? ` — ${d.ar}` : ''}. السبب: ${reason.trim()}`,
    en: `Staff corrected the automatic routing → ${orgName(s, c.responsibleOrgId).en}${d ? ` — ${d.en}` : ''}. Reason: ${reason.trim()}`,
  }, false, now);
}

export function resolve(s: AppState, caseId: string, actor: Actor, text: string, when?: string) {
  const c = getCase(s, caseId); assertResponsible(c, actor); assertActive(c);
  const open = c.tasks.filter((t) => t.status !== 'done');
  if (open.length) throw new WaslError({
    ar: `لا يمكن حل الحالة: توجد ${open.length} مهمة غير مكتملة لدى ${[...new Set(open.map((t) => orgName(s, t.orgId).ar))].join('، ')}`,
    en: `Cannot resolve: ${open.length} task(s) still open at ${[...new Set(open.map((t) => orgName(s, t.orgId).en))].join(', ')}`,
  });
  if (!text.trim()) throw new WaslError({ ar: 'اكتب تفاصيل الحل', en: 'Describe the resolution' });
  const now = at(s, when);
  if (c.status === 'submitted') { c.acceptedAt = now; }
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

/* ---------------------------------------------------------- deadlines */
export function markOverdue(s: AppState, c: CaseRecord, when?: string) {
  const now = at(s, when);
  c.overdue = true;
  const org = orgName(s, c.responsibleOrgId);
  addEvent(s, c.id, 'overdue', SYSTEM, { ar: `تجاوزت ${org.ar} المهلة المحددة دون إغلاق الحالة`, en: `${org.en} exceeded the assigned deadline` }, true, now);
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
    const total = dl - new Date(c.transfers.at(-1)?.at ?? c.createdAt).getTime();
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
  if (actor.role !== 'regulator') throw new WaslError({ ar: 'متاح للجهة المنظمة فقط', en: 'Regulator only' });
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
