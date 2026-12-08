import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * A view state (tab, open dialog, filter) kept in the URL so it can be deep-linked, refreshed and
 * shared. Only the listed values are accepted; anything else falls back to the default.
 * Updates replace the current history entry (switching tabs does not flood the back button).
 */
export function useUrlParam<T extends string>(key: string, allowed: readonly T[], def: T): [T, (v: T) => void];
export function useUrlParam<T extends string>(key: string, allowed: readonly T[], def: null): [T | null, (v: T | null) => void];
export function useUrlParam<T extends string>(key: string, allowed: readonly T[], def: T | null) {
  const [sp, setSp] = useSearchParams();
  const raw = sp.get(key);
  const value = raw !== null && (allowed as readonly string[]).includes(raw) ? (raw as T) : def;
  const set = useCallback((v: T | null) => {
    setSp((prev) => {
      const n = new URLSearchParams(prev);
      if (v === null || v === def) n.delete(key); else n.set(key, v);
      return n;
    }, { replace: true, preventScrollReset: true });
  }, [key, def, setSp]);
  return [value, set] as const;
}

/** Boolean flag in the URL (`?key=1`). */
export function useUrlFlag(key: string): [boolean, (v: boolean) => void] {
  const [v, set] = useUrlParam(key, ['1'] as const, null);
  return [v === '1', useCallback((on: boolean) => set(on ? '1' : null), [set])];
}
