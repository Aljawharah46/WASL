/**
 * PROTOTYPE SIMULATION — rule-based priority classification, routing and
 * shared-outage clustering. These are transparent demonstration rules, not
 * verified AI predictions.
 */
import type { AppState, CaseRecord, CaseSummary, GovCaseMeta, Incident, L, Organization, PriorityAssessment, Region, RoutingRecommendation } from '../../types';
import type { PriorityService, RoutingService } from '../contracts';
import { REGIONS, SERVICES } from '../../lib/labels';
import { uid } from '../../lib/utils';

const SEVERITY: Record<string, number> = { full_outage: 3, intermittent: 2, degraded: 1, billing: 1, other: 1 };

export function incidentImpact(inc: Incident, state: AppState) {
  const sigs = state.signals.filter((s) => inc.signalIds.includes(s.id));
  const cases = state.cases.filter((c) => inc.caseIds.includes(c.id));
  const regions = new Set<Region>([...sigs.map((s) => s.region), ...cases.map((c) => c.summary.region).filter(Boolean) as Region[]]);
  const affected = sigs.reduce((a, s) => a + s.reports, 0) + cases.length;
  return { affected, regions: [...regions], signals: sigs, cases };
}

export const priorityService: PriorityService = {
  assess(summary: CaseSummary, incident: Incident | undefined, state: AppState): PriorityAssessment {
    const severity = SEVERITY[summary.symptom ?? 'other'] ?? 1;
    let affected = 1, regions = 1;
    if (incident) { const imp = incidentImpact(incident, state); affected = Math.max(1, imp.affected); regions = Math.max(1, imp.regions.length); }
    const aScore = affected >= 1000 ? 3 : affected >= 100 ? 2 : affected >= 10 ? 1 : 0;
    const rScore = regions >= 3 ? 3 : regions === 2 ? 2 : 0;
    const score = severity + aScore + rScore;
    const level = score >= 7 ? 'critical' : score >= 4 ? 'high' : 'normal';
    const reasons: L[] = [
      { ar: `شدة التأثير: ${severity}/3`, en: `Severity of impact: ${severity}/3` },
      { ar: `عدد المتضررين المقدّر: ${affected.toLocaleString('en')}`, en: `Estimated affected customers: ${affected.toLocaleString('en')}` },
      { ar: `النطاق الجغرافي: ${regions} ${regions > 1 ? 'مناطق' : 'منطقة'}`, en: `Geographic scope: ${regions} region${regions > 1 ? 's' : ''}` },
    ];
    if (incident) reasons.push({ ar: 'مرتبطة ببلاغات متشابهة قد تشير إلى عطل مشترك', en: 'Linked to similar complaints that may indicate a shared outage' });
    else reasons.push({ ar: 'مشكلة فردية — لم تُرصد بلاغات مشابهة', en: 'Individual issue — no similar complaints detected' });
    return { level, score, affected, regions, severity, reasons };
  },
};

/**
 * Government-entity cases: the same transparent scoring, using what the IT team reported.
 * severity (full / partial, backup line) + affected users + geographic scope + service criticality.
 * Hospitals, emergency and security services are critical: never below "high". Contract value or
 * payment is NOT an input — priority follows impact only.
 */
export function govPriority(gov: GovCaseMeta, incident: Incident | undefined, state: AppState): PriorityAssessment {
  const severity = gov.outage === 'full' ? 3 : gov.backup === 'yes' ? 1 : 2;
  const affected = Math.max(1, gov.affectedUsers);
  const regions = incident ? Math.max(1, incidentImpact(incident, state).regions.length) : 1;
  const aScore = affected >= 1000 ? 3 : affected >= 100 ? 2 : affected >= 10 ? 1 : 0;
  const rScore = regions >= 3 ? 3 : regions === 2 ? 2 : 0;
  const cScore = gov.critical ? 2 : 0;
  const score = severity + aScore + rScore + cScore;
  let level: PriorityAssessment['level'] = score >= 7 ? 'critical' : score >= 4 ? 'high' : 'normal';
  if (gov.critical && level === 'normal') level = 'high';
  const reasons: L[] = [
    { ar: `شدة التأثير: ${severity}/3 (${gov.outage === 'full' ? 'انقطاع كامل' : 'انقطاع جزئي'}${gov.backup === 'yes' ? '، الخط الاحتياطي يعمل' : gov.backup === 'no' ? '، الخط الاحتياطي لا يعمل' : ''})`,
      en: `Severity of impact: ${severity}/3 (${gov.outage === 'full' ? 'full outage' : 'partial outage'}${gov.backup === 'yes' ? ', backup line working' : gov.backup === 'no' ? ', backup line down' : ''})` },
    { ar: `عدد المستخدمين المتأثرين تقريبًا: ${affected.toLocaleString('en')}`, en: `Approximate affected users: ${affected.toLocaleString('en')}` },
    { ar: `النطاق الجغرافي: ${regions} ${regions > 1 ? 'مناطق' : 'منطقة'}`, en: `Geographic scope: ${regions} region${regions > 1 ? 's' : ''}` },
    gov.critical
      ? { ar: 'تصنيف الخدمة: خدمة حرجة (+2، ولا تقل عن «عالية»)', en: 'Service classification: critical service (+2, never below “high”)' }
      : { ar: 'تصنيف الخدمة: غير حرجة', en: 'Service classification: not critical' },
    { ar: 'لا تتأثر الأولوية بقيمة العقد أو الدفع', en: 'Priority is never affected by contract value or payment' },
  ];
  if (incident) reasons.push({ ar: 'ضمن حادثة واحدة تجمع عدة مواقع لدى المزود نفسه', en: 'Part of one incident grouping several sites of the same provider' });
  return { level, score, affected, regions, severity, reasons };
}

const DEPT_ACTION: Record<string, L> = {
  network: { ar: 'تشخيص العطل على مستوى الشبكة وإعادة الخدمة', en: 'Diagnose the network-level fault and restore service' },
  field: { ar: 'فحص الخط والأجهزة لدى العميل وإصلاح العطل', en: 'Inspect the customer line/equipment and fix the fault' },
  billing: { ar: 'مراجعة الرسوم المعترض عليها والرد على العميل', en: 'Review the disputed charge and respond to the customer' },
  radio: { ar: 'فحص التغطية في موقع العميل ومعالجة الضعف', en: 'Check coverage at the customer location and fix it' },
  care: { ar: 'مراجعة الحالة والتواصل مع العميل', en: 'Review the case and contact the customer' },
  mediation: { ar: 'متابعة الوساطة بين الجهات المعنية حتى حل المشكلة', en: 'Mediate between the organizations involved until the problem is solved' },
  routing: { ar: 'تحديد الجهة المختصة بالحالة (مراجعة فريق عمليات وصل)', en: 'Determine the competent organization (WASL operations review)' },
  backbone: { ar: 'فحص الشبكة الرئيسية ومعالجة العطل', en: 'Inspect backbone network and remediate' },
  fiber: { ar: 'صيانة كابلات الألياف المتأثرة', en: 'Repair affected fiber cables' },
};
export const actionFor = (dept?: string): L => DEPT_ACTION[dept ?? 'care'] ?? DEPT_ACTION.care;

export const routingService: RoutingService = {
  route(summary, incident, orgs: Organization[]) {
    const rules: L[] = [];
    const provider = orgs.find((o) => o.id === summary.providerId && o.type === 'provider');
    if (!provider || !provider.handles.includes(summary.service)) {
      // Never default to an intermediary just because the provider is unknown: WASL operations hold the case for review.
      rules.push({ ar: 'لم يُحدَّد مقدم الخدمة بوضوح ← مراجعة بشرية لدى فريق عمليات وصل (لا يُوجَّه إلى جهة وساطة افتراضيًا)', en: 'Provider not clearly identified → human review by WASL operations (no default routing to an intermediary)' });
      return { suggestedOrgId: 'wasl-ops', suggestedDepartmentId: 'routing', rules, requiredAction: actionFor('routing'), confident: false };
    }
    rules.push({ ar: `الخدمة (${SERVICES[summary.service].ar}) يقدمها ${provider.name.ar} ← الجهة المسؤولة`, en: `Service (${SERVICES[summary.service].en}) is provided by ${provider.name.en} → responsible organization` });
    let dept: string;
    if (summary.service === 'enterprise') { dept = ['network', 'backbone', 'fiber'].find((d) => provider.departments.some((x) => x.id === d)) ?? provider.departments[0].id; rules.push({ ar: 'عطل في اتصال مؤسسة أو جهة بموجب عقد ← فريق الشبكات لدى المزود', en: 'Contracted government connectivity fault → provider network team' }); }
    else if (summary.service === 'billing') { dept = 'billing'; rules.push({ ar: 'اعتراض مالي ← قسم الفوترة', en: 'Financial dispute → Billing' }); }
    else if (incident) { dept = provider.departments.some((d) => d.id === 'network') ? 'network' : 'radio'; rules.push({ ar: 'مرتبطة بعطل مشترك محتمل ← فريق الشبكات', en: 'Linked to a possible shared outage → Network team' }); }
    else if (summary.service === 'mobile_network') { dept = provider.departments.some((d) => d.id === 'radio') ? 'radio' : 'network'; rules.push({ ar: 'مشكلة تغطية فردية ← فريق الشبكة/التغطية', en: 'Individual coverage issue → Network/coverage team' }); }
    else if (summary.symptom === 'full_outage' || summary.symptom === 'intermittent') { dept = provider.departments.some((d) => d.id === 'field') ? 'field' : 'network'; rules.push({ ar: 'انقطاع فردي متكرر ← الدعم الفني الميداني', en: 'Individual recurring outage → Field technical support' }); }
    else { dept = 'care'; rules.push({ ar: 'لا يوجد مؤشر فني محدد ← خدمة العملاء', en: 'No specific technical indicator → Customer care' }); }
    if (!provider.departments.some((d) => d.id === dept)) dept = 'care';
    return { suggestedOrgId: provider.id, suggestedDepartmentId: dept, rules, requiredAction: actionFor(dept), confident: true };
  },

  recommendAfterRejection(state, c, text, fromOrgId) {
    const rules: L[] = [];
    const reviews = c.reviews ?? [];
    const declined = new Set<string>([fromOrgId, ...reviews.filter((r) => r.kind !== 'collaboration' && r.kind !== 'unclear').map((r) => r.fromOrgId ?? '')]);
    const eligible = state.orgs.filter((o) => o.type === 'provider' && o.handles.includes(c.summary.service) && !declined.has(o.id));
    const mentioned = mentionedOrgs(state.orgs.filter((o) => o.type === 'provider' || o.type === 'intermediary'), text).filter((o) => o.id !== fromOrgId);
    const mentionedEligible = mentioned.filter((o) => eligible.some((e) => e.id === o.id));
    if (mentionedEligible.length === 1) {
      const o = mentionedEligible[0];
      rules.push({ ar: `ذكر سبب طلب إعادة الإسناد ${o.name.ar}، وهي تقدّم خدمة ${SERVICES[c.summary.service].ar} ولم يسبق أن طلبت إعادة إسناد الحالة`, en: `The reassignment reason names ${o.name.en}, which provides ${SERVICES[c.summary.service].en} and has not asked to reassign the case` });
      return { orgId: o.id, departmentId: deptFor(o, c), confident: true, rules };
    }
    if (mentioned.length > 1) rules.push({ ar: 'ذُكرت أكثر من جهة في سبب طلب إعادة الإسناد ← التوصية غير قاطعة', en: 'Several organizations are named in the reason → not conclusive' });
    if (mentioned.some((o) => o.type === 'intermediary')) rules.push({ ar: 'لا تُسند الحالات آليًا إلى جهات الوساطة', en: 'Cases are never routed to intermediaries automatically' });
    const p = c.summary.providerId;
    if (p && p !== fromOrgId && eligible.some((e) => e.id === p) && !mentioned.length) {
      const o = eligible.find((e) => e.id === p)!;
      rules.push({ ar: `مقدم الخدمة المسجّل في الملخص المعتمد هو ${o.name.ar}`, en: `The approved summary names ${o.name.en} as the provider` });
      return { orgId: o.id, departmentId: deptFor(o, c), confident: true, rules };
    }
    if (eligible.length === 1) {
      rules.push({ ar: `جهة مؤهلة واحدة متبقية (${eligible[0].name.ar}) — تحتاج تأكيدًا بشريًا`, en: `One eligible organization left (${eligible[0].name.en}) — needs human confirmation` });
      return { orgId: eligible[0].id, departmentId: deptFor(eligible[0], c), confident: false, rules };
    }
    rules.push(eligible.length
      ? { ar: `${eligible.length} جهات مؤهلة لهذه الخدمة ولا يوجد مؤشر قاطع ← مراجعة بشرية`, en: `${eligible.length} eligible organizations and no conclusive indicator → human review` }
      : { ar: 'لا توجد جهة مؤهلة لم تطلب إعادة إسناد الحالة ← مراجعة موظف وصل', en: 'No eligible organization that has not asked to reassign the case → WASL staff review' });
    return { confident: false, rules };
  },

  recommendCollaboration(state, c, text, fromOrgId) {
    const rules: L[] = [];
    const candidates = state.orgs.filter((o) => (o.type === 'provider' || o.type === 'intermediary') && o.id !== fromOrgId);
    const mentioned = mentionedOrgs(candidates, text);
    if (mentioned.length === 1) {
      rules.push({ ar: `طلب التعاون يحدد ${mentioned[0].name.ar} صراحةً`, en: `The request explicitly names ${mentioned[0].name.en}` });
      return { orgId: mentioned[0].id, departmentId: mentioned[0].departments[0]?.id, confident: true, rules };
    }
    const infra = /ألياف|كابل|بنية تحتية|البنية|شبكة رئيسية|fib(er|re)|cable|backbone|infrastructure/i.test(text);
    const nitaq = candidates.find((o) => o.id === 'nitaq');
    if (!mentioned.length && infra && c.summary.service === 'home_internet' && nitaq) {
      rules.push({ ar: 'الطلب يخص البنية التحتية المشتركة للإنترنت المنزلي ← جهة البنية التحتية', en: 'Request concerns shared home-internet infrastructure → infrastructure organization' });
      return { orgId: nitaq.id, departmentId: 'fiber', confident: true, rules };
    }
    rules.push({ ar: 'تعذّر تحديد الجهة المتعاونة بقواعد قاطعة ← مراجعة فريق عمليات وصل', en: 'The collaborating organization could not be determined conclusively → WASL operations review' });
    return { confident: false, rules };
  },

  detectIncident(state, summary, region) {
    // government cases are grouped by site in govOps (one incident per provider across the entity's sites)
    if (!summary.providerId || summary.service === 'billing' || summary.service === 'other' || summary.service === 'enterprise') return undefined;
    if (!['full_outage', 'intermittent'].includes(summary.symptom ?? '')) return undefined;
    const open = state.incidents.find((i) => i.status !== 'resolved' && i.providerId === summary.providerId && i.service === summary.service);
    if (open) return open;
    // look for similar signals in the last 72h across ≥ 2 regions
    const since = Date.now() - 72 * 3600_000;
    const sims = state.signals.filter((s) => s.providerId === summary.providerId && s.service === summary.service && new Date(s.at).getTime() > since);
    const regions = new Set([...sims.map((s) => s.region), region].filter(Boolean));
    if (sims.length >= 2 && regions.size >= 2) {
      const inc: Incident = {
        id: `INC-${1100 + state.incidents.length}`,
        providerId: summary.providerId, service: summary.service,
        title: { ar: `${SERVICES[summary.service].ar} — بلاغات متشابهة في عدة مناطق`, en: `${SERVICES[summary.service].en} — similar complaints in several regions` },
        detectedAt: new Date().toISOString(), signalIds: sims.map((s) => s.id), caseIds: [], status: 'monitoring',
      };
      state.incidents.push(inc);
      return inc;
    }
    return undefined;
  },
};

/** Organizations named in free text (Arabic or English full/short names). */
function mentionedOrgs(orgs: Organization[], text: string) {
  const v = text.toLowerCase();
  return orgs.filter((o) => [o.name.ar, o.short.ar, o.name.en, o.short.en].some((n) => n && v.includes(n.toLowerCase())));
}
function deptFor(o: Organization, c: CaseRecord) {
  const want = c.summary.service === 'billing' ? 'billing' : c.summary.service === 'mobile_network' ? 'radio' : 'network';
  return (o.departments.find((d) => d.id === want) ?? o.departments.find((d) => d.id === 'network') ?? o.departments[0])?.id;
}
export type { RoutingRecommendation };

export const regionLabel = (r?: Region) => (r ? REGIONS[r] : REGIONS.other);
export const newSignalId = () => uid('sig');
