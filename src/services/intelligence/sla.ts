/**
 * WASL Intelligence — SLA BREACH RISK (rule-based, explainable, stage-aware).
 *
 * The remaining time of an open case depends on the stage it is in NOW:
 *   reassignment pending → transfer decision + acceptance + full processing (receiving organization)
 *   awaiting acceptance  → rest of the acceptance stage + full processing
 *   accepted, not started→ full processing
 *   in progress          → rest of the processing stage only
 * "Rest of a stage" = typical stage duration − time already spent in it, but never less than a quarter
 * of the typical duration (a stage that has overrun still needs some time to finish).
 * Typical = median, pessimistic = 80th percentile of the organization's stage durations: synthetic
 * samples plus the durations of cases resolved in the live demo data.
 * A case is at risk when the expected (or pessimistic) finish falls after its deadline.
 * Cases already past their deadline are DETECTED breaches and are not forecast here.
 */
import type { AppState, CaseRecord, L, Priority } from '../../types';
import { SERVICES } from '../../lib/labels';
import { DEFAULT_SAMPLES, PRIORITY_SCALE, STAGE_SAMPLES, type StageSamples } from '../../data/intelligence/stageBaselines';
import { levelFor, median, quantile, round1 } from './stats';
import type { DataSource, RiskAssessment, RiskFactor } from './types';

const HOUR = 3_600_000;
export const SLA_THRESHOLDS = { watch: 2, elevated: 3, high: 5 } as const;
export const SLA_MAX_POINTS = 10;

export type CaseStage = 'reassignment' | 'acceptance' | 'accepted' | 'processing';

const hrs = (a: string | number, b: string | number) => (new Date(b).getTime() - new Date(a).getTime()) / HOUR;
const lastEvent = (s: AppState, caseId: string, type: string) =>
  s.events.filter((e) => e.caseId === caseId && e.type === type).map((e) => e.at).sort().at(-1);

/** Which past cases are comparable: same kind (institutional or individual) and, for individual cases, same priority. */
export interface CaseClass { institutional: boolean; priority: Priority }
const classOf = (c: CaseRecord): CaseClass => ({ institutional: !!c.gov, priority: c.priority.level });
const sameClass = (c: CaseRecord, k: CaseClass) => !!c.gov === k.institutional && (k.institutional || c.priority.level === k.priority);

/**
 * Stage durations (hours) of one organization for one class of case: synthetic samples (scaled by
 * priority for individual cases) + durations of comparable cases resolved in the demo data.
 */
export function stageBaseline(s: AppState, orgId: string, k: CaseClass = { institutional: false, priority: 'normal' }) {
  const base: StageSamples = STAGE_SAMPLES[orgId] ?? DEFAULT_SAMPLES;
  const scale = k.institutional ? 1 : PRIORITY_SCALE[k.priority];
  const syn: StageSamples = { accept: base.accept.map((x) => x * scale), process: base.process.map((x) => x * scale), transfer: base.transfer };
  const obs: StageSamples = { accept: [], process: [], transfer: [] };
  for (const c of s.cases) {
    for (const t of c.transfers) if (t.toOrgId === orgId && t.acceptedAt) obs.transfer.push(hrs(t.at, t.acceptedAt));
    if (c.status !== 'resolved' || !c.resolution || c.responsibleOrgId !== orgId || !sameClass(c, k)) continue;
    if (!c.transfers.length && c.acceptedAt) obs.accept.push(hrs(c.createdAt, c.acceptedAt));
    const start = lastEvent(s, c.id, 'processing_started') ?? c.acceptedAt;
    if (start) obs.process.push(hrs(start, c.resolution.at));
  }
  const ok = (xs: number[]) => xs.filter((x) => Number.isFinite(x) && x >= 0);
  const merged = { accept: [...syn.accept, ...ok(obs.accept)], process: [...syn.process, ...ok(obs.process)], transfer: [...syn.transfer, ...ok(obs.transfer)] };
  const q = (xs: number[]) => ({ median: median(xs), p80: quantile(xs, 0.8) });
  return {
    accept: q(merged.accept), process: q(merged.process), transfer: q(merged.transfer),
    observed: obs.accept.length + obs.process.length + obs.transfer.length,
    synthetic: !STAGE_SAMPLES[orgId] ? 'default' as const : 'org' as const,
  };
}

/** Share of the organization's resolved demo cases closed before their deadline (null below 3 cases). */
export function onTimeRate(s: AppState, orgId: string) {
  const done = s.cases.filter((c) => c.responsibleOrgId === orgId && c.resolution);
  if (done.length < 3) return null;
  return done.filter((c) => c.resolution!.at <= c.deadline).length / done.length;
}

export function caseStage(s: AppState, c: CaseRecord): { stage: CaseStage; since: string } {
  if (c.pendingTransfer) return { stage: 'reassignment', since: c.pendingTransfer.at };
  const review = c.reviews?.find((r) => r.status === 'pending');
  if (review) return { stage: 'reassignment', since: review.openedAt };
  if (c.status === 'submitted') return { stage: 'acceptance', since: lastEvent(s, c.id, 'transferred') ?? c.createdAt };
  if (c.status === 'accepted') return { stage: 'accepted', since: c.acceptedAt ?? c.createdAt };
  return { stage: 'processing', since: lastEvent(s, c.id, 'processing_started') ?? c.acceptedAt ?? c.createdAt };
}

/** Remaining hours from the current stage (typical and pessimistic) and how it was built. */
export function remainingEstimate(s: AppState, c: CaseRecord, now: number) {
  const { stage, since } = caseStage(s, c);
  const elapsed = Math.max(0, (now - new Date(since).getTime()) / HOUR);
  const target = stage === 'reassignment' ? (c.pendingTransfer?.toOrgId ?? c.responsibleOrgId) : c.responsibleOrgId;
  const k = classOf(c);
  const cur = stageBaseline(s, c.responsibleOrgId, k);
  const next = stageBaseline(s, target, k);
  const rest = (typ: number) => Math.max(typ - elapsed, typ * 0.25);
  let typical: number, pessimistic: number;
  switch (stage) {
    case 'reassignment':
      typical = rest(next.transfer.median) + next.accept.median + next.process.median;
      pessimistic = Math.max(next.transfer.p80 - elapsed, next.transfer.p80 * 0.25) + next.accept.p80 + next.process.p80;
      break;
    case 'acceptance':
      typical = rest(cur.accept.median) + cur.process.median;
      pessimistic = Math.max(cur.accept.p80 - elapsed, cur.accept.p80 * 0.25) + cur.process.p80;
      break;
    case 'accepted':
      typical = cur.process.median; pessimistic = cur.process.p80;
      break;
    default:
      typical = rest(cur.process.median);
      pessimistic = Math.max(cur.process.p80 - elapsed, cur.process.p80 * 0.25);
  }
  return { stage, since, elapsed, typical, pessimistic, baseline: cur, target, targetBaseline: next };
}

const STAGE_LABEL: Record<CaseStage, L> = {
  reassignment: { ar: 'بانتظار قرار إعادة الإسناد', en: 'awaiting a reassignment decision' },
  acceptance: { ar: 'بانتظار قبول الجهة', en: 'awaiting acceptance' },
  accepted: { ar: 'مقبولة ولم تبدأ المعالجة', en: 'accepted, processing not started' },
  processing: { ar: 'قيد المعالجة', en: 'in progress' },
};

const h1 = (n: number) => round1(n).toLocaleString('en');

export function slaForecasts(s: AppState, now: number): RiskAssessment[] {
  const out: RiskAssessment[] = [];
  for (const c of s.cases) {
    if (c.status === 'resolved' || c.overdue) continue;
    const deadline = new Date(c.deadline).getTime();
    if (deadline <= now) continue; // already breached → detected, not a forecast

    const est = remainingEstimate(s, c, now);
    const leftH = (deadline - now) / HOUR;
    const totalH = (deadline - new Date(c.createdAt).getTime()) / HOUR;
    const bufferH = leftH - est.typical;
    const factors: RiskFactor[] = [];
    const src: DataSource = est.baseline.observed ? 'demo_cases' : 'synthetic_baselines';

    if (bufferH < 0) factors.push({ id: 'expected_late', points: 4, source: src, label: {
      ar: `الإنهاء المتوقع بعد ${h1(est.typical)} ساعة، والمتبقي على المهلة ${h1(leftH)} ساعة`,
      en: `Expected to finish in ${h1(est.typical)} h, with ${h1(leftH)} h left before the deadline`,
    } });
    else if (est.pessimistic > leftH) factors.push({ id: 'pessimistic_late', points: 2, source: src, label: {
      ar: `في الحالات الأبطأ لهذه الجهة (${h1(est.pessimistic)} ساعة) تتجاوز المهلة المتبقية (${h1(leftH)} ساعة)`,
      en: `In this organization's slower cases (${h1(est.pessimistic)} h) it would exceed the time left (${h1(leftH)} h)`,
    } });
    if (bufferH >= 0 && bufferH < totalH * 0.15) factors.push({ id: 'thin_buffer', points: 1, source: src, label: {
      ar: `هامش ضيق: ${h1(bufferH)} ساعة فقط بعد الإنهاء المتوقع`, en: `Thin margin: only ${h1(bufferH)} h after the expected finish`,
    } });
    if (est.stage === 'acceptance' && est.elapsed > est.baseline.accept.p80) factors.push({ id: 'slow_accept', points: 1, source: src, label: {
      ar: `لم تُقبل بعد منذ ${h1(est.elapsed)} ساعة (المعتاد ${h1(est.baseline.accept.median)} ساعة)`,
      en: `Not accepted after ${h1(est.elapsed)} h (usually ${h1(est.baseline.accept.median)} h)`,
    } });
    if (est.stage === 'reassignment') factors.push({ id: 'reassignment', points: 1, source: 'demo_cases', label: {
      ar: 'طلب إعادة إسناد أو مراجعة اختصاص قيد الانتظار — المهلة الأصلية لا تتمدد', en: 'A reassignment or routing review is pending — the original deadline does not extend',
    } });
    const openTasks = c.tasks.filter((t) => t.status !== 'done' && t.orgId !== c.responsibleOrgId);
    if (openTasks.length) factors.push({ id: 'dependencies', points: 1, source: 'demo_cases', label: {
      ar: `تعتمد على ${openTasks.length} مهمة مفتوحة لدى جهات متعاونة`, en: `Depends on ${openTasks.length} open task(s) at collaborating organizations`,
    } });
    const rate = onTimeRate(s, c.responsibleOrgId);
    if (rate !== null && rate < 0.7) factors.push({ id: 'history', points: 1, source: 'demo_cases', label: {
      ar: `أغلقت الجهة ${Math.round(rate * 100)}٪ فقط من حالاتها السابقة ضمن المهلة`, en: `The organization closed only ${Math.round(rate * 100)}% of past cases on time`,
    } });
    if (c.priority.level === 'critical' || c.gov?.critical) factors.push({ id: 'critical', points: 1, source: 'demo_cases', label: {
      ar: c.gov?.critical ? 'خدمة حرجة لدى جهة مستفيدة' : 'أولوية حرجة', en: c.gov?.critical ? 'Critical service at a client organization' : 'Critical priority',
    } });

    // impact factors alone (critical / dependencies) do not make a case "at risk" without a time signal
    const timeSignal = factors.some((f) => ['expected_late', 'pessimistic_late', 'thin_buffer', 'slow_accept'].includes(f.id));
    if (!timeSignal) continue;
    const points = factors.reduce((a, f) => a + f.points, 0);
    const level = levelFor(points, SLA_THRESHOLDS);
    if (level === 'low') continue;

    const actions: L[] = [];
    if (est.stage === 'acceptance') actions.push({ ar: 'قبول الحالة الآن أو تقديم طلب إعادة إسناد مسبب فورًا', en: 'Accept the case now, or submit a reasoned reassignment request immediately' });
    if (est.stage === 'accepted') actions.push({ ar: 'بدء المعالجة وتعيين مسؤول للحالة', en: 'Start processing and assign an owner' });
    if (est.stage === 'processing') actions.push({ ar: 'تخصيص فريق إضافي أو طلب تعاون من الجهة المختصة', en: 'Add staff or request collaboration from the right organization' });
    if (est.stage === 'reassignment') actions.push({ ar: 'تسريع قرار إعادة الإسناد لدى فريق وصل والجهة المستقبلة', en: 'Speed up the reassignment decision with WASL staff and the receiving organization' });
    if (openTasks.length) actions.push({ ar: 'متابعة المهام المفتوحة لدى الجهات المتعاونة', en: 'Follow up the open tasks at collaborating organizations' });
    if (c.gov?.critical) actions.push({ ar: 'إبلاغ الجهة المستفيدة بخطة بديلة ووقت متوقع للإصلاح', en: 'Tell the client organization the fallback plan and expected repair time' });

    out.push({
      id: `sla:${c.id}`,
      kind: 'sla', status: 'forecast', level, points, maxPoints: SLA_MAX_POINTS,
      title: { ar: `خطر تجاوز المهلة — ${c.id}`, en: `Deadline risk — ${c.id}` },
      factors,
      window: { from: new Date(now).toISOString(), to: c.deadline },
      affected: {
        providerIds: c.summary.providerId ? [c.summary.providerId] : [],
        services: [c.summary.service],
        regions: c.summary.region ? [c.summary.region] : [],
        orgIds: [...new Set([c.responsibleOrgId, ...openTasks.map((t) => t.orgId), ...(c.pendingTransfer ? [c.pendingTransfer.toOrgId] : [])])],
        entityIds: c.gov ? [c.gov.entityId] : [],
        siteIds: c.gov ? [c.gov.siteId] : [],
        serviceIds: c.gov ? [c.gov.serviceId] : [],
        caseIds: [c.id],
      },
      actions,
      sources: [...new Set<DataSource>(['synthetic_baselines', 'demo_cases'])],
      limitations: [
        { ar: 'تقدير الوقت المتبقي مبني على مدد المراحل السابقة (عينات افتراضية + حالات العرض) وليس نموذجًا مدرّبًا.', en: 'The remaining-time estimate uses past stage durations (synthetic samples + demo cases), not a trained model.' },
        { ar: 'النقاط مؤشر وليست احتمالًا معايَرًا لتجاوز المهلة.', en: 'Points are an indicator, not a calibrated probability of a breach.' },
      ],
      metrics: {
        stage: est.stage, stageLabelAr: STAGE_LABEL[est.stage].ar, stageLabelEn: STAGE_LABEL[est.stage].en,
        hoursInStage: round1(est.elapsed), expectedRemainingH: round1(est.typical), pessimisticRemainingH: round1(est.pessimistic),
        hoursLeft: round1(leftH), bufferH: round1(bufferH), service: SERVICES[c.summary.service].en,
        typicalAcceptH: round1(est.baseline.accept.median), typicalProcessH: round1(est.baseline.process.median), observedSamples: est.baseline.observed,
      },
    });
  }
  return out;
}
