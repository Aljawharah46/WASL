import type { AppState, User } from '../../types';
import type { AssistantService, AuthService, CaseService, NotificationService } from '../contracts';
import { store } from '../../store/store';
import * as ops from './caseOps';
import { createGovCase } from './govOps';
import * as intelOps from './intelligenceOps';
import { buildSummary, greeting, step } from '../assistant/engine';
import { uid } from '../../lib/utils';
import { appKey, appStorage } from '../../demo/demoMode';

/* ------------------------------------------------------------------ cases */
export const caseService: CaseService = {
  createFromSummary({ customer, summary, conversation, channel }) {
    let created!: ReturnType<typeof ops.createCase>;
    store.update((s) => {
      // Duplicate protection: a draft can be approved exactly once (approving deletes it).
      if (!s.drafts[customer.id]) throw new ops.WaslError({ ar: 'تم اعتماد هذا الملخص مسبقًا أو لم يعد متاحًا.', en: 'This summary was already approved or is no longer available.' });
      created = ops.createCase(s, { customerId: customer.id, summary, conversation, channel });
      delete s.drafts[customer.id];
    });
    return created;
  },
  createGovCase(input) {
    let created!: ReturnType<typeof ops.createCase>;
    store.update((s) => {
      const u = s.users.find((x) => x.id === input.userId);
      // service-layer check (prototype): only the entity's own government account can raise its cases
      if (!u || u.role !== 'government' || u.orgId !== input.entityId) throw new ops.WaslError({ ar: 'لا تملك صلاحية رفع حالة لهذه الجهة', en: 'You cannot raise a case for this entity' });
      created = createGovCase(s, input);
    });
    return created;
  },
  // every mutation runs inside store.update: if a rule or permission check throws, nothing is saved
  accept: (id, a, confirmed) => store.update((s) => ops.accept(s, id, a, confirmed)),
  reject: (id, a, reason, evidence) => store.update((s) => ops.reject(s, id, a, reason, evidence)),
  requestScopeReview: (id, a, reason, evidence) => store.update((s) => ops.requestScopeReview(s, id, a, reason, evidence)),
  startProcessing: (id, a) => store.update((s) => ops.startProcessing(s, id, a)),
  addUpdate: (id, a, text, vis) => store.update((s) => ops.addUpdate(s, id, a, text, vis)),
  requestCollaboration: (id, a, t) => store.update((s) => ops.requestCollaboration(s, id, a, t)),
  updateTask: (id, tid, a, p) => store.update((s) => ops.updateTask(s, id, tid, a, p)),
  resolve: (id, a, text) => store.update((s) => ops.resolve(s, id, a, text)),
  decideReview: (id, rid, a, d) => store.update((s) => ops.decideReview(s, id, rid, a, d)),
  answerInfoRequest: (id, rid, a, answer) => store.update((s) => ops.answerInfoRequest(s, id, rid, a, answer)),
  regulatorReview: (id, a, note, plan) => store.update((s) => ops.regulatorReview(s, id, a, note, plan)),
  simulateOverdue: (id) => store.update((s) => {
    const c = s.cases.find((x) => x.id === id);
    if (!c || c.status === 'resolved') return;
    c.deadline = new Date(Date.now() - 60_000).toISOString();
    ops.runDeadlineCheck(s);
  }),
  runDeadlineCheck: () => {
    // only write when something would change, to avoid needless re-renders/storage writes
    const s = store.get();
    const now = Date.now();
    const needs = s.cases.some((c) => {
      if (c.status === 'resolved' || c.overdue) return false;
      const dl = new Date(c.deadline).getTime(), start = new Date(c.createdAt).getTime();
      if (dl < now) return true;
      return dl - now < (dl - start) * s.settings.warnAtFraction && !s.events.some((e) => e.caseId === c.id && e.type === 'deadline_warning' && new Date(e.at).getTime() > start);
    });
    if (needs) store.update((d) => ops.runDeadlineCheck(d));
  },
  customerAddInfo: (id, a, text) => store.update((s) => ops.customerAddInfo(s, id, a, text)),
  rateResolution: (id, a, score, comment) => store.update((s) => ops.rateResolution(s, id, a, score, comment)),
  markRead: (recipients, caseId) => store.update((s) => {
    for (const n of s.notifications) if (recipients.includes(n.recipient) && (!caseId || n.caseId === caseId)) n.read = true;
  }),
};

/* ---------------------------------------------------------- notifications */
export const notificationService: NotificationService = {
  push: (s, n) => ops.notify(s, n),
  forRecipient: (s: AppState, recipients: string[]) =>
    s.notifications.filter((n) => recipients.includes(n.recipient)).sort((a, b) => b.at.localeCompare(a.at)),
};

/* ------------------------------------------------------------------- auth */
/** Namespaced in demo mode (sessionStorage), so a demo never changes the normal sign-in. */
export const SESSION_KEY = appKey('wasl.prototype.session');
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const err = (ar: string, en: string) => new ops.WaslError({ ar, en });

/** DEMO AUTHENTICATION — plain-text demo passwords in LocalStorage. NOT production security. */
export const authService: AuthService = {
  async login(email, password) {
    await delay(350);
    const u = store.get().users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
    if (!u || u.password !== password) throw err('البريد الإلكتروني أو كلمة المرور غير صحيحة', 'Incorrect email or password');
    appStorage?.setItem(SESSION_KEY, u.id);
    return u;
  },
  async register({ name, email, password, region }) {
    await delay(400);
    if (store.get().users.some((x) => x.email.toLowerCase() === email.trim().toLowerCase())) throw err('هذا البريد مسجل مسبقًا', 'This email is already registered');
    const u: User = { id: uid('u'), role: 'customer', name: name.trim(), email: email.trim(), password, region, phoneMasked: '05• ••• ••••', services: [] };
    store.update((s) => { s.users.push(u); });
    appStorage?.setItem(SESSION_KEY, u.id);
    return u;
  },
  logout() { appStorage?.removeItem(SESSION_KEY); },
  currentUserId() { try { return appStorage?.getItem(SESSION_KEY) ?? null; } catch { return null; } },
  async loginAsDemo(email) {
    const u = store.get().users.find((x) => x.email === email);
    if (!u) throw err('حساب العرض غير موجود', 'Demo account not found');
    appStorage?.setItem(SESSION_KEY, u.id);
    return u;
  },
};

/* -------------------------------------------------------------- assistant */
export const mockAssistant: AssistantService = {
  label: { ar: 'محاكاة: محرك حوار قائم على قواعد (ليس نموذج ذكاء اصطناعي)', en: 'Simulation: rule-based dialogue engine (not an AI model)' },
  greeting,
  async respond(state, text, ctx) {
    await delay(550 + Math.random() * 450);
    return step(state, text, ctx);
  },
  summarize: buildSummary,
};

/* ------------------------------------------------------ WASL Intelligence */
type IntelActor = Parameters<typeof intelOps.setDemoPlan>[1];
export const intelligenceService = {
  setDemoPlan: (a: IntelActor, plan: 'core' | 'intelligence') => store.update((s) => intelOps.setDemoPlan(s, a, plan)),
  setWeatherSimulation: (a: IntelActor, on: boolean) => store.update((s) => intelOps.setWeatherSimulation(s, a, on)),
  requestCoordination: (a: IntelActor, input: intelOps.NewCoordination, risk: Parameters<typeof intelOps.requestCoordination>[3]) => {
    let id = '';
    store.update((s) => { id = intelOps.requestCoordination(s, a, input, risk).id; });
    return id;
  },
  acknowledge: (id: string, a: IntelActor) => store.update((s) => intelOps.acknowledgeCoordination(s, id, a)),
  startReview: (id: string, a: IntelActor) => store.update((s) => intelOps.startCoordinationReview(s, id, a)),
  report: (id: string, a: IntelActor, outcome: 'action_taken' | 'no_action_needed', text: string) => store.update((s) => intelOps.reportCoordination(s, id, a, outcome, text)),
  close: (id: string, a: IntelActor) => store.update((s) => intelOps.closeCoordination(s, id, a)),
};
