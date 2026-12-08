/**
 * Single shared prototype state used by EVERY portal (customer, organizations, regulator).
 * Changes are persisted through the StorageAdapter and broadcast to other open tabs,
 * so an action in the organization portal immediately updates the customer view.
 */
import { useSyncExternalStore } from 'react';
import type { AppState } from '../types';
import { localStorageAdapter } from '../services/mock/localStorageAdapter';
import { buildSeed, migrateState, SEED_VERSION, syncGovSites } from '../data/seed';
import { IS_DEMO, rebaseTimestamps } from '../demo/demoMode';
import { buildDemoSeed } from '../demo/demoSeed';

/** Demo mode: its own deterministic scenario in its own (session) namespace. */
const seed = (): AppState => (IS_DEMO ? buildDemoSeed() : buildSeed());

const adapter = localStorageAdapter;
let state: AppState = init();
const listeners = new Set<() => void>();

function init(): AppState {
  const loaded = adapter.load();
  if (IS_DEMO) {
    // created once per demo session; on every later page load the scenario is moved to the present
    // (all timestamps shifted together), so forecasts never age out while recording
    if (loaded && loaded.version === SEED_VERSION) { if (rebaseTimestamps(loaded)) adapter.save(loaded); return loaded; }
    const fresh = seed();
    adapter.save(fresh);
    return fresh;
  }
  if (loaded && loaded.version === SEED_VERSION) { if (syncGovSites(loaded)) adapter.save(loaded); return loaded; }
  // older stored demo data is upgraded in place — never silently discarded
  const migrated = loaded ? migrateState(loaded) : null;
  if (migrated) { adapter.save(migrated); return migrated; }
  const fresh = buildSeed();
  adapter.save(fresh);
  return fresh;
}

const emit = () => listeners.forEach((l) => l());

adapter.onExternalChange((s) => { state = s; emit(); });

export const store = {
  get: () => state,
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  /** Apply a mutation to a cloned draft, then persist and notify. */
  update(mutator: (draft: AppState) => void) {
    const draft = structuredClone(state);
    mutator(draft);
    state = draft;
    adapter.save(state);
    emit();
  },
  reset() {
    state = seed();
    adapter.save(state);
    emit();
  },
};

export function useAppState(): AppState {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
