/**
 * Service registry — the single place where implementations are chosen.
 * To integrate a real backend / AI / voice provider, implement the matching
 * interface from ./contracts and swap it here. Pages only import `services`.
 */
import { authService, caseService, intelligenceService, mockAssistant, notificationService } from './mock/services';
import { priorityService, routingService } from './mock/priorityRouting';
import { browserVoiceService } from './mock/voiceService';
import { localStorageAdapter } from './mock/localStorageAdapter';

export const services = {
  auth: authService,
  cases: caseService,
  assistant: mockAssistant,
  priority: priorityService,
  routing: routingService,
  notifications: notificationService,
  voice: browserVoiceService,
  db: localStorageAdapter,
  intelligence: intelligenceService,
};

export type { Actor } from './contracts';
export { WaslError } from './mock/caseOps';
