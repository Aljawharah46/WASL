/* WASL domain model — shared by every portal through one prototype store. */

export type Lang = 'ar' | 'en';
/** Bilingual text used for system-generated content (events, notifications). */
export interface L { ar: string; en: string }

export type Role = 'customer' | 'provider' | 'intermediary' | 'regulator';
export type OrgType = 'provider' | 'intermediary' | 'regulator';
export type Priority = 'normal' | 'high' | 'critical';
export type Region = 'riyadh' | 'jeddah' | 'dammam' | 'makkah' | 'madinah' | 'other';
export type ServiceType = 'home_internet' | 'mobile_network' | 'billing' | 'other';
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
  region?: Region;
  services?: { type: ServiceType; providerId: string; label: L }[];
}

export interface ChatMessage {
  id: string;
  from: 'customer' | 'assistant';
  text: string;
  at: string;
  channel: 'text' | 'voice';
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
  /** Number of times the customer had to describe the problem (WASL target: 1). */
  descriptions: number;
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
  | 'resolved';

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
  /** user id, org id, or 'regulator' */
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
}
