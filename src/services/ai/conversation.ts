/**
 * The unified WASL conversation service — the ONLY place a customer message is processed,
 * whether it was typed or spoken (speech arrives here already transcribed).
 *
 *   text / transcribed speech → conversationTurn() → shared Gemini engine (server) → validated complaint
 *                                                  ↘ rule-based engine (fallback, same complaint state)
 *
 * The application — not the model — decides completeness (shared/complaint.ts `missingFields`).
 * Nothing here creates a case: that only happens after explicit customer approval (SummaryReview).
 */
import {
  LIMITS, NONE, UNKNOWN, emptyComplaint, missingFields, questionFor, toCaseSummary,
  type AiComplaint, type AssistantTurnRequest, type Lang, type RequiredField,
} from '../../../shared/complaint';
import { step, UNKNOWN as ENGINE_UNKNOWN, initEngine, type EngineContext, type EngineState } from '../assistant/engine';
import type { CaseSummary, ChatMessage, DraftConversation } from '../../types';
import { AiError, aiStatus, assistantTurn } from './client';

export interface TurnResult {
  reply: string;
  source: 'ai' | 'rules';
  complaint: AiComplaint;
  engine: EngineState;
  done: boolean;
  summary?: CaseSummary;
  /** set when the AI service failed and the rule-based fallback answered this turn */
  fallbackReason?: AiError['code'];
}

/* -------------------------------------------- rule-engine ⇄ complaint bridge */
const fromSlot = (v: string | undefined) => (v === undefined ? null : v === ENGINE_UNKNOWN ? UNKNOWN : v);
const toSlot = (v: string | null) => (v === null ? undefined : v === UNKNOWN || v === NONE ? ENGINE_UNKNOWN : v);

/** Load the shared complaint into the rule engine so a fallback turn never re-asks answered questions. */
export function complaintToEngine(c: AiComplaint, eng: EngineState): EngineState {
  const st: EngineState = structuredClone(eng);
  const s = st.slots;
  const put = (k: keyof EngineState['slots'], v: string | null) => { const x = toSlot(v); if (x !== undefined) s[k] = x; };
  if (c.service) st.service = c.service;
  put('start', c.startTime); put('pattern', c.frequency);
  if (c.symptom) put('symptom', c.symptom);
  if (c.providerId) put('provider', c.providerId);
  if (c.region) put('region', c.region);
  if (c.previousContact) put('contact', c.previousContact);
  put('contactWhen', c.previousContactWhen);
  if (c.previousRef) s.ref = c.previousRef === NONE || c.previousRef === UNKNOWN ? ENGINE_UNKNOWN : c.previousRef;
  put('details', c.details);
  if (c.service === 'billing') put('charge', c.impact);
  return st;
}

/** Read the rule engine's slots back into the shared complaint (never overwrites known values with blanks). */
export function engineToComplaint(st: EngineState, prev: AiComplaint): AiComplaint {
  const s = st.slots;
  const c = { ...prev };
  const take = <K extends keyof AiComplaint>(k: K, v: string | null) => { if (v !== null) (c[k] as string | null) = v; };
  if (st.service) c.service = st.service;
  take('startTime', fromSlot(s.start)); take('frequency', fromSlot(s.pattern));
  take('symptom', fromSlot(s.symptom));
  take('providerId', fromSlot(s.provider));
  take('region', fromSlot(s.region));
  take('previousContact', fromSlot(s.contact));
  take('previousContactWhen', fromSlot(s.contactWhen));
  take('previousRef', fromSlot(s.ref));
  take('details', fromSlot(s.details));
  if (st.service === 'billing') take('impact', fromSlot(s.charge));
  else if (s.location && s.location !== ENGINE_UNKNOWN) c.impact = c.impact ?? s.location;
  if (c.previousContact === 'no' && !c.previousRef) c.previousRef = NONE;
  return c;
}

/** Older drafts (before the shared complaint existed) are upgraded from their engine state. */
export const complaintOf = (d: DraftConversation): AiComplaint => d.complaint ?? engineToComplaint(d.engine ?? initEngine(), emptyComplaint());

/** Mark everything still missing as "unknown" — used only when the conversation must wrap up. */
function closeOut(c: AiComplaint, missing: RequiredField[]): AiComplaint {
  const out = { ...c };
  for (const f of missing) {
    if (f === 'service') out.service = 'other';
    else if (f === 'symptom') out.symptom = UNKNOWN;
    else if (f === 'providerId') out.providerId = UNKNOWN;
    else if (f === 'region') out.region = UNKNOWN;
    else if (f === 'previousContact') out.previousContact = UNKNOWN;
    else (out[f] as string | null) = UNKNOWN;
  }
  return out;
}

const hasQuestion = (t: string) => /[?؟]/.test(t);

/** Recent history for the model, oldest first, bounded (session/history limits). */
function historyFor(messages: ChatMessage[], text: string): AssistantTurnRequest['history'] {
  const h = messages.map((m) => ({ role: m.from, text: m.text.slice(0, LIMITS.maxMessageChars) }));
  h.push({ role: 'customer', text: text.slice(0, LIMITS.maxMessageChars) });
  return h.slice(-LIMITS.maxHistory);
}

/**
 * Process one customer message (typed or transcribed) against the shared draft.
 * `messages` = the conversation BEFORE this message.
 */
export async function conversationTurn(draft: DraftConversation, messages: ChatMessage[], text: string, ctx: EngineContext): Promise<TurnResult> {
  const lang: Lang = ctx.lang;
  const prev = complaintOf(draft);
  const wasDone = !!draft.engine?.done;
  const customerTurns = messages.filter((m) => m.from === 'customer').length + 1;
  const firstText = messages.find((m) => m.from === 'customer')?.text ?? text;

  let reply = '';
  let source: TurnResult['source'] = 'ai';
  let complaint = prev;
  let engine: EngineState = structuredClone(draft.engine ?? initEngine());
  let fallbackReason: TurnResult['fallbackReason'];

  const status = await aiStatus();
  if (status.ai) {
    try {
      const r = await assistantTurn({
        lang, complaint: prev, history: historyFor(messages, text),
        profile: (ctx.profile ?? []).map((p) => ({ service: p.type, providerId: p.providerId })),
      });
      reply = r.reply;
      complaint = r.complaint;
      engine = complaintToEngine(complaint, engine);
      engine.turns += 1;
      if (!engine.firstText) engine.firstText = firstText;
    } catch (e) {
      fallbackReason = e instanceof AiError ? e.code : 'provider';
    }
  }
  if (!status.ai || fallbackReason) {
    source = 'rules';
    const r = step(complaintToEngine(prev, engine), text, ctx);
    engine = r.state;
    reply = r.reply;
    complaint = engineToComplaint(engine, prev);
    if (r.done) complaint = closeOut(complaint, missingFields(complaint)); // the rule engine's plan is finished
  }

  // ---- the application decides completeness (same rule for text and voice) ----
  let missing = missingFields(complaint);
  if (missing.length && customerTurns >= LIMITS.maxCustomerTurns) { complaint = closeOut(complaint, missing); missing = []; }
  const done = missing.length === 0;
  engine.done = done;
  engine.lastAsked = done ? undefined : engine.lastAsked;

  if (!done && !hasQuestion(reply)) reply = `${reply} ${questionFor(missing[0], lang)}`.trim();
  if (done && !wasDone) {
    // Nothing is missing any more: a reply that still asks something would contradict the summary.
    // The app's fixed sentence below announces the summary, so drop a model reply that does it too.
    if (hasQuestion(reply) || /ملخص|summary/i.test(reply)) reply = lang === 'ar' ? 'شكرًا لك، وصلتني كل المعلومات اللازمة.' : 'Thank you, I have all the information I need.';
    reply = `${reply} ${lang === 'ar'
      ? 'جهّزت لك ملخصًا لتراجعه وتعتمده. لن تُنشأ أي حالة قبل اعتمادك.'
      : 'I’ve prepared a summary for you to review and approve. No case is created until you approve it.'}`.trim();
  }

  const extras = engine.extra ?? [];
  return {
    reply, source, complaint, engine, done, fallbackReason,
    summary: done ? toCaseSummary(complaint, firstText, lang, source === 'rules' ? extras : []) : undefined,
  };
}

