import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth, usePrefs } from '../app/providers';
import { store, useAppState } from '../store/store';
import { services } from '../services';
import { initEngine, type EngineContext } from '../services/assistant/engine';
import { conversationTurn, complaintOf } from '../services/ai/conversation';
import { aiStatus, onAiStatusChange, type AiErrorCode, type AiStatus } from '../services/ai/client';
import { emptyComplaint } from '../../shared/complaint';
import type { ChatMessage, DraftConversation } from '../types';
import { nowIso, uid } from '../lib/utils';

/** Live AI service availability (booleans from /api/status; never keys). */
export function useAiStatus() {
  const [s, setS] = useState<AiStatus | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => aiStatus().then((v) => { if (alive) setS(v); });
    load();
    const off = onAiStatusChange(load);
    return () => { alive = false; off(); };
  }, []);
  return s;
}

/**
 * ONE conversation per customer, shared by the written and voice channels and persisted in the
 * shared store: switching channels keeps the history, the collected complaint and the stage.
 * Every message — typed or transcribed — goes through the same conversationTurn().
 */
export function useAssistantSession() {
  const { user } = useAuth();
  const { prefs, l } = usePrefs();
  const state = useAppState();
  const [thinking, setThinking] = useState(false);
  const [fallback, setFallback] = useState<AiErrorCode | null>(null);
  const inFlight = useRef(false);

  const ctx: EngineContext = useMemo(() => ({
    lang: prefs.lang,
    customerName: user?.name ?? '',
    providers: state.orgs.filter((o) => o.type === 'provider' && o.handles.some((h) => h !== 'enterprise')).map((o) => ({ id: o.id, name: l(o.name) })),
    profile: user?.services?.map((s) => ({
      type: s.type, providerId: s.providerId,
      providerName: l(state.orgs.find((o) => o.id === s.providerId)!.name), region: user.region,
    })),
  }), [prefs.lang, user, state.orgs, l]);

  const draft: DraftConversation | undefined = user ? state.drafts[user.id] : undefined;

  const ensure = useCallback((): DraftConversation => {
    if (!user) throw new Error('no user');
    const existing = store.get().drafts[user.id];
    if (existing) return existing;
    const d: DraftConversation = {
      messages: [{ id: uid('m'), from: 'assistant', text: services.assistant.greeting(ctx), at: nowIso(), channel: 'text', source: 'app' }],
      engine: initEngine(), complaint: emptyComplaint(), updatedAt: nowIso(),
    };
    store.update((s) => { s.drafts[user.id] = d; });
    return d;
  }, [user, ctx]);

  /** Send one finalized customer message. Duplicate submissions while a turn is running are ignored. */
  const send = useCallback(async (text: string, channel: ChatMessage['channel']) => {
    if (!user || !text.trim() || inFlight.current) return null;
    inFlight.current = true;
    const d = ensure();
    const before = d.messages;
    const msg: ChatMessage = { id: uid('m'), from: 'customer', text: text.trim(), at: nowIso(), channel };
    store.update((s) => { s.drafts[user.id] = { ...d, complaint: complaintOf(d), messages: [...d.messages, msg], updatedAt: nowIso() }; });
    setThinking(true);
    try {
      const r = await conversationTurn(d, before, text.trim(), ctx);
      setFallback(r.fallbackReason ?? null);
      const reply: ChatMessage = { id: uid('m'), from: 'assistant', text: r.reply, at: nowIso(), channel, source: r.source };
      store.update((s) => {
        const cur = s.drafts[user.id];
        if (!cur) return;
        cur.messages.push(reply);
        cur.engine = r.engine;
        cur.complaint = r.complaint;
        cur.updatedAt = nowIso();
        if (r.summary) cur.summary = r.summary; else delete cur.summary;
      });
      return { ...reply, done: r.done };
    } finally { setThinking(false); inFlight.current = false; }
  }, [user, ensure, ctx]);

  const restart = useCallback(() => {
    if (!user) return;
    setFallback(null);
    store.update((s) => { delete s.drafts[user.id]; });
  }, [user]);

  const customerCount = draft?.messages.filter((m) => m.from === 'customer').length ?? 0;
  const done = !!draft?.engine.done;
  return {
    draft, ensure, send, restart, thinking, ctx, fallback,
    stage: (done ? 3 : customerCount === 0 ? 0 : customerCount <= 1 ? 1 : 2) as 0 | 1 | 2 | 3,
    done,
  };
}
