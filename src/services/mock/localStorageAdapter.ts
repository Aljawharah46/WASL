import type { AppState } from '../../types';
import type { StorageAdapter } from '../contracts';
import { IS_DEMO, appKey, appStorage } from '../../demo/demoMode';

/** In demo mode this is a separate, namespaced key in sessionStorage (see demo/demoMode.ts). */
export const STATE_KEY = appKey('wasl.prototype.state.v1');

/** Database-operations mock: whole-state persistence in the browser's LocalStorage. */
export const localStorageAdapter: StorageAdapter = {
  load() {
    try {
      const raw = appStorage?.getItem(STATE_KEY);
      return raw ? (JSON.parse(raw) as AppState) : null;
    } catch { return null; }
  },
  save(state) {
    try { appStorage?.setItem(STATE_KEY, JSON.stringify(state)); } catch { /* storage full or blocked — state stays in memory */ }
  },
  clear() { try { appStorage?.removeItem(STATE_KEY); } catch { /* ignore */ } },
  onExternalChange(cb) {
    const h = (e: StorageEvent) => {
      if (IS_DEMO || e.key !== STATE_KEY || !e.newValue) return; // demo tabs are isolated from every other window
      try { cb(JSON.parse(e.newValue) as AppState); } catch { /* ignore */ }
    };
    window.addEventListener('storage', h);
    return () => window.removeEventListener('storage', h);
  },
};
