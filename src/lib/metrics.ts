/**
 * Regulator metrics — computed live from the shared prototype state.
 * DEMONSTRATION METRICS ONLY: they describe fictional seeded data and the
 * actions taken during the demo; they are not real performance results.
 */
import type { AppState, CaseRecord, CaseStatus, Priority, Region } from '../types';

export interface Filters { org: string; region: '' | Region; status: '' | CaseStatus; priority: '' | Priority; range: '7' | '30' | 'all' }
export const emptyFilters: Filters = { org: '', region: '', status: '', priority: '', range: 'all' };

export function applyFilters(cases: CaseRecord[], f: Filters, now = Date.now()) {
  return cases.filter((c) =>
    (!f.org || c.responsibleOrgId === f.org || c.transfers.some((t) => t.fromOrgId === f.org) || c.tasks.some((t) => t.orgId === f.org)) &&
    (!f.region || c.summary.region === f.region) &&
    (!f.status || c.status === f.status) &&
    (!f.priority || c.priority.level === f.priority) &&
    (f.range === 'all' || now - new Date(c.createdAt).getTime() <= Number(f.range) * 86400_000));
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const hours = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / 3600_000;

export function overview(s: AppState, cases: CaseRecord[], now = Date.now()) {
  const active = cases.filter((c) => c.status !== 'resolved');
  const resolved = cases.filter((c) => c.status === 'resolved');
  const overdue = active.filter((c) => c.overdue);
  const escalated = cases.filter((c) => c.escalated);
  const transferred = cases.filter((c) => c.transfers.length > 0);
  const firstTime = cases.filter((c) => !c.transfers.length && !c.routing.corrected);
  const transferTimes = cases.flatMap((c) => c.transfers.filter((t) => t.acceptedAt).map((t) => hours(t.at, t.acceptedAt!)));
  const lastActivity = (c: CaseRecord) => s.events.filter((e) => e.caseId === c.id).reduce((m, e) => (e.at > m ? e.at : m), c.createdAt);
  const stale = active.filter((c) => !c.responsibleOrgId || now - new Date(lastActivity(c)).getTime() > 24 * 3600_000);
  const responseTimes = cases.filter((c) => c.acceptedAt).map((c) => hours(c.createdAt, c.acceptedAt!));
  return {
    total: cases.length, active: active.length, resolved: resolved.length, overdue: overdue.length, escalated: escalated.length,
    escalationsPending: escalated.filter((c) => !c.escalationReviewed && c.status !== 'resolved').length,
    transfers: cases.reduce((a, c) => a + c.transfers.length, 0), transferredCases: transferred.length,
    avgDescriptions: avg(cases.map((c) => c.descriptions)),
    firstTimeRouting: cases.length ? firstTime.length / cases.length : 0,
    avgTransferHours: avg(transferTimes),
    staleOrUnowned: stale.length,
    avgResponseHours: avg(responseTimes),
  };
}

export function byProvider(s: AppState, cases: CaseRecord[]) {
  return s.orgs.filter((o) => o.type !== 'regulator').map((o) => {
    const own = cases.filter((c) => c.responsibleOrgId === o.id);
    const res = own.filter((c) => c.status === 'resolved');
    const lateEver = own.filter((c) => c.escalated);
    const onTime = res.length ? (res.length - res.filter((c) => c.escalated).length) / res.length : 1;
    const resp = own.filter((c) => c.acceptedAt).map((c) => hours(c.transfers.at(-1)?.at ?? c.createdAt, c.acceptedAt!));
    return {
      org: o, total: own.length, active: own.length - res.length, resolved: res.length,
      overdue: own.filter((c) => c.overdue && c.status !== 'resolved').length, escalated: lateEver.length,
      onTime, avgResponseHours: avg(resp),
      transfersOut: cases.reduce((a, c) => a + c.transfers.filter((t) => t.fromOrgId === o.id).length, 0),
      transfersIn: cases.reduce((a, c) => a + c.transfers.filter((t) => t.toOrgId === o.id).length, 0),
      coopTasks: cases.reduce((a, c) => a + c.tasks.filter((t) => t.orgId === o.id && t.kind === 'cooperation').length, 0),
    };
  }).filter((r) => r.total || r.coopTasks || r.transfersOut || r.transfersIn);
}

export function byRegion(cases: CaseRecord[]) {
  const m = new Map<Region, number>();
  for (const c of cases) if (c.summary.region) m.set(c.summary.region, (m.get(c.summary.region) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

export function recurring(cases: CaseRecord[]) {
  const m = new Map<string, { title: string; count: number; orgs: Set<string> }>();
  for (const c of cases) {
    const k = c.summary.title;
    const v = m.get(k) ?? { title: k, count: 0, orgs: new Set<string>() };
    v.count++; v.orgs.add(c.responsibleOrgId); m.set(k, v);
  }
  return [...m.values()].sort((a, b) => b.count - a.count);
}

export function transferFlows(s: AppState, cases: CaseRecord[]) {
  const m = new Map<string, { from: string; to: string; count: number }>();
  for (const c of cases) for (const t of c.transfers) {
    const k = `${t.fromOrgId}>${t.toOrgId}`;
    const v = m.get(k) ?? { from: t.fromOrgId, to: t.toOrgId, count: 0 };
    v.count++; m.set(k, v);
  }
  void s;
  return [...m.values()].sort((a, b) => b.count - a.count);
}
