/**
 * The ONE place the UI gets WASL Intelligence results. Pages never compute risk themselves:
 * this hook loads weather (live Open-Meteo via /api/weather, or the shared demo simulation), runs
 * the engine (services/intelligence/engine.ts) and applies role scope + organization plan.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppState } from '../store/store';
import { useAuth } from '../app/providers';
import { useNow } from './useNow';
import { assessRisk, visibleTo } from '../services/intelligence/engine';
import { planOf, planTable } from '../services/intelligence/entitlements';
import { loadWeather, simulatedSevereWeather, sitePoints, type WeatherSnapshot } from '../services/intelligence/weatherData';
import { DEFAULT_COST_ASSUMPTIONS, loadAssumptions, saveAssumptions, type CostAssumptions } from '../data/intelligence/costAssumptions';
import type { Viewer } from '../services/intelligence/types';
import { appStorage } from '../demo/demoMode';

const REFRESH_MS = 30 * 60_000;

export function useIntelligence() {
  const s = useAppState();
  const { user } = useAuth();
  const now = useNow(60_000);
  const sim = s.intelligence?.weatherSimulation ?? null;
  const points = useMemo(() => sitePoints((s.gov ?? []).flatMap((e) => e.sites)), [s.gov]);
  const key = points.map((p) => `${p.lat},${p.lng}`).join(';');

  const [live, setLive] = useState<WeatherSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (sim || !points.length) return;
    let alive = true;
    const load = () => { setLoading(true); loadWeather(points).then((w) => { if (alive) { setLive(w); setLoading(false); } }); };
    load();
    const id = window.setInterval(load, REFRESH_MS);
    return () => { alive = false; window.clearInterval(id); };
  }, [key, !!sim, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const simSnap = useMemo(() => (sim ? simulatedSevereWeather(points, new Date(sim.anchor).getTime()) : null), [sim?.anchor, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const weather = simSnap ?? live ?? undefined;

  const [assumptions, setAssumptions] = useState<CostAssumptions>(() => loadAssumptions(appStorage));
  const result = useMemo(() => assessRisk(s, { now, weather, assumptions }), [s, now, weather, assumptions]);
  const viewer: Viewer = user ? { role: user.role, orgId: user.orgId } : { role: 'customer' };
  const table = planTable(s);
  const visible = useMemo(() => visibleTo(result, viewer, s, table), [result, viewer.role, viewer.orgId, s, table]); // eslint-disable-line react-hooks/exhaustive-deps
  const platform = viewer.role === 'operations' || viewer.role === 'regulator';

  return {
    s, user, now, result, visible, weather, sim,
    weatherLoading: !sim && loading && !live,
    plan: platform ? ('platform' as const) : planOf(user?.orgId, now, table),
    entitled: !visible.locked?.length,
    assumptions,
    saveAssumptions: useCallback((input: unknown) => { const r = saveAssumptions(input, appStorage, assumptions); setAssumptions(r.assumptions); return r.errors; }, [assumptions]),
    resetAssumptions: useCallback(() => { saveAssumptions(DEFAULT_COST_ASSUMPTIONS, appStorage); setAssumptions(DEFAULT_COST_ASSUMPTIONS); }, []),
    reloadWeather: useCallback(() => setTick((x) => x + 1), []),
  };
}
