/**
 * WASL Intelligence — getting weather into the risk engine.
 *
 *   loadWeather()            live Open-Meteo data through /api/weather; if that fails, the last good
 *                            copy saved in this browser (≤ 12 h, labelled "cached"); otherwise
 *                            "unavailable" — the engine then simply produces no weather forecasts.
 *   simulatedSevereWeather() a DETERMINISTIC severe-weather scenario for demonstrations. It is labelled
 *                            "simulated" everywhere and is never presented as a real forecast.
 */
import { OPEN_METEO_ATTRIBUTION, FORECAST_HOURS, type WeatherHour, type WeatherLocation, type WeatherSnapshot } from '../../../shared/weather';

export type { WeatherHour, WeatherLocation, WeatherSnapshot } from '../../../shared/weather';

export const WEATHER_STORAGE_KEY = 'wasl.intelligence.weather.v1';
export const CLIENT_STALE_MS = 12 * 3_600_000;
export const CLIENT_TIMEOUT_MS = 8_000;
const HOUR = 3_600_000;

export const sitePoints = (sites: { geo: { lat: number; lng: number } }[]) =>
  sites.map((x) => ({ lat: Math.round(x.geo.lat * 1000) / 1000, lng: Math.round(x.geo.lng * 1000) / 1000 }));

export const unavailableWeather = (reason: string): WeatherSnapshot =>
  ({ source: 'unavailable', fetchedAt: null, dustSupported: false, locations: [], attribution: OPEN_METEO_ATTRIBUTION, reason });

function isSnapshot(x: unknown): x is WeatherSnapshot {
  const o = x as WeatherSnapshot;
  return !!o && typeof o === 'object' && Array.isArray(o.locations) && typeof o.source === 'string'
    && o.locations.every((l) => typeof l.lat === 'number' && typeof l.lng === 'number' && Array.isArray(l.hours));
}

export interface LoadWeatherOptions {
  fetchImpl?: typeof fetch;
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
  now?: number;
  timeoutMs?: number;
}

export async function loadWeather(points: { lat: number; lng: number }[], o: LoadWeatherOptions = {}): Promise<WeatherSnapshot> {
  const fetchImpl = o.fetchImpl ?? globalThis.fetch;
  const storage = o.storage ?? globalThis.localStorage;
  const now = o.now ?? Date.now();
  const key = points.map((p) => `${p.lat},${p.lng}`).join(';');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), o.timeoutMs ?? CLIENT_TIMEOUT_MS);
  let reason = 'network';
  try {
    const r = await fetchImpl(`/api/weather?points=${encodeURIComponent(key)}`, { signal: ctrl.signal });
    if (r.ok) {
      const snap = await r.json();
      if (isSnapshot(snap) && (snap.source === 'live' || snap.source === 'cached')) {
        try { storage?.setItem(WEATHER_STORAGE_KEY, JSON.stringify({ key, savedAt: now, snap })); } catch { /* storage disabled */ }
        return snap;
      }
      reason = 'invalid_response';
    } else reason = `http_${r.status}`;
  } catch (e) {
    reason = (e as Error)?.name === 'AbortError' ? 'timeout' : 'network';
  } finally { clearTimeout(timer); }
  // offline fallback: the last good copy in this browser
  try {
    const raw = storage?.getItem(WEATHER_STORAGE_KEY);
    const saved = raw ? JSON.parse(raw) : null;
    if (saved && saved.key === key && now - saved.savedAt < CLIENT_STALE_MS && isSnapshot(saved.snap)) {
      return { ...saved.snap, source: 'cached', reason };
    }
  } catch { /* corrupt copy */ }
  return unavailableWeather(reason);
}

/**
 * Deterministic severe-weather scenario (demo). Relative to `anchorMs`, every run is identical:
 *   +3 h … +8 h   dust storm (dust up to ~1,800 µg/m³, gusts to ~70 km/h)
 *   +10 h … +15 h thunderstorm with heavy rain (up to ~18 mm/h) and gusts to ~85 km/h
 * Each further location is reached one hour later, as a storm moving across the city would.
 */
export function simulatedSevereWeather(points: { lat: number; lng: number }[], anchorMs: number): WeatherSnapshot {
  const start = Math.floor(anchorMs / HOUR) * HOUR;
  const bell = (h: number, a: number, b: number) => (h < a || h > b ? 0 : Math.sin(((h - a + 0.5) / (b - a + 1)) * Math.PI));
  const locations: WeatherLocation[] = points.map((p, li) => {
    const hours: WeatherHour[] = [];
    for (let i = 0; i < FORECAST_HOURS; i++) {
      const h = i - li; // storm reaches each site one hour after the previous one
      const dust = bell(h, 3, 8), storm = bell(h, 10, 15);
      const local = (new Date(start + i * HOUR).getUTCHours() + 3) % 24;
      const temp = 24 + 9 * Math.sin(((local - 9) / 24) * 2 * Math.PI) - 6 * storm;
      hours.push({
        t: new Date(start + i * HOUR).toISOString(),
        tempC: Math.round(temp * 10) / 10,
        precipMm: Math.round(18 * storm * storm * 10) / 10,
        code: storm > 0.35 ? 95 : storm > 0 ? 61 : dust > 0.3 ? 6 : 1,
        gustKmh: Math.round(25 + 45 * dust + 60 * storm),
        dustUgm3: Math.round(60 + 1750 * dust * dust),
      });
    }
    return { lat: p.lat, lng: p.lng, hours };
  });
  return {
    source: 'simulated', fetchedAt: new Date(anchorMs).toISOString(), dustSupported: true, locations,
    attribution: 'Simulated severe-weather scenario for demonstration — not a real forecast.',
  };
}
