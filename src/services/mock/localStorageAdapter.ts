import type { AppState } from '../../types';
import type { StorageAdapter } from '../contracts';

export const STATE_KEY = 'wasl.prototype.state.v1';

/** Database-operations mock: whole-state persistence in the browser's LocalStorage. */
export const localStorageAdapter: StorageAdapter = {
  load() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      return raw ? (JSON.parse(raw) as AppState) : null;
    } catch { return null; }
  },
  save(state) {
    try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch { /* storage full or blocked — state stays in memory */ }
  },
  clear() { try { localStorage.removeItem(STATE_KEY); } catch { /* ignore */ } },
  onExternalChange(cb) {
    const h = (e: StorageEvent) => {
      if (e.key !== STATE_KEY || !e.newValue) return;
      try { cb(JSON.parse(e.newValue) as AppState); } catch { /* ignore */ }
    };
    window.addEventListener('storage', h);
    return () => window.removeEventListener('storage', h);
  },
};
