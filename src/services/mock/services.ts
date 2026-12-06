import type { AppState, User } from '../../types';
import type { AssistantService, AuthService, CaseService, NotificationService } from '../contracts';
import { store } from '../../store/store';
import * as ops from './caseOps';
import { buildSummary, greeting, step } from '../assistant/engine';
import { uid } from '../../lib/utils';

/* ------------------------------------------------------------------ cases */
export const caseService: CaseService = {
  createFromSummary({ customer, summary, conversation, channel }) {
    let created!: ReturnType<typeof ops.createCase>;
    store.update((s) => {
      created = ops.createCase(s, { customerId: customer.id, summary, conversation, channel });
      delete s.drafts[customer.id];
    });
    return created;
  },
  accept: (id, a) => store.update((s) => ops.accept(s, id, a)),
  startProcessing: (id, a) => store.update((s) => ops.startProcessing(s, id, a)),
  addUpdate: (id, a, text, vis) => store.update((s) => ops.addUpdate(s, id, a, text, vis)),
  createTask: (id, a, t) => store.update((s) => { ops.createTask(s, id, a, t); }),
  requestCooperation: (id, a, t) => store.update((s) => ops.requestCooperation(s, id, a, t)),
  updateTask: (id, tid, a, p) => store.update((s) => ops.updateTask(s, id, tid, a, p)),
  transfer: (id, a, to, r) => store.update((s) => ops.transfer(s, id, a, to, r)),
  correctRouting: (id, a, to, d, r) => store.update((s) => ops.correctRouting(s, id, a, to, d, r)),
  resolve: (id, a, text) => store.update((s) => ops.resolve(s, id, a, text)),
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
    const needs = s.cases.some((c) => c.status !== 'resolved' && ((!c.overdue && new Date(c.deadline).getTime() < now) ||
      (!c.overdue && new Date(c.deadline).getTime() - now < (new Date(c.deadline).getTime() - new Date(c.transfers.at(-1)?.at ?? c.createdAt).getTime()) * s.settings.warnAtFraction &&
        !s.events.some((e) => e.caseId === c.id && e.type === 'deadline_warning' && new Date(e.at).getTime() > new Date(c.transfers.at(-1)?.at ?? c.createdAt).getTime()))));
    if (needs) store.update((d) => ops.runDeadlineCheck(d));
  },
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
const SESSION_KEY = 'wasl.prototype.session';
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const err = (ar: string, en: string) => new ops.WaslError({ ar, en });

/** DEMO AUTHENTICATION — plain-text demo passwords in LocalStorage. NOT production security. */
export const authService: AuthService = {
  async login(email, password) {
    await delay(350);
    const u = store.get().users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
    if (!u || u.password !== password) throw err('البريد الإلكتروني أو كلمة المرور غير صحيحة', 'Incorrect email or password');
    localStorage.setItem(SESSION_KEY, u.id);
    return u;
  },
  async register({ name, email, password, region }) {
    await delay(400);
    if (store.get().users.some((x) => x.email.toLowerCase() === email.trim().toLowerCase())) throw err('هذا البريد مسجل مسبقًا', 'This email is already registered');
    const u: User = { id: uid('u'), role: 'customer', name: name.trim(), email: email.trim(), password, region, phoneMasked: '05• ••• ••••', services: [] };
    store.update((s) => { s.users.push(u); });
    localStorage.setItem(SESSION_KEY, u.id);
    return u;
  },
  logout() { localStorage.removeItem(SESSION_KEY); },
  currentUserId() { try { return localStorage.getItem(SESSION_KEY); } catch { return null; } },
  async loginAsDemo(email) {
    const u = store.get().users.find((x) => x.email === email);
    if (!u) throw err('حساب العرض غير موجود', 'Demo account not found');
    localStorage.setItem(SESSION_KEY, u.id);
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
