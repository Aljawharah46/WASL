/**
 * LIVE Open-Meteo integration check (real network, no key needed).
 * Fetches the 72 h forecast + dust for the demo hospital's four site coordinates through the same
 * server code as /api/weather, then runs the risk engine on it. Prints a summary only.
 *
 *   npm.cmd run check:weather
 */
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false, root: process.cwd(), logLevel: 'error', appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false },
});
const load = (p) => vite.ssrLoadModule(p);
let code = 0;
try {
  const { buildSeed } = await load('/src/data/seed.ts');
  const SRV = await load('/server/weather.ts');
  const WD = await load('/src/services/intelligence/weatherData.ts');
  const WX = await load('/src/services/intelligence/weather.ts');
  const E = await load('/src/services/intelligence/engine.ts');
  const s = buildSeed();
  const pts = WD.sitePoints(s.gov[0].sites);
  const t0 = Date.now();
  const snap = await SRV.weatherFor(pts);
  const ms = Date.now() - t0;
  const now = Date.now();
  console.log(`source: ${snap.source} (${ms} ms), fetchedAt: ${snap.fetchedAt}`);
  console.log(`locations: ${snap.locations.length}, hours each: ${snap.locations.map((l) => l.hours.length).join('/')}, dust supported: ${snap.dustSupported}`);
  const vals = (k) => snap.locations.flatMap((l) => l.hours.map((h) => h[k])).filter((v) => v != null);
  const range = (k) => { const v = vals(k); return v.length ? `${Math.min(...v)}…${Math.max(...v)}` : 'n/a'; };
  console.log(`temp °C ${range('tempC')} | precip mm/h ${range('precipMm')} | gusts km/h ${range('gustKmh')} | dust µg/m³ ${range('dustUgm3')}`);
  for (const [i, l] of snap.locations.entries()) {
    const w = WX.hazardWindows(l.hours, now);
    console.log(`  ${s.gov[0].sites[i].id}: ${w.length ? w.map((x) => `${x.hazard}/${x.severity} ${x.from.slice(5, 13)}h`).join(', ') : 'no hazard windows in the next 72 h'}`);
  }
  const r = E.assessRisk(s, { now, weather: snap });
  const wx = r.forecasts.filter((f) => f.kind === 'weather');
  console.log(`engine weatherMode: ${r.weatherMode}; weather forecasts: ${wx.length}${wx.length ? ' → ' + wx.map((f) => `${f.id} ${f.level}`).join(', ') : ''}`);
  console.log(`attribution: ${snap.attribution}`);
  if (snap.source !== 'live' || snap.locations.length !== pts.length || !snap.locations.every((l) => l.hours.length >= 48)) code = 1;
} catch (e) {
  console.log(`LIVE CHECK FAILED: ${e?.code ?? e?.name ?? 'error'}`);
  code = 1;
}
await vite.close();
process.exit(code);
