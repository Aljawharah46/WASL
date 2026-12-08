/* WASL domain model — shared by every portal through one prototype store. */

export type Lang = 'ar' | 'en';
/** Bilingual text used for system-generated content (events, notifications). */
export interface L { ar: string; en: string }

/** operations = WASL operations staff (routing review); regulator = regulatory reviewer (oversight & escalation). */
export type Role = 'customer' | 'provider' | 'intermediary' | 'operations' | 'regulator' | 'government';
export type OrgType = 'provider' | 'intermediary' | 'operations' | 'regulator' | 'government';
export type Priority = 'normal' | 'high' | 'critical';
export type Region = 'riyadh' | 'jeddah' | 'dammam' | 'makkah' | 'madinah' | 'other';
/** enterprise = connectivity contracted by a government entity (fiber, backup line, managed internal network). */
export type ServiceType = 'home_internet' | 'mobile_network' | 'billing' | 'other' | 'enterprise';
export type Channel = 'text' | 'voice' | 'seed';

export type CaseStatus =
  | 'submitted'      // passport created, awaiting the responsible organization
  | 'accepted'       // organization accepted responsibility / confirmed jurisdiction
  | 'in_progress'    // processing started
  | 'resolved';

export type TaskStatus = 'open' | 'in_progress' | 'done';

export interface Organization {
  id: string;
  type: OrgType;
  name: L;
  short: L;
  departments: { id: string; name: L }[];
  /** services this org handles (used by prototype routing rules) */
  handles: ServiceType[];
}

export interface User {
  id: string;
  role: Role;
  name: string;
  email: string;
  /** Demo only. Never use real passwords — prototype authentication is not secure. */
  password: string;
  orgId?: string;
  title?: L;
  phoneMasked?: string;
  /** Demo only (fictional): shown masked on the Case Passport. */
  fullName?: string;
  phone?: string;
  nationalId?: string;
  region?: Region;
  services?: { type: ServiceType; providerId: string; label: L }[];
}

export interface ChatMessage {
  id: string;
  from: 'customer' | 'assistant';
  text: string;
  at: string;
  channel: 'text' | 'voice';
  /** who produced an assistant message: the shared Gemini engine, the rule-based fallback, or the app itself */
  source?: 'ai' | 'rules' | 'app';
}

/** Customer-approved structured summary — the heart of the Case Passport. */
export interface CaseSummary {
  title: string;
  description: string;
  service: ServiceType;
  providerId?: string;
  startTime: string;
  frequency: string;
  impact: string;
  symptom?: 'full_outage' | 'intermittent' | 'degraded' | 'billing' | 'other';
  previousContact: string;
  previousRef?: string;
  additional: string;
  region?: Region;
}

export interface TaskUpdate { at: string; by: string; text: string }

export interface CaseTask {
  id: string;
  orgId: string;
  departmentId?: string;
  action: string;
  assignee: string;
  deadline: string;
  status: TaskStatus;
  createdAt: string;
  createdByOrgId: string;
  kind: 'internal' | 'cooperation';
  updates: TaskUpdate[];
  /** Mandatory tasks must be completed before processing can be completed. Missing = mandatory (legacy records). */
  mandatory?: boolean;
  /** Why the collaboration is needed (cooperation tasks). */
  reason?: string;
  /** Set while WASL operations decide which organization should receive a collaboration request. */
  routingPending?: boolean;
  completedAt?: string;
}

export interface Transfer {
  at: string;
  fromOrgId: string;
  toOrgId: string;
  reason: string;
  by: string;
  acceptedAt?: string;
}

export interface RoutingDecision {
  suggestedOrgId: string;
  suggestedDepartmentId?: string;
  rules: L[];
  corrected?: { at: string; by: string; reason: string; fromOrgId: string; fromDepartmentId?: string };
}

/** Central routing recommendation (rule-based simulation — not an AI model). */
export interface RoutingRecommendation {
  orgId?: string;
  departmentId?: string;
  /** true only when the rules support a reliable, unambiguous decision */
  confident: boolean;
  rules: L[];
}

export type ReviewKind =
  | 'unclear'        // responsible organization could not be determined
  | 'rejection'      // reassignment request on a new / proposed case (organizations never reject)
  | 'scope_review'   // accepted case, organization asks to review its scope
  | 'loop'           // repeated reassignment requests / circular routing
  | 'dispute'        // responsibility dispute after a retained decision
  | 'collaboration'; // collaboration request whose target organization is unclear

export interface ReviewDecision {
  at: string;
  by: string;
  outcome: 'auto' | 'approve' | 'other' | 'retain' | 'info';
  orgId?: string;
  justification: string;
}

/** A routing review record. Records are never deleted; at most one per case is pending. */
export interface RoutingReview {
  id: string;
  kind: ReviewKind;
  status: 'pending' | 'decided';
  openedAt: string;
  openedBy: string;
  /** organization that asked for reassignment / review (if any) */
  fromOrgId?: string;
  reason: string;
  evidence?: string;
  /** collaboration review: the task awaiting a target organization */
  taskId?: string;
  recommendation: RoutingRecommendation;
  infoRequests: { at: string; by: string; question: string; answer?: string; answeredAt?: string; answeredBy?: string }[];
  decisions: ReviewDecision[];
}

/** A proposed new owner. The current accountable owner does not change until the receiver accepts. */
export interface PendingTransfer {
  toOrgId: string;
  departmentId?: string;
  at: string;
  by: string;
  reason: string;
  reviewId?: string;
}

export interface PriorityAssessment {
  level: Priority;
  score: number;
  affected: number;
  regions: number;
  severity: number;
  reasons: L[];
}

export interface CaseRecord {
  id: string;
  customerId: string;
  createdAt: string;
  channel: Channel;
  summary: CaseSummary;
  approvedAt: string;
  status: CaseStatus;
  priority: PriorityAssessment;
  responsibleOrgId: string;
  departmentId?: string;
  requiredAction: L;
  deadline: string;
  overdue: boolean;
  escalated: boolean;
  escalationReviewed?: { at: string; by: string; note: string };
  incidentId?: string;
  tasks: CaseTask[];
  transfers: Transfer[];
  routing: RoutingDecision;
  conversation: ChatMessage[];
  lastUpdateAt: string;
  acceptedAt?: string;
  resolution?: { at: string; by: string; orgId: string; text: string };
  /** Customer's rating of the resolution (1–5). */
  rating?: { score: number; comment?: string; at: string };
  /** Number of times the customer had to describe the problem (WASL target: 1). */
  descriptions: number;
  /** Routing reviews (reassignment requests, unclear routing). Missing on legacy records = none. */
  reviews?: RoutingReview[];
  /** Proposed destination awaiting the receiving organization's acceptance. */
  pendingTransfer?: PendingTransfer;
  /** Government-entity case (site, contracted service and SLA). Missing on individual customer cases. */
  gov?: GovCaseMeta;
}

/* ------------------------------------------------ government entities */
/** FICTIONAL demo data only — no real ministries, hospitals or contracts. */
export type GovServiceKind = 'fiber' | 'backup' | 'lan';
export interface GovService { id: string; kind: GovServiceKind; providerId: string; contractId: string }
export interface GovSite {
  id: string;
  name: L;
  region: Region;
  /** district (fictional site, real district name) and map position — all demo sites are in Riyadh */
  district: L;
  geo: { lat: number; lng: number };
  /** approximate staff and devices served by the site */
  users: number;
  services: GovService[];
}
export interface GovContract { id: string; providerId: string; slaHours: number }
export interface GovEntity {
  id: string;
  name: L;
  /** entity code used to sign in to the government portal */
  code: string;
  kind: L;
  /** hospitals, emergency and security services are critical services */
  critical: boolean;
  sites: GovSite[];
  contracts: GovContract[];
}
export interface GovCaseMeta {
  entityId: string;
  siteId: string;
  serviceId: string;
  serviceKind: GovServiceKind;
  contractId: string;
  slaHours: number;
  critical: boolean;
  outage: 'full' | 'partial';
  backup: 'yes' | 'no' | 'none' | 'unknown';
  affectedUsers: number;
  since: string;
}

export type EventType =
  | 'summary_approved'
  | 'passport_created'
  | 'routed'
  | 'incident_linked'
  | 'priority_set'
  | 'received'
  | 'accepted'
  | 'jurisdiction_confirmed'
  | 'processing_started'
  | 'progress_update'
  | 'task_created'
  | 'task_updated'
  | 'task_completed'
  | 'cooperation_requested'
  | 'transferred'
  | 'routing_corrected'
  | 'deadline_warning'
  | 'overdue'
  | 'escalated'
  | 'regulator_reviewed'
  | 'resolved'
  | 'rejected'
  | 'scope_review_requested'
  | 'routing_review_opened'
  | 'routing_decision'
  | 'reassignment_proposed'
  | 'reassignment_declined'
  | 'info_requested'
  | 'info_provided';

/** Append-only event history (never edited or deleted, except by full demo reset). */
export interface CaseEvent {
  id: string;
  caseId: string;
  at: string;
  type: EventType;
  actorName: string;
  actorOrgId?: string;
  actorRole: Role | 'system';
  message: L;
  /** whether the customer should see this event in their timeline */
  customerVisible: boolean;
}

export interface Notification {
  id: string;
  caseId?: string;
  at: string;
  /** user id or org id ('wasl-ops' for WASL operations, 'regulator' for regulatory reviewers) */
  recipient: string;
  title: L;
  body: L;
  read: boolean;
  tone: 'info' | 'success' | 'warning' | 'critical';
}

/** Lightweight complaint signal (e.g. from other channels) used for shared-outage detection. */
export interface ComplaintSignal {
  id: string;
  providerId: string;
  service: ServiceType;
  symptom: CaseSummary['symptom'];
  region: Region;
  reports: number;
  at: string;
  caseId?: string;
}

export interface Incident {
  id: string;
  providerId: string;
  service: ServiceType;
  title: L;
  detectedAt: string;
  signalIds: string[];
  caseIds: string[];
  status: 'monitoring' | 'confirmed' | 'resolved';
}

export interface DemoSettings {
  /** demo response deadlines in hours (configurable — NOT official regulatory SLAs) */
  deadlineHours: Record<Priority, number>;
  warnAtFraction: number;
}

export interface DraftConversation {
  messages: ChatMessage[];
  engine: import('../services/assistant/engine').EngineState;
  /** structured complaint shared by text + voice (validated; see shared/complaint.ts). Optional: older drafts lack it. */
  complaint?: import('../../shared/complaint').AiComplaint;
  summary?: CaseSummary;
  updatedAt: string;
}

export interface AppState {
  version: number;
  seededAt: string;
  users: User[];
  orgs: Organization[];
  cases: CaseRecord[];
  events: CaseEvent[];
  notifications: Notification[];
  signals: ComplaintSignal[];
  incidents: Incident[];
  drafts: Record<string, DraftConversation>;
  settings: DemoSettings;
  idSeq: number;
  /** government entities (fictional demo data) */
  gov: GovEntity[];
  /** next government case number (WSL-G-####) */
  govSeq: number;
  /** WASL Intelligence demo state (optional: missing on older stored data = defaults) */
  intelligence?: IntelligenceState;
}

/* ------------------------------------------------ WASL Intelligence (demo) */
/** Organization plan record. Activation in the prototype is SIMULATED — no payment, billing or pricing. */
export interface PlanRecord {
  orgId: string;
  plan: 'core' | 'intelligence';
  until?: string;
  note?: string;
  /** set when changed from the demo subscription screen */
  changedAt?: string;
  changedBy?: string;
  simulated?: true;
}

export type CoordinationStatus = 'sent' | 'acknowledged' | 'reviewing' | 'action_reported' | 'closed';
export type CoordinationAsk = 'verify_route' | 'standby_team' | 'test_backup' | 'check_cabinets' | 'other';

/**
 * Preventive verification request: an institution asks a contracted provider to check something
 * BEFORE a forecast risk window. It is NOT a complaint or case: no outage is recorded, no SLA clock
 * starts, and nothing is done automatically — the provider reports what it did, in its own words.
 */
export interface CoordinationRequest {
  id: string;
  entityId: string;
  siteId: string;
  serviceIds: string[];
  providerId: string;
  /** snapshot of the forecast the request is based on (forecasts are recomputed and may change later) */
  risk: { id: string; kind: string; level: string; title: L; window: { from: string; to: string }; factors: L[]; weatherSource?: string };
  asks: CoordinationAsk[];
  note: string;
  createdAt: string;
  createdBy: { userId: string; name: string };
  status: CoordinationStatus;
  history: { at: string; status: CoordinationStatus; by: string; orgId: string; note?: string }[];
  report?: { at: string; by: string; outcome: 'action_taken' | 'no_action_needed'; text: string };
}

export interface IntelligenceState {
  /** organization plans (missing = the demo defaults in services/intelligence/entitlements.ts) */
  plans?: PlanRecord[];
  coordination: CoordinationRequest[];
  coordSeq: number;
  /** shared severe-weather SIMULATION switch for the demo (anchor = scenario start), null = live weather */
  weatherSimulation?: { anchor: string; by: string } | null;
}
