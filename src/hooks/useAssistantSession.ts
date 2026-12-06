import { useCallback, useMemo, useState } from 'react';
import { useAuth, usePrefs } from '../app/providers';
import { store, useAppState } from '../store/store';
import { services } from '../services';
import { initEngine, stage, type EngineContext } from '../services/assistant/engine';
import type { ChatMessage, DraftConversation } from '../types';
import { nowIso, uid } from '../lib/utils';

/**
 * One conversation draft per customer, shared by text and voice modes and
 * persisted in the shared store — switching modes never loses context.
 */
export function useAssistantSession() {
  const { user } = useAuth();
  const { prefs, l } = usePrefs();
  const state = useAppState();
  const [thinking, setThinking] = useState(false);

  const ctx: EngineContext = useMemo(() => ({
    lang: prefs.lang,
    customerName: user?.name ?? '',
    providers: state.orgs.filter((o) => o.type === 'provider').map((o) => ({ id: o.id, name: l(o.name) })),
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
      messages: [{ id: uid('m'), from: 'assistant', text: services.assistant.greeting(ctx), at: nowIso(), channel: 'text' }],
      engine: initEngine(), updatedAt: nowIso(),
    };
    store.update((s) => { s.drafts[user.id] = d; });
    return d;
  }, [user, ctx]);

  const send = useCallback(async (text: string, channel: ChatMessage['channel']) => {
    if (!user || !text.trim()) return null;
    const d = ensure();
    const msg: ChatMessage = { id: uid('m'), from: 'customer', text: text.trim(), at: nowIso(), channel };
    store.update((s) => { s.drafts[user.id] = { ...d, messages: [...d.messages, msg], updatedAt: nowIso() }; });
    setThinking(true);
    try {
      const r = await services.assistant.respond(d.engine, text, ctx);
      const reply: ChatMessage = { id: uid('m'), from: 'assistant', text: r.reply, at: nowIso(), channel };
      store.update((s) => {
        const cur = s.drafts[user.id];
        if (!cur) return;
        cur.messages.push(reply);
        cur.engine = r.state;
        cur.updatedAt = nowIso();
        if (r.done) cur.summary = services.assistant.summarize(r.state, ctx);
      });
      return { ...reply, done: r.done };
    } finally { setThinking(false); }
  }, [user, ensure, ctx]);

  const restart = useCallback(() => {
    if (!user) return;
    store.update((s) => { delete s.drafts[user.id]; });
  }, [user]);

  return {
    draft, ensure, send, restart, thinking, ctx,
    stage: draft ? stage(draft.engine) : 0,
    done: !!draft?.engine.done,
  };
}
