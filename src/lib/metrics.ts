/**
 * Oversight metrics — computed live from the shared prototype state.
 * DEMONSTRATION METRICS ONLY: they describe fictional seeded data and the
 * actions taken during the demo; they are not real performance results.
 */
import type { AppState, CaseRecord, CaseStatus, Priority, Region } from '../types';
import { isCaseOrg } from '../data/orgs';

export type StatusFilter = '' | CaseStatus | 'review';
export interface Filters { org: string; region: '' | Region; status: StatusFilter; priority: '' | Priority; range: '7' | '30' | 'all'; q: string }
export const emptyFilters: Filters = { org: '', region: '', status: '', priority: '', range: 'all', q: '' };

const hasPendingReview = (c: CaseRecord) => (c.reviews ?? []).some((r) => r.status === 'pending');

export function applyFilters(cases: CaseRecord[], f: Filters, now = Date.now()) {
  const k = f.q.trim().toLowerCase();
  return cases.filter((c) =>
    (!f.org || c.responsibleOrgId === f.org || c.pendingTransfer?.toOrgId === f.org || c.transfers.some((t) => t.fromOrgId === f.org) || c.tasks.some((t) => t.orgId === f.org)) &&
    (!f.region || c.summary.region === f.region) &&
    (!f.status || (f.status === 'review' ? c.status !== 'resolved' && (hasPendingReview(c) || !!c.pendingTransfer) : c.status === f.status)) &&
    (!f.priority || c.priority.level === f.priority) &&
    (f.range === 'all' || now - new Date(c.createdAt).getTime() <= Number(f.range) * 86400_000) &&
    (!k || c.id.toLowerCase().includes(k) || c.summary.title.toLowerCase().includes(k)));
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const hours = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / 3600_000;
/** A closed case met its deadline if it was never escalated and was resolved before the deadline. */
const metDeadline = (c: CaseRecord) => !c.escalated && !!c.resolution && new Date(c.resolution.at) <= new Date(c.deadline);
/** Share of eligible closed cases that met the deadline; null when there are no eligible closed cases. */
export const compliance = (closed: CaseRecord[]) => (closed.length ? closed.filter(metDeadline).length / closed.length : null);

export function overview(s: AppState, cases: CaseRecord[]) {
  const active = cases.filter((c) => c.status !== 'resolved');
  const resolved = cases.filter((c) => c.status === 'resolved');
  const routingPending = active.filter((c) => hasPendingReview(c)).length;
  const escalationsPending = active.filter((c) => c.escalated && !c.escalationReviewed).length;
  const transferTimes = cases.flatMap((c) => c.transfers.filter((t) => t.acceptedAt).map((t) => hours(t.at, t.acceptedAt!)));
  const responseTimes = cases.filter((c) => c.acceptedAt).map((c) => hours(c.createdAt, c.acceptedAt!));
  void s;
  return {
    total: cases.length, active: active.length, resolved: resolved.length,
    overdue: active.filter((c) => c.overdue || new Date(c.deadline).getTime() < Date.now()).length,
    escalated: cases.filter((c) => c.escalated).length,
    routingPending, escalationsPending,
    transfers: cases.reduce((a, c) => a + c.transfers.length, 0),
    avgDescriptions: avg(cases.map((c) => c.descriptions)),
    /** PROXY: cases that never changed owner. Not verified routing accuracy. */
    noTransferShare: cases.length ? cases.filter((c) => !c.transfers.length && !c.routing.corrected).length / cases.length : null,
    avgTransferHours: avg(transferTimes),
    avgResponseHours: avg(responseTimes),
    closedCompliance: compliance(resolved),
    closedEligible: resolved.length,
  };
}

export function byProvider(s: AppState, cases: CaseRecord[]) {
  return s.orgs.filter(isCaseOrg).map((o) => {
    const own = cases.filter((c) => c.responsibleOrgId === o.id);
    const closed = own.filter((c) => c.status === 'resolved');
    const activeOwn = own.filter((c) => c.status !== 'resolved');
    const resp = own.filter((c) => c.acceptedAt).map((c) => hours(c.transfers.at(-1)?.at ?? c.createdAt, c.acceptedAt!));
    const reviews = cases.flatMap((c) => (c.reviews ?? []).filter((r) => r.fromOrgId === o.id));
    return {
      org: o, total: own.length, active: activeOwn.length, resolved: closed.length,
      overdue: activeOwn.filter((c) => c.overdue || new Date(c.deadline).getTime() < Date.now()).length,
      escalated: own.filter((c) => c.escalated).length,
      compliance: compliance(closed), closedEligible: closed.length,
      avgResponseHours: avg(resp),
      transfersOut: cases.reduce((a, c) => a + c.transfers.filter((t) => t.fromOrgId === o.id).length, 0),
      transfersIn: cases.reduce((a, c) => a + c.transfers.filter((t) => t.toOrgId === o.id).length, 0),
      rejections: reviews.filter((r) => r.kind !== 'collaboration' && r.kind !== 'scope_review').length,
      scopeReviews: reviews.filter((r) => r.kind === 'scope_review').length,
      coopTasks: cases.reduce((a, c) => a + c.tasks.filter((t) => t.kind === 'cooperation' && (t.orgId === o.id || t.createdByOrgId === o.id)).length, 0),
    };
  });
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

export function transferFlows(cases: CaseRecord[]) {
  const m = new Map<string, { from: string; to: string; count: number }>();
  for (const c of cases) for (const t of c.transfers) {
    const k = `${t.fromOrgId}>${t.toOrgId}`;
    const v = m.get(k) ?? { from: t.fromOrgId, to: t.toOrgId, count: 0 };
    v.count++; m.set(k, v);
  }
  return [...m.values()].sort((a, b) => b.count - a.count);
}
