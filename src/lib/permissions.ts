/**
 * Role-based permissions (PROTOTYPE).
 *
 * The same matrix is checked by route guards, by the UI, AND inside the case
 * service (src/services/mock/caseOps.ts) before any state change. Because this
 * prototype runs entirely in the browser with LocalStorage, these checks are NOT
 * production security: a production system must enforce the same rules on the
 * server for every request.
 */
import type { AppState, CaseRecord, Role, User } from '../types';

export type Perm =
  | 'case.accept' | 'case.reject' | 'case.start' | 'case.update' | 'case.collaborate' | 'case.scope_review'
  | 'case.resolve' | 'case.resolve.technical'
  | 'routing.review'      // WASL operations: decide routing reviews
  | 'escalation.review'   // regulatory reviewer: escalation review & remediation plans
  | 'oversight.view';     // read-only oversight portal (register, performance, incidents)

const ORG_BASE: Perm[] = ['case.accept', 'case.reject', 'case.start', 'case.update', 'case.collaborate', 'case.scope_review', 'case.resolve'];

export const MATRIX: Record<Role, Perm[]> = {
  customer: [],
  provider: [...ORG_BASE, 'case.resolve.technical'],
  intermediary: ORG_BASE,
  operations: ['routing.review', 'oversight.view'],
  regulator: ['escalation.review', 'oversight.view'],
  // government IT staff raise and follow their entity's cases; they never act on provider workflows
  government: [],
};

export const roleCan = (role: Role | 'system' | undefined, p: Perm) => role === 'system' || (!!role && MATRIX[role].includes(p));
export const can = (user: User | null | undefined, p: Perm) => !!user && MATRIX[user.role].includes(p);

/** Pending routing review of a case (at most one). */
export const pendingReview = (c: CaseRecord) => c.reviews?.find((r) => r.status === 'pending' && r.kind !== 'collaboration');

/**
 * Organizations only see cases they are (or were) involved in — never other orgs' full data.
 * A proposed receiving organization can see the case so it can decide whether to accept it.
 */
export function orgCanSee(c: CaseRecord, orgId?: string) {
  if (!orgId) return false;
  return c.responsibleOrgId === orgId || c.pendingTransfer?.toOrgId === orgId || c.tasks.some((t) => t.orgId === orgId)
    || c.transfers.some((t) => t.fromOrgId === orgId || t.toOrgId === orgId);
}

export function visibleCasesForOrg(s: AppState, orgId?: string) {
  return s.cases.filter((c) => orgCanSee(c, orgId));
}

/** Technical services cannot be closed by a mediation platform — they must reach the provider. */
export function canResolve(user: User | null | undefined, c: CaseRecord) {
  if (!can(user, 'case.resolve') || user?.orgId !== c.responsibleOrgId) return false;
  if (['home_internet', 'mobile_network', 'enterprise'].includes(c.summary.service) && !can(user, 'case.resolve.technical')) return false;
  return true;
}

/** Shared view of the customer: minimum necessary identity. */
export function maskedCustomer(s: AppState, customerId: string) {
  const u = s.users.find((x) => x.id === customerId);
  if (!u) return { name: '—', phone: '—' };
  const parts = u.name.split(' ');
  return { name: `${parts[0]} ${parts[1] ? parts[1][0] + '.' : ''}`.trim(), phone: u.phoneMasked ?? '05• ••• ••••' };
}
