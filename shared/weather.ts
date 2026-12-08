/**
 * Normalized weather data shared by the /api/weather server route and the browser.
 *
 * Source: Open-Meteo (https://open-meteo.com) — forecast API (weather) and air-quality API (dust,
 * from the Copernicus Atmosphere Monitoring Service, CAMS). No API key. The free API is licensed
 * for NON-COMMERCIAL use; data under CC BY 4.0, attribution required.
 */

export interface WeatherHour {
  /** start of the hour, ISO UTC */
  t: string;
  tempC: number | null;
  /** precipitation (rain + showers + snow) in the hour, mm */
  precipMm: number | null;
  /** WMO weather code (95 thunderstorm, 96/99 thunderstorm with hail) */
  code: number | null;
  gustKmh: number | null;
  /** surface dust concentration, µg/m³ (null when not available) */
  dustUgm3: number | null;
}
export interface WeatherLocation { lat: number; lng: number; hours: WeatherHour[] }

export type WeatherSourceMode = 'live' | 'cached' | 'simulated' | 'unavailable';

export interface WeatherSnapshot {
  /** live = fetched now; cached = an earlier live fetch reused; simulated = demo scenario; unavailable = nothing */
  source: WeatherSourceMode;
  fetchedAt: string | null;
  dustSupported: boolean;
  locations: WeatherLocation[];
  attribution: string;
  /** why data is cached / unavailable, if so */
  reason?: string;
}

export const OPEN_METEO_ATTRIBUTION =
  'Weather data by Open-Meteo.com (CC BY 4.0). Dust: Copernicus Atmosphere Monitoring Service (CAMS) via Open-Meteo.';

export const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
export const AIR_QUALITY_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
export const FORECAST_HOURS = 72;
export const MAX_POINTS = 8;

/** Only coordinates inside a box around Saudi Arabia are accepted (the route is not a general proxy). */
export const inServiceArea = (lat: number, lng: number) => lat >= 16 && lat <= 33 && lng >= 34 && lng <= 56;

/** "lat,lng;lat,lng" → validated, rounded (3 decimals ≈ 100 m) points, or null if invalid. */
export function parsePoints(raw: string | null): { lat: number; lng: number }[] | null {
  if (!raw || raw.length > 400) return null;
  const pts = raw.split(';').map((p) => p.split(',').map(Number));
  if (!pts.length || pts.length > MAX_POINTS) return null;
  const out: { lat: number; lng: number }[] = [];
  for (const p of pts) {
    if (p.length !== 2 || !p.every(Number.isFinite) || !inServiceArea(p[0], p[1])) return null;
    out.push({ lat: Math.round(p[0] * 1000) / 1000, lng: Math.round(p[1] * 1000) / 1000 });
  }
  return out;
}

export const pointsKey = (pts: { lat: number; lng: number }[]) => pts.map((p) => `${p.lat},${p.lng}`).join(';');

export function forecastQuery(pts: { lat: number; lng: number }[]) {
  const q = new URLSearchParams({
    latitude: pts.map((p) => p.lat).join(','), longitude: pts.map((p) => p.lng).join(','),
    hourly: 'temperature_2m,precipitation,weather_code,wind_gusts_10m',
    forecast_days: '4', timezone: 'GMT', timeformat: 'unixtime', wind_speed_unit: 'kmh',
  });
  return `${FORECAST_URL}?${q}`;
}
export function airQualityQuery(pts: { lat: number; lng: number }[]) {
  const q = new URLSearchParams({
    latitude: pts.map((p) => p.lat).join(','), longitude: pts.map((p) => p.lng).join(','),
    hourly: 'dust', forecast_days: '4', timezone: 'GMT', timeformat: 'unixtime',
  });
  return `${AIR_QUALITY_URL}?${q}`;
}

type Hourly = { time?: unknown; [k: string]: unknown };
const asList = (j: unknown): { hourly?: Hourly }[] => (Array.isArray(j) ? j : j && typeof j === 'object' ? [j as { hourly?: Hourly }] : []);
const numAt = (arr: unknown, i: number) => {
  const v = Array.isArray(arr) ? arr[i] : undefined;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};

/**
 * Turn Open-Meteo responses (one object, or an array for several locations) into normalized
 * locations. `air` may be null (dust unsupported or failed). Throws if the forecast is malformed.
 * `fromMs`: keep the 72 hours starting at that hour. Open-Meteo days start at 00:00 GMT, so without it the
 * first hours of the day (already past) would be kept and the horizon would end short of +72 h.
 */
export function normalizeOpenMeteo(pts: { lat: number; lng: number }[], forecast: unknown, air: unknown | null, fromMs?: number): { locations: WeatherLocation[]; dustSupported: boolean } {
  const f = asList(forecast);
  if (f.length !== pts.length) throw new Error('forecast_shape');
  const a = air ? asList(air) : [];
  const dustSupported = a.length === pts.length && a.every((x) => Array.isArray(x.hourly?.dust));
  const locations = pts.map((p, li) => {
    const h = f[li].hourly;
    const times = Array.isArray(h?.time) ? (h!.time as unknown[]) : null;
    if (!times) throw new Error('forecast_shape');
    const dustByT = new Map<number, number | null>();
    if (dustSupported) {
      const ah = a[li].hourly!;
      (ah.time as unknown[]).forEach((t, i) => { if (typeof t === 'number') dustByT.set(t, numAt(ah.dust, i)); });
    }
    const hours: WeatherHour[] = [];
    const fromS = fromMs == null ? -Infinity : Math.floor(fromMs / 3_600_000) * 3_600;
    times.forEach((t, i) => {
      if (typeof t !== 'number' || t < fromS || hours.length >= FORECAST_HOURS) return;
      hours.push({
        t: new Date(t * 1000).toISOString(),
        tempC: numAt(h!.temperature_2m, i), precipMm: numAt(h!.precipitation, i),
        code: numAt(h!.weather_code, i), gustKmh: numAt(h!.wind_gusts_10m, i),
        dustUgm3: dustSupported ? (dustByT.get(t) ?? null) : null,
      });
    });
    return { lat: p.lat, lng: p.lng, hours };
  });
  return { locations, dustSupported };
}
