/**
 * Replaceable service contracts. The prototype ships mock implementations
 * (src/services/mock/*). A real backend / AI provider can be integrated by
 * implementing these interfaces and swapping them in src/services/index.ts.
 */
import type {
  AppState, CaseRecord, CaseSummary, ChatMessage, Channel, Incident, Notification,
  Organization, PriorityAssessment, Region, RoutingDecision, RoutingRecommendation, ReviewDecision, User, L,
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
  /** confident = false means the responsible organization could not be determined reliably (WASL operations review). */
  route(summary: CaseSummary, incident: Incident | undefined, orgs: Organization[]): RoutingDecision & { requiredAction: L; confident: boolean };
  /** Central recommendation after a reassignment request. Never proposes an intermediary automatically. */
  recommendAfterRejection(state: AppState, c: CaseRecord, text: string, fromOrgId: string): RoutingRecommendation;
  /** Which organization should receive a collaboration request (never the requester). */
  recommendCollaboration(state: AppState, c: CaseRecord, text: string, fromOrgId: string): RoutingRecommendation;
  /** shared-outage detection: link to an existing incident or open a new one */
  detectIncident(state: AppState, summary: CaseSummary, region: Region | undefined): Incident | undefined;
}

export interface NotificationService {
  push(state: AppState, n: Omit<Notification, 'id' | 'at' | 'read'>): void;
  forRecipient(state: AppState, recipients: string[]): Notification[];
}

export interface CaseService {
  createFromSummary(input: { customer: User; summary: CaseSummary; conversation: ChatMessage[]; channel: Channel }): CaseRecord;
  /** Government portal: create a case for a site/service of the signed-in entity (prototype). */
  createGovCase(input: import('./mock/govOps').GovCaseInput): CaseRecord;
  /** Accept a newly assigned case (or a proposed reassignment). `confirmed` = the single scope confirmation. */
  accept(caseId: string, actor: Actor, confirmed: boolean): void;
  /** Reject with a mandatory reason. The organization never chooses the next owner. */
  reject(caseId: string, actor: Actor, reason: string, evidence?: string): void;
  requestScopeReview(caseId: string, actor: Actor, reason: string, evidence?: string): void;
  startProcessing(caseId: string, actor: Actor): void;
  addUpdate(caseId: string, actor: Actor, text: string, customerVisible: boolean): void;
  /** WASL decides which organization receives the request; ownership never changes. */
  requestCollaboration(caseId: string, actor: Actor, t: { need: string; reason: string; deadlineHours: number }): void;
  updateTask(caseId: string, taskId: string, actor: Actor, patch: { status?: 'open' | 'in_progress' | 'done'; note?: string }): void;
  /** Complete processing (resolution explanation required; mandatory collaboration tasks must be done). */
  resolve(caseId: string, actor: Actor, text: string): void;
  /** WASL operations reviewers only. */
  decideReview(caseId: string, reviewId: string, actor: Actor, d: { outcome: Exclude<ReviewDecision['outcome'], 'auto'>; orgId?: string; justification: string }): void;
  answerInfoRequest(caseId: string, reviewId: string, actor: Actor, answer: string): void;
  regulatorReview(caseId: string, actor: Actor, note: string, requestPlan: boolean): void;
  simulateOverdue(caseId: string): void;
  runDeadlineCheck(): void;
  markRead(recipients: string[], caseId?: string): void;
  customerAddInfo(caseId: string, actor: Actor, text: string): void;
  rateResolution(caseId: string, actor: Actor, score: number, comment: string): void;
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
