/**
 * Replaceable service contracts. The prototype ships mock implementations
 * (src/services/mock/*). A real backend / AI provider can be integrated by
 * implementing these interfaces and swapping them in src/services/index.ts.
 */
import type {
  AppState, CaseRecord, CaseSummary, ChatMessage, Channel, Incident, Notification,
  Organization, PriorityAssessment, Region, RoutingDecision, User, L,
} from '../types';
import type { EngineContext, EngineState } from './assistant/engine';

export interface Actor { userId: string; name: string; role: User['role'] | 'system'; orgId?: string }

/** Persistence — today LocalStorage; later a REST/GraphQL API or database. */
export interface StorageAdapter {
  load(): AppState | null;
  save(state: AppState): void;
  clear(): void;
  /** subscribe to changes made in other tabs/windows */
  onExternalChange(cb: (s: AppState) => void): () => void;
}

export interface AuthService {
  login(email: string, password: string): Promise<User>;
  register(input: { name: string; email: string; password: string; region: Region }): Promise<User>;
  logout(): void;
  currentUserId(): string | null;
  /** demo-only shortcut used by the judging Demo Control */
  loginAsDemo(email: string): Promise<User>;
}

export interface AssistantReply { state: EngineState; reply: string; done: boolean }
export interface AssistantService {
  readonly label: L; // e.g. "rule-based simulation"
  greeting(ctx: EngineContext): string;
  respond(state: EngineState, text: string, ctx: EngineContext): Promise<AssistantReply>;
  summarize(state: EngineState, ctx: EngineContext): CaseSummary;
}

export interface PriorityService {
  assess(summary: CaseSummary, incident: Incident | undefined, state: AppState): PriorityAssessment;
}

export interface RoutingService {
  route(summary: CaseSummary, incident: Incident | undefined, orgs: Organization[]): RoutingDecision & { requiredAction: L };
  /** shared-outage detection: link to an existing incident or open a new one */
  detectIncident(state: AppState, summary: CaseSummary, region: Region | undefined): Incident | undefined;
}

export interface NotificationService {
  push(state: AppState, n: Omit<Notification, 'id' | 'at' | 'read'>): void;
  forRecipient(state: AppState, recipients: string[]): Notification[];
}

export interface CaseService {
  createFromSummary(input: { customer: User; summary: CaseSummary; conversation: ChatMessage[]; channel: Channel }): CaseRecord;
  accept(caseId: string, actor: Actor): void;
  startProcessing(caseId: string, actor: Actor): void;
  addUpdate(caseId: string, actor: Actor, text: string, customerVisible: boolean): void;
  createTask(caseId: string, actor: Actor, t: { orgId: string; departmentId?: string; action: string; assignee: string; deadlineHours: number }): void;
  requestCooperation(caseId: string, actor: Actor, t: { orgId: string; action: string; deadlineHours: number; reason: string }): void;
  updateTask(caseId: string, taskId: string, actor: Actor, patch: { status?: 'open' | 'in_progress' | 'done'; note?: string }): void;
  transfer(caseId: string, actor: Actor, toOrgId: string, reason: string): void;
  correctRouting(caseId: string, actor: Actor, toOrgId: string, departmentId: string | undefined, reason: string): void;
  resolve(caseId: string, actor: Actor, text: string): void;
  regulatorReview(caseId: string, actor: Actor, note: string, requestPlan: boolean): void;
  simulateOverdue(caseId: string): void;
  runDeadlineCheck(): void;
  markRead(recipients: string[], caseId?: string): void;
}

/** Voice I/O — browser Web Speech API today; replaceable by a cloud STT/TTS service. */
export interface VoiceService {
  recognitionSupported(): boolean;
  synthesisSupported(): boolean;
  requestMicrophone(): Promise<MediaStream>;
  listen(opts: { lang: string; onInterim?: (t: string) => void }): { result: Promise<string>; stop: () => void };
  speak(text: string, opts: { lang: string; rate?: number; pitch?: number; voiceURI?: string; onEnd?: () => void }): void;
  pause(): void;
  resume(): void;
  cancel(): void;
}
