/**
 * Seeded demonstration scenario — FICTIONAL data only.
 * History is generated through the same lifecycle functions as live actions,
 * with timestamps relative to the moment the demo is (re)seeded.
 */
import type { AppState, CaseSummary, ComplaintSignal, Region, ServiceType } from '../types';
import type { Actor } from '../services/contracts';
import { ORGS, USERS } from './orgs';
import * as ops from '../services/mock/caseOps';
import { hoursAgo } from '../lib/utils';

export const SEED_VERSION = 5;

/**
 * Upgrade stored demo data from version 4 in place: add the WASL operations organization and
 * reviewer account and the new (optional) review fields. Existing cases, events, tasks and
 * transfers are kept exactly as they are — nothing is deleted or re-routed.
 */
export function migrateState(old: AppState): AppState | null {
  if (old.version !== 4) return null;
  const s = structuredClone(old);
  for (const o of ORGS) if (!s.orgs.some((x) => x.id === o.id)) s.orgs.push(structuredClone(o));
  for (const u of USERS) if (!s.users.some((x) => x.id === u.id)) s.users.push(structuredClone(u));
  for (const c of s.cases) c.reviews ??= [];
  s.version = SEED_VERSION;
  return s;
}

const sm = (p: Partial<CaseSummary> & { title: string; service: ServiceType; region: Region }): CaseSummary => ({
  description: p.title, providerId: undefined, startTime: 'لم يحدده العميل', frequency: 'لم يحدده العميل', impact: '—',
  previousContact: 'لم يسبق التواصل مع مقدم الخدمة', additional: 'لا توجد', ...p,
});

export function buildSeed(): AppState {
  const s: AppState = {
    version: SEED_VERSION,
    seededAt: new Date().toISOString(),
    users: structuredClone(USERS),
    orgs: structuredClone(ORGS),
    cases: [], events: [], notifications: [], signals: [], incidents: [], drafts: {},
    settings: { deadlineHours: { critical: 4, high: 24, normal: 72 }, warnAtFraction: 0.25 },
    idSeq: 24817,
  };
  const actor = (id: string): Actor => { const u = s.users.find((x) => x.id === id)!; return { userId: u.id, name: u.name, role: u.role, orgId: u.orgId }; };
  const khalid = actor('u-khalid'), layan = actor('u-layan'), majed = actor('u-majed'), sultan = actor('u-sultan'), abdullah = actor('u-abdullah'), hind = actor('u-hind'), rayan = actor('u-rayan');
  const acc = (id: string, a: Actor, when: string) => ops.accept(s, id, a, true, when);
  const reviewId = (id: string) => s.cases.find((c) => c.id === id)!.reviews!.find((r) => r.status === 'pending')!.id;
  const H = hoursAgo;

  /* ---------- complaint signals (other channels) → shared-outage detection ---------- */
  const sig = (id: string, providerId: string, service: ServiceType, symptom: ComplaintSignal['symptom'], region: Region, reports: number, h: number): ComplaintSignal =>
    ({ id, providerId, service, symptom, region, reports, at: H(h) });
  s.signals.push(
    sig('sig-ruh', 'sahab', 'home_internet', 'full_outage', 'riyadh', 1240, 5.5),
    sig('sig-jed', 'sahab', 'home_internet', 'full_outage', 'jeddah', 860, 5),
    sig('sig-dmm', 'sahab', 'home_internet', 'full_outage', 'dammam', 410, 4.5),
    sig('sig-mak', 'sahab', 'home_internet', 'full_outage', 'makkah', 530, 4),
    sig('sig-ofq-jed', 'ofoq', 'mobile_network', 'intermittent', 'jeddah', 140, 21),
  );
  s.incidents.push(
    {
      id: 'INC-1093', providerId: 'sahab', service: 'home_internet', status: 'monitoring', detectedAt: H(4),
      title: { ar: 'انقطاع الإنترنت المنزلي — عملاء سحاب للاتصالات في عدة مناطق', en: 'Home internet outage — Sahab Telecom customers in several regions' },
      signalIds: ['sig-ruh', 'sig-jed', 'sig-dmm', 'sig-mak'], caseIds: [],
    },
    {
      id: 'INC-1088', providerId: 'ofoq', service: 'mobile_network', status: 'monitoring', detectedAt: H(20.5),
      title: { ar: 'انقطاع المكالمات — أفق موبايل في نطاق محدود بجدة', en: 'Dropped calls — Ofoq Mobile, limited area in Jeddah' },
      signalIds: ['sig-ofq-jed'], caseIds: [],
    },
  );

  /* ---------- shared outage cluster: Riyadh, Jeddah, Dammam, Makkah ---------- */
  const outage = (region: Region, desc: string) => sm({
    title: 'انقطاع متكرر في الإنترنت المنزلي', description: desc, service: 'home_internet', providerId: 'sahab', region,
    symptom: 'full_outage', startTime: 'اليوم', frequency: 'متكرر — على مدار اليوم', impact: 'انقطاع تام', previousContact: 'تواصل مع مقدم الخدمة دون حل',
  });
  ops.createCase(s, { id: 'WSL-30552', customerId: 'c-fahad', channel: 'seed', conversation: [], when: H(3), incidentId: 'INC-1093',
    summary: outage('riyadh', 'الإنترنت مقطوع تمامًا في البيت من الظهر، والراوتر يعطي ضوء أحمر.') });
  acc('WSL-30552', khalid, H(2.7));
  ops.startProcessing(s, 'WSL-30552', khalid, H(2.6));
  ops.createTask(s, 'WSL-30552', khalid, { orgId: 'sahab', departmentId: 'network', action: 'عزل العطل في الشبكة الإقليمية وتحديد نقطة الانقطاع', assignee: 'فريق الشبكات — المناوبة', deadlineHours: 3 }, 'internal', H(2.5));
  ops.updateTask(s, 'WSL-30552', s.cases.at(-1)!.tasks[0].id, khalid, { status: 'in_progress', note: 'رُصد تذبذب في أحد مسارات الربط الرئيسية' }, H(2));
  ops.addUpdate(s, 'WSL-30552', khalid, 'نعمل على عطل يؤثر على عدة مناطق، وسنوافيك بالتحديثات.', true, H(1.9));
  // collaboration routed by WASL's rules (infrastructure keywords → infrastructure organization); ownership stays with Sahab
  ops.requestCollaboration(s, 'WSL-30552', khalid, { need: 'فحص مسار الألياف الرئيسي المغذي لمنطقة الرياض', reason: 'التذبذب في مسار ربط رئيسي ضمن البنية التحتية المشتركة', deadlineHours: 6 }, H(1.8));

  ops.createCase(s, { id: 'WSL-30561', customerId: 'c-reem', channel: 'seed', conversation: [], when: H(2.5), incidentId: 'INC-1093',
    summary: outage('jeddah', 'النت ينقطع عندنا كل شوي من الصباح وما يرجع إلا بعد ساعة.') });
  acc('WSL-30561', khalid, H(2.2));
  ops.createCase(s, { id: 'WSL-30574', customerId: 'c-omar', channel: 'seed', conversation: [], when: H(2), incidentId: 'INC-1093',
    summary: outage('dammam', 'لا يوجد اتصال بالإنترنت في المنزل منذ ساعات.') });
  ops.createCase(s, { id: 'WSL-30588', customerId: 'c-amal', channel: 'seed', conversation: [], when: H(1.5), incidentId: 'INC-1093',
    summary: outage('makkah', 'انقطع الإنترنت المنزلي فجأة، وأعدت تشغيل الراوتر بدون فائدة.') });

  /* ---------- localized mobile issue (high) ---------- */
  ops.createCase(s, { id: 'WSL-29840', customerId: 'c-sara', channel: 'seed', conversation: [], when: H(20), incidentId: 'INC-1088',
    summary: sm({ title: 'انقطاع المكالمات على شبكة الجوال', description: 'المكالمات تنقطع بعد دقيقة تقريبًا داخل البيت في حي الصفا.', service: 'mobile_network', providerId: 'ofoq', region: 'jeddah', symptom: 'intermittent', startTime: 'منذ 3 أيام', frequency: 'متكرر — في المنزل', impact: 'انقطاع متقطع، في المنزل' }) });
  acc('WSL-29840', majed, H(18.2));
  ops.startProcessing(s, 'WSL-29840', majed, H(18));
  ops.addUpdate(s, 'WSL-29840', majed, 'تم رصد ضعف في أحد مواقع البث بالحي، وجدولة زيارة فنية.', true, H(12));

  /* ---------- provider unknown → WASL operations review → assigned, accepted by the receiver ---------- */
  ops.createCase(s, { id: 'WSL-29711', customerId: 'c-omar', channel: 'seed', conversation: [], when: H(50),
    summary: sm({ title: 'اعتراض على رسوم في الفاتورة', description: 'ظهرت رسوم تجوال 340 ريال وأنا ما سافرت.', service: 'billing', region: 'dammam', symptom: 'billing', impact: 'مبلغ 340 ريال', startTime: 'فاتورة الشهر الماضي', previousContact: 'تواصل مع مقدم الخدمة دون حل', previousRef: '553201' }) });
  ops.decideReview(s, 'WSL-29711', reviewId('WSL-29711'), rayan, { outcome: 'other', orgId: 'madar', justification: 'رقم البلاغ السابق 553201 صادر عن مدار نت، والرسوم المعترض عليها من فاتورتها' }, H(48));
  acc('WSL-29711', sultan, H(47));
  ops.startProcessing(s, 'WSL-29711', sultan, H(40));
  ops.addUpdate(s, 'WSL-29711', sultan, 'نراجع سجل الاستخدام المرتبط برسوم التجوال.', true, H(30));

  /* ---------- overdue + escalated (awaiting regulator review) ---------- */
  ops.createCase(s, { id: 'WSL-29655', customerId: 'c-turki', channel: 'seed', conversation: [], when: H(80),
    summary: sm({ title: 'بطء في الإنترنت المنزلي', description: 'السرعة أقل بكثير من الباقة خصوصًا في الليل.', service: 'home_internet', providerId: 'sahab', region: 'riyadh', symptom: 'degraded', startTime: 'منذ أسبوع', frequency: 'متكرر — غالبًا في الليل', impact: 'بطء في الاتصال' }) });
  acc('WSL-29655', khalid, H(70));
  ops.markOverdue(s, s.cases.find((c) => c.id === 'WSL-29655')!, H(8));

  /* ---------- provider not identified → held by WASL operations (pending review) ---------- */
  ops.createCase(s, { id: 'WSL-30120', customerId: 'c-reem', channel: 'seed', conversation: [], when: H(5),
    summary: sm({ title: 'مشكلة في خدمة اتصالات', description: 'خدمة الإنترنت المتنقل متوقفة بعد نقل الرقم بين شركتين ولا أعرف أي جهة مسؤولة.', service: 'other', region: 'jeddah', symptom: 'other', startTime: 'منذ يومين', previousContact: 'تواصل مع مقدم الخدمة دون حل' }) });

  /* ---------- billing dispute between two providers → reviewer assigns the mediation platform ---------- */
  ops.createCase(s, { id: 'WSL-30215', customerId: 'c-sara', channel: 'seed', conversation: [], when: H(28),
    summary: sm({ title: 'رسوم مكررة بعد نقل الرقم', description: 'بعد نقل رقمي بين شركتين صارت الشركتان تطالبانني بفاتورة الشهر نفسه.', service: 'billing', region: 'jeddah', symptom: 'billing', impact: 'مطالبتان بمبلغ 180 ريال', previousContact: 'تواصل مع الشركتين دون حل' }) });
  ops.decideReview(s, 'WSL-30215', reviewId('WSL-30215'), rayan, { outcome: 'other', orgId: 'rabet', justification: 'نزاع فوترة بين مقدمَي خدمة بعد نقل الرقم يتطلب وساطة بين الطرفين، وليس جهة مجهولة' }, H(27));
  acc('WSL-30215', abdullah, H(26));
  ops.startProcessing(s, 'WSL-30215', abdullah, H(25.5));
  ops.addUpdate(s, 'WSL-30215', abdullah, 'تواصلنا مع الشركتين لتحديد الفترة التي تخص كل منهما.', true, H(20));

  /* ---------- rejection with a clear destination → proposed to Sahab; Madar stays accountable until Sahab decides ---------- */
  ops.createCase(s, { id: 'WSL-30630', customerId: 'c-turki', channel: 'seed', conversation: [], when: H(4),
    summary: sm({ title: 'انقطاع في الإنترنت المنزلي', description: 'الإنترنت مقطوع منذ الصباح والراوتر مطفأ الأضواء.', service: 'home_internet', providerId: 'madar', region: 'riyadh', symptom: 'full_outage', frequency: 'مستمر' }) });
  ops.reject(s, 'WSL-30630', sultan, 'رقم الخدمة المذكور في الملخص يتبع سحاب للاتصالات وليس لدينا اشتراك بهذا الرقم', 'تم التحقق من نظام المشتركين: لا يوجد حساب مطابق', H(3.5));

  ops.createCase(s, { id: 'WSL-30302', customerId: 'c-fahad', channel: 'seed', conversation: [], when: H(22),
    summary: sm({ title: 'اعتراض على رسوم في الفاتورة', description: 'تم خصم رسوم خدمة إضافية لم أطلبها.', service: 'billing', providerId: 'sahab', region: 'riyadh', symptom: 'billing', impact: 'مبلغ 49 ريال' }) });
  acc('WSL-30302', khalid, H(20));

  ops.createCase(s, { id: 'WSL-29944', customerId: 'c-yousef', channel: 'seed', conversation: [], when: H(30),
    summary: sm({ title: 'بطء في الإنترنت المنزلي', description: 'الإنترنت بطيء جدًا وقت الذروة.', service: 'home_internet', providerId: 'madar', region: 'madinah', symptom: 'degraded', frequency: 'متكرر — غالبًا في المساء' }) });
  acc('WSL-29944', sultan, H(26.2));
  ops.startProcessing(s, 'WSL-29944', sultan, H(26));
  // scope review after acceptance: no conclusive destination → WASL operations review (Madar stays accountable)
  ops.requestScopeReview(s, 'WSL-29944', sultan, 'القياسات تشير إلى أن البطء في الشبكة المغذية للحي وليس في خدمتنا', 'قياس السرعة عند نقطة التوزيع أقل من 30% من الباقة', H(6));

  /* ---------- resolved history (for regulator statistics) ---------- */
  const D = (d: number) => H(d * 24);
  ops.createCase(s, { id: 'WSL-28977', customerId: 'u-noura', channel: 'text', conversation: [], when: D(12),
    summary: sm({ title: 'اعتراض على رسوم في الفاتورة', description: 'رسوم باقة بيانات إضافية لم أشترك فيها.', service: 'billing', providerId: 'ofoq', region: 'riyadh', symptom: 'billing', impact: 'مبلغ 75 ريال', startTime: 'فاتورة أكتوبر' }) });
  acc('WSL-28977', majed, D(11.8));
  ops.startProcessing(s, 'WSL-28977', majed, D(11.8));
  ops.resolve(s, 'WSL-28977', majed, 'تم إلغاء الرسوم وإعادة 75 ريال إلى رصيد العميل.', D(11));

  ops.createCase(s, { id: 'WSL-29502', customerId: 'c-sara', channel: 'seed', conversation: [], when: D(5),
    summary: sm({ title: 'اعتراض على رسوم في الفاتورة', description: 'تكرر خصم رسوم الباقة مرتين.', service: 'billing', providerId: 'ofoq', region: 'jeddah', symptom: 'billing' }) });
  acc('WSL-29502', majed, D(4.9));
  ops.startProcessing(s, 'WSL-29502', majed, D(4.9));
  ops.resolve(s, 'WSL-29502', majed, 'تم استرداد المبلغ المكرر.', D(3));

  ops.createCase(s, { id: 'WSL-29433', customerId: 'c-yousef', channel: 'seed', conversation: [], when: D(6),
    summary: sm({ title: 'انقطاع في الإنترنت المنزلي', description: 'انقطاع كامل للإنترنت في الحي كله.', service: 'home_internet', providerId: 'madar', region: 'madinah', symptom: 'full_outage', frequency: 'مستمر' }) });
  acc('WSL-29433', sultan, D(5.9));
  ops.startProcessing(s, 'WSL-29433', sultan, D(5.9));
  ops.requestCooperation(s, 'WSL-29433', sultan, { orgId: 'nitaq', action: 'إصلاح قطع في كابل الألياف المغذي للحي', deadlineHours: 24, reason: 'العطل في البنية التحتية المشتركة وليس لدى مدار نت' }, D(5.8));
  const t29433 = s.cases.find((c) => c.id === 'WSL-29433')!.tasks[0].id;
  ops.updateTask(s, 'WSL-29433', t29433, layan, { status: 'done', note: 'تم إصلاح الكابل وإعادة الخدمة' }, D(5));
  ops.resolve(s, 'WSL-29433', sultan, 'عادت الخدمة بعد إصلاح الكابل من قبل نطاق للبنية التحتية.', D(4.8));

  ops.createCase(s, { id: 'WSL-29380', customerId: 'c-amal', channel: 'seed', conversation: [], when: D(8),
    summary: sm({ title: 'ضعف خدمة شبكة الجوال', description: 'الإنترنت في الجوال بطيء في الحرم.', service: 'mobile_network', providerId: 'sahab', region: 'makkah', symptom: 'degraded' }) });
  acc('WSL-29380', khalid, D(7.9));
  ops.startProcessing(s, 'WSL-29380', khalid, D(7.9));
  ops.resolve(s, 'WSL-29380', khalid, 'تمت زيادة سعة الموقع وتحسن الأداء.', D(7));

  ops.createCase(s, { id: 'WSL-29310', customerId: 'c-turki', channel: 'seed', conversation: [], when: D(9),
    summary: sm({ title: 'انقطاع في الإنترنت المنزلي', description: 'الإنترنت مقطوع والشركة قالت راجع الجهة الثانية.', service: 'home_internet', providerId: 'sahab', region: 'riyadh', symptom: 'full_outage' }) });
  // rejection naming another provider → central routing proposes Madar automatically → Madar accepts
  ops.reject(s, 'WSL-29310', khalid, 'رقم الخدمة مسجل لدى مدار نت وليس لدى سحاب', undefined, D(8.9));
  acc('WSL-29310', sultan, D(8.8));
  ops.startProcessing(s, 'WSL-29310', sultan, D(8.7));
  ops.resolve(s, 'WSL-29310', sultan, 'تم استبدال جهاز الإنهاء البصري وعادت الخدمة.', D(8));

  ops.createCase(s, { id: 'WSL-29205', customerId: 'c-omar', channel: 'seed', conversation: [], when: D(10),
    summary: sm({ title: 'انعدام تغطية شبكة الجوال', description: 'ما فيه شبكة نهائيًا في الحي.', service: 'mobile_network', providerId: 'ofoq', region: 'dammam', symptom: 'full_outage' }) });
  acc('WSL-29205', majed, D(9.9));
  ops.startProcessing(s, 'WSL-29205', majed, D(9.8));
  ops.markOverdue(s, s.cases.find((c) => c.id === 'WSL-29205')!, D(8.9));
  ops.regulatorReview(s, 'WSL-29205', hind, 'تأخر غير مبرر؛ يُطلب تقرير بأسباب التأخير.', true, D(8.5));
  ops.resolve(s, 'WSL-29205', majed, 'تمت إعادة تشغيل موقع البث بعد استبدال وحدة الطاقة.', D(8));

  // older seeded notifications are already read; live demo actions create new unread ones
  const cutoff = Date.now() - 6 * 3600_000;
  for (const n of s.notifications) if (new Date(n.at).getTime() < cutoff || n.recipient.startsWith('c-')) n.read = true;
  for (const n of s.notifications) if (n.recipient === 'u-noura') n.read = true;
  s.events.sort((a, b) => a.at.localeCompare(b.at));
  return s;
}
