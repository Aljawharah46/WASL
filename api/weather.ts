/**
 * GET /api/weather?points=lat,lng;lat,lng — hourly 72 h weather (+ dust where available) for up to
 * 8 institutional sites, from Open-Meteo (free, no key, non-commercial licence, CC BY 4.0).
 * Coordinates must be inside the Saudi service area. Responses carry the attribution.
 */
import { checkOrigin, guard, json, requireMethod, ApiFailure } from '../server/http.js';
import { parsePoints } from '../shared/weather.js';
import { weatherFor } from '../server/weather.js';

export async function GET(req: Request) {
  return guard(async () => {
    requireMethod(req, 'GET');
    checkOrigin(req);
    const pts = parsePoints(new URL(req.url).searchParams.get('points'));
    if (!pts) throw new ApiFailure('bad_request');
    const snap = await weatherFor(pts);
    return json(snap);
  });
}
