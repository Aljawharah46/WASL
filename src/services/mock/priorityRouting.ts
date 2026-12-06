/**
 * PROTOTYPE SIMULATION — rule-based priority classification, routing and
 * shared-outage clustering. These are transparent demonstration rules, not
 * verified AI predictions.
 */
import type { AppState, CaseSummary, Incident, L, Organization, PriorityAssessment, Region } from '../../types';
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

const DEPT_ACTION: Record<string, L> = {
  network: { ar: 'تشخيص العطل على مستوى الشبكة وإعادة الخدمة', en: 'Diagnose the network-level fault and restore service' },
  field: { ar: 'فحص الخط والأجهزة لدى العميل وإصلاح العطل', en: 'Inspect the customer line/equipment and fix the fault' },
  billing: { ar: 'مراجعة الرسوم المعترض عليها والرد على العميل', en: 'Review the disputed charge and respond to the customer' },
  radio: { ar: 'فحص التغطية في موقع العميل ومعالجة الضعف', en: 'Check coverage at the customer location and fix it' },
  care: { ar: 'مراجعة الحالة والتواصل مع العميل', en: 'Review the case and contact the customer' },
  mediation: { ar: 'تحديد الجهة المسؤولة وتوجيه الحالة إليها', en: 'Identify the responsible organization and route the case' },
  backbone: { ar: 'فحص الشبكة الرئيسية ومعالجة العطل', en: 'Inspect backbone network and remediate' },
  fiber: { ar: 'صيانة كابلات الألياف المتأثرة', en: 'Repair affected fiber cables' },
};
export const actionFor = (dept?: string): L => DEPT_ACTION[dept ?? 'care'] ?? DEPT_ACTION.care;

export const routingService: RoutingService = {
  route(summary, incident, orgs: Organization[]) {
    const rules: L[] = [];
    const provider = orgs.find((o) => o.id === summary.providerId && o.type === 'provider');
    if (!provider || !provider.handles.includes(summary.service)) {
      rules.push({ ar: 'لم يُحدَّد مقدم الخدمة بوضوح ← توجيه إلى منصة الوساطة لتحديد الجهة المسؤولة', en: 'Provider not clearly identified → route to mediation platform to identify the responsible party' });
      return { suggestedOrgId: 'rabet', suggestedDepartmentId: 'mediation', rules, requiredAction: actionFor('mediation') };
    }
    rules.push({ ar: `الخدمة (${SERVICES[summary.service].ar}) يقدمها ${provider.name.ar} ← الجهة المسؤولة`, en: `Service (${SERVICES[summary.service].en}) is provided by ${provider.name.en} → responsible organization` });
    let dept: string;
    if (summary.service === 'billing') { dept = 'billing'; rules.push({ ar: 'اعتراض مالي ← قسم الفوترة', en: 'Financial dispute → Billing' }); }
    else if (incident) { dept = provider.departments.some((d) => d.id === 'network') ? 'network' : 'radio'; rules.push({ ar: 'مرتبطة بعطل مشترك محتمل ← فريق الشبكات', en: 'Linked to a possible shared outage → Network team' }); }
    else if (summary.service === 'mobile_network') { dept = provider.departments.some((d) => d.id === 'radio') ? 'radio' : 'network'; rules.push({ ar: 'مشكلة تغطية فردية ← فريق الشبكة/التغطية', en: 'Individual coverage issue → Network/coverage team' }); }
    else if (summary.symptom === 'full_outage' || summary.symptom === 'intermittent') { dept = provider.departments.some((d) => d.id === 'field') ? 'field' : 'network'; rules.push({ ar: 'انقطاع فردي متكرر ← الدعم الفني الميداني', en: 'Individual recurring outage → Field technical support' }); }
    else { dept = 'care'; rules.push({ ar: 'لا يوجد مؤشر فني محدد ← خدمة العملاء', en: 'No specific technical indicator → Customer care' }); }
    if (!provider.departments.some((d) => d.id === dept)) dept = 'care';
    return { suggestedOrgId: provider.id, suggestedDepartmentId: dept, rules, requiredAction: actionFor(dept) };
  },

  detectIncident(state, summary, region) {
    if (!summary.providerId || summary.service === 'billing' || summary.service === 'other') return undefined;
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

export const regionLabel = (r?: Region) => (r ? REGIONS[r] : REGIONS.other);
export const newSignalId = () => uid('sig');
