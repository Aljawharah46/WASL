/**
 * Role-based UI permissions (PROTOTYPE). Front-end checks only — a production
 * system must enforce the same rules on the server for every request.
 */
import type { AppState, CaseRecord, Role, User } from '../types';

export type Perm =
  | 'case.accept' | 'case.start' | 'case.update' | 'case.task.internal' | 'case.cooperate'
  | 'case.transfer' | 'case.resolve' | 'case.resolve.technical' | 'routing.correct' | 'escalation.review';

const MATRIX: Record<Role, Perm[]> = {
  customer: [],
  provider: ['case.accept', 'case.start', 'case.update', 'case.task.internal', 'case.cooperate', 'case.transfer', 'case.resolve', 'case.resolve.technical', 'routing.correct'],
  intermediary: ['case.accept', 'case.start', 'case.update', 'case.task.internal', 'case.cooperate', 'case.transfer', 'case.resolve', 'routing.correct'],
  regulator: ['escalation.review'],
};

export const can = (user: User | null | undefined, p: Perm) => !!user && MATRIX[user.role].includes(p);

/** Organizations only see cases they are (or were) involved in — never other orgs' full data. */
export function orgCanSee(c: CaseRecord, orgId?: string) {
  if (!orgId) return false;
  return c.responsibleOrgId === orgId || c.tasks.some((t) => t.orgId === orgId) || c.transfers.some((t) => t.fromOrgId === orgId || t.toOrgId === orgId);
}

export function visibleCasesForOrg(s: AppState, orgId?: string) {
  return s.cases.filter((c) => orgCanSee(c, orgId));
}

/** Technical services cannot be closed by a mediation platform — they must reach the provider. */
export function canResolve(user: User | null | undefined, c: CaseRecord) {
  if (!can(user, 'case.resolve') || user?.orgId !== c.responsibleOrgId) return false;
  if (['home_internet', 'mobile_network'].includes(c.summary.service) && !can(user, 'case.resolve.technical')) return false;
  return true;
}

/** Shared view of the customer: minimum necessary identity. */
export function maskedCustomer(s: AppState, customerId: string) {
  const u = s.users.find((x) => x.id === customerId);
  if (!u) return { name: '—', phone: '—' };
  const parts = u.name.split(' ');
  return { name: `${parts[0]} ${parts[1] ? parts[1][0] + '.' : ''}`.trim(), phone: u.phoneMasked ?? '05• ••• ••••' };
}
