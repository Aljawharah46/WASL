/**
 * Demo-mode scenario (FICTIONAL). The normal seed — including the government hospital scenario,
 * unchanged — plus a few recording-ready additions:
 *  - WSL-24817: Noura's case, ONE accountable owner (Sahab) with Rabet (intermediary) collaborating
 *    inside the same Case Passport;
 *  - a pending reassignment request from Sahab awaiting WASL operations review;
 *  - the shared severe-weather SIMULATION switched on, so weather forecasts do not depend on the
 *    real sky on recording day (it is labelled as a simulation everywhere it is shown);
 *  - one preventive coordination request from the hospital to its provider, already acknowledged.
 * Built only with the same lifecycle functions as live actions. Used ONLY in demo mode.
 */
import type { AppState } from '../types';
import type { Actor } from '../services/contracts';
import { buildSeed, sm } from '../data/seed';
import * as ops from '../services/mock/caseOps';
import { acknowledgeCoordination, intel, requestCoordination, startCoordinationReview } from '../services/mock/intelligenceOps';
import { assessRisk } from '../services/intelligence/engine';
import { simulatedSevereWeather, sitePoints } from '../services/intelligence/weatherData';
import { hoursAgo } from '../lib/utils';

export const DEMO_CASE_ID = 'WSL-24817';

export function buildDemoSeed(nowMs = Date.now()): AppState {
  const s = buildSeed();
  const actor = (id: string): Actor => { const u = s.users.find((x) => x.id === id)!; return { userId: u.id, name: u.name, role: u.role, orgId: u.orgId }; };
  const khalid = actor('u-khalid'), abdullah = actor('u-abdullah');
  const H = hoursAgo;

  /* ---------- WSL-24817: provider owns, intermediary collaborates ----------
   Linked to the shared Sahab outage (INC-1093), so it is critical (4 h): it is raised 2.4 h before the
   scenario time so it is in progress and on time — never overdue in a recording (see rebaseTimestamps). */
  ops.createCase(s, {
    id: DEMO_CASE_ID, customerId: 'u-noura', channel: 'text', when: H(2.4),
    conversation: [],
    summary: sm({
      title: 'انقطاع متكرر في الإنترنت المنزلي ورسوم ترقية مكررة',
      description: 'منذ ترقية باقة الألياف ينقطع الإنترنت المنزلي كل مساء، وظهرت رسوم الترقية مرتين في الفاتورة (مرة من سحاب ومرة عبر منصة الدفع لدى رابط).',
      service: 'home_internet', providerId: 'sahab', region: 'riyadh', symptom: 'intermittent',
      startTime: 'منذ 4 أيام', frequency: 'متكرر — كل مساء', impact: 'انقطاع متقطع + مبلغ 99 ريال مكرر',
      previousContact: 'تواصل مع مقدم الخدمة دون حل', previousRef: '771045',
    }),
  });
  ops.accept(s, DEMO_CASE_ID, khalid, true, H(2.3));
  ops.startProcessing(s, DEMO_CASE_ID, khalid, H(2.25));
  ops.createTask(s, DEMO_CASE_ID, khalid, { orgId: 'sahab', departmentId: 'network', action: 'فحص منفذ الألياف ومستوى الإشارة لدى العميلة بعد الترقية', assignee: 'فريق الشبكات — المناوبة', deadlineHours: 8 }, 'internal', H(2.2));
  ops.requestCooperation(s, DEMO_CASE_ID, khalid, {
    orgId: 'rabet', action: 'مطابقة رسوم الترقية المكررة بين فاتورة سحاب وعملية الدفع لدى رابط', deadlineHours: 24,
    reason: 'إحدى عمليتي الخصم تمت عبر منصة رابط، ولا يمكن لسحاب إلغاؤها وحدها',
  }, H(2.1));
  const c = s.cases.find((x) => x.id === DEMO_CASE_ID)!;
  const internal = c.tasks.find((t) => t.orgId === 'sahab')!;
  const coop = c.tasks.find((t) => t.orgId === 'rabet')!;
  ops.updateTask(s, DEMO_CASE_ID, internal.id, khalid, { status: 'in_progress', note: 'رُصد انخفاض في مستوى الإشارة الضوئية عند منفذ العميلة' }, H(1.6));
  ops.updateTask(s, DEMO_CASE_ID, coop.id, abdullah, { status: 'in_progress', note: 'تم تحديد عملية الدفع المكررة (99 ريال) وطلب عكسها من بوابة الدفع' }, H(1.1));
  ops.addUpdate(s, DEMO_CASE_ID, khalid, 'نعمل على تحسين الإشارة في منفذك، ومنصة رابط تراجع الرسوم المكررة ضمن الحالة نفسها. سنبلغك بكل تحديث.', true, H(0.8));

  /* ---------- pending reassignment request (Sahab → WASL operations review) ---------- */
  ops.startProcessing(s, 'WSL-30302', khalid, H(19));
  ops.requestScopeReview(s, 'WSL-30302', khalid, 'الخدمة الإضافية المعترض عليها مفوترة عبر منصة رابط وليست من باقات سحاب', 'رمز الخدمة في الفاتورة يعود لاشتراك طرف ثالث', H(1.2));

  // new case numbers continue after the demo case
  s.idSeq = Math.max(s.idSeq, 24851);

  /* ---------- severe-weather simulation (labelled) + one preventive request ---------- */
  const st = intel(s);
  st.weatherSimulation = { anchor: new Date(Math.floor(nowMs / 3_600_000) * 3_600_000).toISOString(), by: 'سيناريو العرض التجريبي' };
  try {
    const gov = s.users.find((u) => u.id === 'u-gov-it')!;
    const provA = s.users.find((u) => u.id === 'u-prov-a')!;
    const points = sitePoints((s.gov ?? []).flatMap((e) => e.sites));
    const weather = simulatedSevereWeather(points, new Date(st.weatherSimulation.anchor).getTime());
    const result = assessRisk(s, { now: nowMs, weather });
    const entity = (s.gov ?? []).find((e) => e.id === gov.orgId)!;
    const risk = result.forecasts.find((r) => r.kind === 'weather' && entity.sites.some((x) => r.affected.siteIds.includes(x.id) && x.services.some((v) => v.providerId === provA.orgId)));
    const site = risk && entity.sites.find((x) => risk.affected.siteIds.includes(x.id) && x.services.some((v) => v.providerId === provA.orgId));
    if (risk && site) {
      const t0 = new Date(nowMs - 40 * 60_000).toISOString();
      const req = requestCoordination(s, { id: gov.id, name: gov.name, role: gov.role, orgId: gov.orgId }, {
        riskId: risk.id, siteId: site.id, providerId: provA.orgId!, asks: ['verify_route', 'standby_team'],
        note: 'نرجو التحقق من مسار الألياف المغذي للموقع وتجهيز فريق ميداني خلال نافذة الغبار المتوقعة.',
      }, risk, t0);
      const pa = { id: provA.id, name: provA.name, role: provA.role, orgId: provA.orgId };
      acknowledgeCoordination(s, req.id, pa, new Date(nowMs - 25 * 60_000).toISOString());
      startCoordinationReview(s, req.id, pa, new Date(nowMs - 20 * 60_000).toISOString());
    }
  } catch { /* the scenario still works without the sample request */ }

  // unread items for the recording: everything from the last few hours addressed to the demo accounts
  const recent = nowMs - 8 * 3600_000;
  for (const n of s.notifications) if (new Date(n.at).getTime() >= recent && n.recipient !== 'u-noura' && !n.recipient.startsWith('c-')) n.read = false;
  for (const n of s.notifications) if (n.recipient === 'u-noura' && n.caseId === DEMO_CASE_ID) n.read = new Date(n.at).getTime() < nowMs - 1.5 * 3600_000;

  s.events.sort((a, b) => a.at.localeCompare(b.at));
  return s;
}
