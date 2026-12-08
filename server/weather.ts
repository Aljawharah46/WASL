/**
 * Open-Meteo client for /api/weather: timeout, in-memory cache and stale fallback.
 * No key, no user data sent — only rounded site coordinates. Nothing is logged except error codes.
 *
 * Cache: fresh for 30 min; if Open-Meteo is down, the last good copy is served for up to 6 h,
 * labelled "cached". On Vercel the cache is per serverless instance (best effort).
 */
import { ApiFailure, timeoutSignal } from './http.js';
import { OPEN_METEO_ATTRIBUTION, airQualityQuery, forecastQuery, normalizeOpenMeteo, pointsKey, type WeatherSnapshot } from '../shared/weather.js';

export const FRESH_MS = 30 * 60_000;
export const STALE_MS = 6 * 3_600_000;
export const TIMEOUT_MS = 6_000;

const cache = new Map<string, { at: number; snap: WeatherSnapshot }>();
let lastUpstreamCall = 0;

/** test hook */
export function _resetWeatherCache() { cache.clear(); lastUpstreamCall = 0; }

async function getJson(url: string): Promise<unknown> {
  const t = timeoutSignal(TIMEOUT_MS);
  try {
    const r = await fetch(url, { signal: t.signal, headers: { accept: 'application/json' } });
    if (!r.ok) throw new ApiFailure(r.status === 429 ? 'quota' : 'provider');
    return await r.json();
  } catch (e) {
    if (e instanceof ApiFailure) throw e;
    throw new ApiFailure((e as Error)?.name === 'AbortError' ? 'timeout' : 'provider');
  } finally { t.done(); }
}

export async function weatherFor(pts: { lat: number; lng: number }[], now = Date.now()): Promise<WeatherSnapshot> {
  const key = pointsKey(pts);
  const hit = cache.get(key);
  if (hit && now - hit.at < FRESH_MS) return { ...hit.snap, source: 'cached', reason: 'fresh_cache' };
  // at most one upstream round per second per instance (keeps a burst of new keys from hammering the API)
  if (now - lastUpstreamCall < 1_000 && !hit) throw new ApiFailure('rate_limited');
  lastUpstreamCall = now;
  try {
    const [forecast, air] = await Promise.all([
      getJson(forecastQuery(pts)),
      getJson(airQualityQuery(pts)).catch(() => null), // dust is optional
    ]);
    let norm;
    try { norm = normalizeOpenMeteo(pts, forecast, air, now); } catch { throw new ApiFailure('invalid_response'); }
    const snap: WeatherSnapshot = { source: 'live', fetchedAt: new Date(now).toISOString(), attribution: OPEN_METEO_ATTRIBUTION, ...norm };
    cache.set(key, { at: now, snap });
    if (cache.size > 200) cache.delete(cache.keys().next().value!);
    return snap;
  } catch (e) {
    if (hit && now - hit.at < STALE_MS) return { ...hit.snap, source: 'cached', reason: e instanceof ApiFailure ? e.code : 'provider' };
    throw e;
  }
}
