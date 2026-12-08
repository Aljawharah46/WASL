/**
 * Government portal operations (prototype, fictional data).
 * Government entities are CUSTOMERS of telecom providers: their cases reuse the same Case Passport
 * lifecycle (createCase → accept → process → resolve) with the site, contracted service and SLA attached.
 */
import type { AppState, CaseRecord, ChatMessage, GovCaseMeta, GovEntity, GovServiceKind, GovSite, Incident, L, Lang } from '../../types';
import { GOV_SERVICES, arHours } from '../../lib/labels';
import { addEvent, createCase, notify, orgName, SYSTEM, WaslError } from './caseOps';

export type SiteStatus = 'up' | 'degraded' | 'down';

export const govEntity = (s: AppState, id?: string): GovEntity | undefined => (s.gov ?? []).find((e) => e.id === id);
export const govCasesOf = (s: AppState, entityId?: string) => s.cases.filter((c) => c.gov?.entityId === entityId);
export const contractOf = (e: GovEntity, id: string) => e.contracts.find((c) => c.id === id);

/** Status of one site from its OPEN cases: a full outage stops the site, a partial one affects it. */
export function siteStatus(s: AppState, entityId: string, site: GovSite): { status: SiteStatus; byService: Record<string, SiteStatus> } {
  const open = s.cases.filter((c) => c.gov?.entityId === entityId && c.gov.siteId === site.id && c.status !== 'resolved');
  const byService: Record<string, SiteStatus> = {};
  for (const svc of site.services) {
    const cs = open.filter((c) => c.gov!.serviceId === svc.id);
    byService[svc.id] = cs.some((c) => c.gov!.outage === 'full') ? 'down' : cs.length ? 'degraded' : 'up';
  }
  // the site is down only when its primary connection is down and no working backup was reported
  const primaryDown = site.services.some((v) => v.kind === 'fiber' && byService[v.id] === 'down');
  const backupUp = open.some((c) => c.gov!.backup === 'yes');
  const any = Object.values(byService).some((v) => v !== 'up');
  return { status: primaryDown && !backupUp ? 'down' : any ? 'degraded' : 'up', byService };
}

/** Share of the contract SLA already used (0–1+), and whether the 75% alert applies. */
export function slaProgress(c: CaseRecord, now = Date.now()) {
  if (!c.gov) return null;
  const start = new Date(c.createdAt).getTime();
  const end = c.resolution ? new Date(c.resolution.at).getTime() : now;
  const used = (end - start) / (c.gov.slaHours * 3600_000);
  const dueAt = start + c.gov.slaHours * 3600_000;
  return { used, dueAt, alert: !c.resolution && used >= 0.75, breached: used > 1, met: !!c.resolution && used <= 1 };
}

const nextGovId = (s: AppState) => {
  let id = `WSL-G-${s.govSeq}`;
  while (s.cases.some((c) => c.id === id)) { s.govSeq += 1; id = `WSL-G-${s.govSeq}`; }
  s.govSeq += 2 + Math.floor(Math.random() * 5);
  return id;
};

export interface GovCaseInput {
  userId: string;
  entityId: string;
  siteId: string;
  serviceId: string;
  description: string;
  outage: GovCaseMeta['outage'];
  since: string;
  backup: GovCaseMeta['backup'];
  affectedUsers: number;
  conversation: ChatMessage[];
  lang: Lang;
  when?: string;
  id?: string;
}

/** Validate the request and build the title / summary shown to the entity and the provider. */
export function govCaseDraft(s: AppState, i: Pick<GovCaseInput, 'entityId' | 'siteId' | 'serviceId' | 'outage' | 'since' | 'backup' | 'affectedUsers' | 'description' | 'lang'>) {
  const e = govEntity(s, i.entityId);
  const site = e?.sites.find((x) => x.id === i.siteId);
  const svc = site?.services.find((x) => x.id === i.serviceId);
  const contract = e && svc ? contractOf(e, svc.contractId) : undefined;
  if (!e || !site || !svc || !contract) throw new WaslError({ ar: 'اختر موقعًا وخدمة من مواقع الجهة', en: 'Choose a site and a service of the entity' });
  if (!i.description.trim()) throw new WaslError({ ar: 'صف المشكلة أولًا', en: 'Describe the problem first' });
  const ar = i.lang === 'ar';
  const kind = GOV_SERVICES[svc.kind as GovServiceKind][i.lang];
  const siteName = site.name[i.lang];
  const backupTxt: L = {
    ar: { yes: 'الخط الاحتياطي يعمل', no: 'الخط الاحتياطي لا يعمل', none: 'لا يوجد خط احتياطي للموقع', unknown: 'حالة الخط الاحتياطي غير معروفة' }[i.backup],
    en: { yes: 'Backup line is working', no: 'Backup line is down', none: 'The site has no backup line', unknown: 'Backup line status unknown' }[i.backup],
  };
  const summary = {
    title: ar ? `${i.outage === 'full' ? 'انقطاع كامل' : 'انقطاع جزئي'} في ${kind} — ${siteName}` : `${i.outage === 'full' ? 'Full' : 'Partial'} ${kind.toLowerCase()} outage — ${siteName}`,
    description: i.description.trim(),
    service: 'enterprise' as const,
    providerId: svc.providerId,
    startTime: i.since.trim() || (ar ? 'لم يحدده الفريق' : 'Not specified'),
    frequency: i.outage === 'full' ? (ar ? 'انقطاع مستمر' : 'Ongoing outage') : (ar ? 'انقطاع جزئي أو متذبذب' : 'Partial or intermittent'),
    impact: ar ? `نحو ${i.affectedUsers.toLocaleString('en')} مستخدم متأثر في ${siteName}` : `About ${i.affectedUsers.toLocaleString('en')} users affected at ${siteName}`,
    symptom: (i.outage === 'full' ? 'full_outage' : 'intermittent') as 'full_outage' | 'intermittent',
    previousContact: ar ? 'بلاغ مباشر من فريق تقنية المعلومات في الجهة' : 'Reported directly by the entity’s IT team',
    additional: `${backupTxt[i.lang]} — ${ar ? `العقد ${contract.id}، مستوى الخدمة: إصلاح خلال ${arHours(contract.slaHours)}` : `Contract ${contract.id}, SLA: repair within ${contract.slaHours} hours`}${e.critical ? (ar ? ' — خدمة حرجة' : ' — critical service') : ''}`,
    region: site.region,
  };
  const meta: GovCaseMeta = {
    entityId: e.id, siteId: site.id, serviceId: svc.id, serviceKind: svc.kind, contractId: contract.id, slaHours: contract.slaHours,
    critical: e.critical, outage: i.outage, backup: i.backup, affectedUsers: Math.max(1, Math.round(i.affectedUsers)), since: summary.startTime,
  };
  return { entity: e, site, svc, contract, summary, meta };
}

/**
 * Create a government case. When other sites of the same entity have an open case with the same
 * provider in the last 24 h, all of them are grouped into ONE incident and the provider is told.
 */
export function createGovCase(s: AppState, i: GovCaseInput): CaseRecord {
  const { entity, site, svc, summary, meta } = govCaseDraft(s, i);
  const when = i.when ?? new Date().toISOString();
  const since = new Date(when).getTime() - 24 * 3600_000;
  const others = govCasesOf(s, entity.id).filter((c) => c.status !== 'resolved' && c.summary.providerId === svc.providerId
    && c.gov!.siteId !== site.id && new Date(c.createdAt).getTime() >= since);
  const id = i.id ?? nextGovId(s);

  let incident: Incident | undefined;
  if (others.length) {
    incident = s.incidents.find((x) => x.status !== 'resolved' && others.some((c) => c.incidentId === x.id));
    const sites = new Set([site.id, ...others.map((c) => c.gov!.siteId)]);
    const title: L = { ar: `انقطاع متزامن في ${sites.size} مواقع — ${entity.name.ar}`, en: `Simultaneous outage at ${sites.size} sites — ${entity.name.en}` };
    if (!incident) {
      incident = { id: `INC-G-${1200 + s.incidents.length}`, providerId: svc.providerId, service: 'enterprise', title, detectedAt: when, signalIds: [], caseIds: [], status: 'confirmed' };
      s.incidents.push(incident);
    } else incident.title = title;
    const prov = orgName(s, svc.providerId);
    for (const c of others) {
      if (c.incidentId) continue;
      c.incidentId = incident.id;
      if (!incident.caseIds.includes(c.id)) incident.caseIds.push(c.id);
      addEvent(s, c.id, 'incident_linked', SYSTEM, {
        ar: `رُصد انقطاع في عدة مواقع لدى ${prov.ar} — جُمعت الحالات في حادثة واحدة (${incident.id}) وأُبلغ المزود`,
        en: `Outage detected at several sites with ${prov.en} — cases grouped into one incident (${incident.id}) and the provider notified`,
      }, true, when);
    }
    notify(s, { recipient: svc.providerId, tone: 'critical', at: when,
      title: { ar: `حادثة تشمل ${sites.size} مواقع للجهة نفسها — خدمة حرجة`, en: `Incident across ${sites.size} sites of the same organization — critical service` },
      body: { ar: `${entity.name.ar}: جُمعت البلاغات في حادثة واحدة ${incident.id}.`, en: `${entity.name.en}: reports grouped into one incident ${incident.id}.` } });
  }

  return createCase(s, { customerId: i.userId, summary, conversation: i.conversation, channel: 'text', when, id, incidentId: incident?.id, gov: meta });
}

/** Open early-warning groups: one per provider whose outage hits ≥ 2 sites of the entity at the same time. */
export function govWarnings(s: AppState, entityId: string) {
  const open = govCasesOf(s, entityId).filter((c) => c.status !== 'resolved');
  const byProvider = new Map<string, CaseRecord[]>();
  for (const c of open) byProvider.set(c.summary.providerId!, [...(byProvider.get(c.summary.providerId!) ?? []), c]);
  return [...byProvider.entries()]
    .map(([providerId, cs]) => ({ providerId, cases: cs, sites: new Set(cs.map((c) => c.gov!.siteId)).size, incidentId: cs.find((c) => c.incidentId)?.incidentId }))
    .filter((w) => w.sites >= 2);
}

/** The providers an entity has contracts with, in contract order (A, B, C …). */
export const entityProviders = (e: GovEntity) => [...new Set(e.contracts.map((c) => c.providerId))];

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/**
 * Neutral performance of one provider for one entity, from the entity's own cases (optionally only
 * those raised since `from`). Every figure is measured against the contract SLA — nothing commercial.
 */
export function providerStats(cases: CaseRecord[], providerId: string, from?: number) {
  const cs = cases.filter((c) => c.gov && c.summary.providerId === providerId && (!from || new Date(c.createdAt).getTime() >= from));
  const done = cs.filter((c) => c.resolution);
  const met = done.filter((c) => slaProgress(c)?.met).length;
  const crit = cs.filter((c) => c.gov!.critical && c.acceptedAt);
  return {
    total: cs.length,
    open: cs.length - done.length,
    resolved: done.length,
    met,
    /** hours from report to resolution */
    avgResolveH: avg(done.map((c) => (new Date(c.resolution!.at).getTime() - new Date(c.createdAt).getTime()) / 3600_000)),
    /** % of resolved cases fixed within the contract SLA */
    compliance: done.length ? Math.round((met / done.length) * 100) : null,
    /** hours from report to the provider accepting a critical-service case */
    critResponseH: avg(crit.map((c) => (new Date(c.acceptedAt!).getTime() - new Date(c.createdAt).getTime()) / 3600_000)),
  };
}
export type ProviderStats = ReturnType<typeof providerStats>;
