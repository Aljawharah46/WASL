/**
 * Demo mode tests — the isolated recording scenario (offline, no network, no browser storage).
 *
 *   npm.cmd run test:demo
 */
import { createServer } from 'vite';
import assert from 'node:assert/strict';

const vite = await createServer({
  configFile: false, root: process.cwd(), logLevel: 'error', appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false },
});
const load = (p) => vite.ssrLoadModule(p);

const results = [];
async function test(id, name, fn) {
  try { await fn(); results.push([id, name, true]); console.log(`  PASS  ${id} ${name}`); }
  catch (e) { results.push([id, name, false]); console.log(`  FAIL  ${id} ${name}\n        ${e?.message?.split('\n')[0]}`); }
}

const { buildSeed } = await load('/src/data/seed.ts');
const { buildDemoSeed, DEMO_CASE_ID } = await load('/src/demo/demoSeed.ts');
const M = await load('/src/demo/demoMode.ts');
const DIR = await load('/src/demo/directory.ts');
const E = await load('/src/services/intelligence/engine.ts');
const W = await load('/src/services/intelligence/weatherData.ts');

const HOUR = 3_600_000;
const T0 = Date.now(); // the normal seed is relative to the real clock, so the demo is built for "now"
const demo = buildDemoSeed(T0);
const normal = buildSeed();
const caseOf = (s, id) => s.cases.find((c) => c.id === id);
const forecastsAt = (s, now) => {
  const sim = s.intelligence?.weatherSimulation;
  const pts = W.sitePoints((s.gov ?? []).flatMap((e) => e.sites));
  const weather = sim ? W.simulatedSevereWeather(pts, new Date(sim.anchor).getTime()) : undefined;
  return E.assessRisk(s, { now, weather }).forecasts;
};

console.log('Isolation and accounts');
await test('M1', 'outside a browser demo mode is off and storage keys are the normal ones', () => {
  assert.equal(M.IS_DEMO, false);
  assert.equal(M.appKey('wasl.prototype.session'), 'wasl.prototype.session');
});
await test('M2', 'every demo role maps to an EXISTING fictional account with the matching role', () => {
  for (const [k, r] of Object.entries(M.DEMO_ROLES)) {
    const u = demo.users.find((x) => x.id === r.userId);
    assert.ok(u, `${k}: user ${r.userId} missing`);
    assert.equal(u.email, r.email, `${k}: email`);
    assert.equal(u.role, r.role, `${k}: role`);
  }
});
await test('M3', 'the URL can only name role keys: user ids, e-mails and unknown keys are rejected', () => {
  for (const bad of ['u-hind', 'u-noura', 'customer@wasl.demo', 'admin', '__proto__', 'constructor', '', null]) assert.equal(M.isDemoRole(bad), false, String(bad));
  for (const ok of Object.keys(M.DEMO_ROLES)) assert.equal(M.isDemoRole(ok), true);
});
await test('M4', 'portal paths only accept their own roles', () => {
  assert.deepEqual(M.rolesForPath('/app/cases'), ['customer']);
  assert.deepEqual(M.rolesForPath('/org/tasks'), ['provider', 'intermediary']);
  assert.deepEqual(M.rolesForPath('/government/intelligence'), ['government']);
  assert.deepEqual(M.rolesForPath('/regulator/map'), ['regulator', 'operations']);
  assert.equal(M.rolesForPath('/login'), null);
  assert.equal(M.defaultRoleForPath('/org/login'), null);
});
await test('M5', 'every directory link uses a valid role for its portal and never carries a user id', () => {
  for (const g of DIR.DEMO_DIRECTORY) for (const l of g.links) {
    const href = DIR.demoHref(l, 'ar');
    const q = new URL(href, 'https://x.test').searchParams;
    assert.equal(q.get('demo'), '1', href);
    assert.ok(!/u-[a-z]/.test(href), `user id in ${href}`);
    const allowed = M.rolesForPath(l.path);
    if (allowed) assert.ok(l.role && allowed.includes(M.DEMO_ROLES[l.role].role), `role/path mismatch: ${href}`);
  }
});

console.log('Recording scenario');
await test('S1', `${DEMO_CASE_ID}: Noura's case, ONE owner (Sahab) with Rabet collaborating in the same passport`, () => {
  const c = caseOf(demo, DEMO_CASE_ID);
  assert.ok(c);
  assert.equal(c.customerId, 'u-noura');
  assert.equal(c.responsibleOrgId, 'sahab');
  assert.equal(c.status, 'in_progress');
  assert.ok(!c.overdue && !c.escalated && new Date(c.deadline).getTime() > T0, 'the recorded case must be on time');
  assert.ok(c.incidentId, 'linked to the shared outage (early warning story)');
  const coop = c.tasks.find((t) => t.orgId === 'rabet');
  assert.ok(coop && coop.kind === 'cooperation' && coop.status === 'in_progress');
  assert.ok(demo.events.some((e) => e.caseId === DEMO_CASE_ID && e.type === 'cooperation_requested'));
});
await test('S2', 'a reassignment request is pending WASL operations review while Sahab stays accountable', () => {
  const c = caseOf(demo, 'WSL-30302');
  assert.equal(c.responsibleOrgId, 'sahab');
  assert.ok((c.reviews ?? []).some((r) => r.status === 'pending'));
});
await test('S3', 'new case numbers never collide with the demo case', () => {
  assert.ok(demo.idSeq > 24817);
});
await test('S4', 'the government hospital scenario is unchanged (same cases, sites and contracts as the normal seed)', () => {
  const g = (s) => s.cases.filter((c) => c.gov).map((c) => [c.id, c.status, c.responsibleOrgId]).sort();
  assert.deepEqual(g(demo), g(normal));
  assert.deepEqual(demo.gov, normal.gov);
});
await test('S5', 'weather simulation is on (labelled) and one preventive request exists, acknowledged and under review', () => {
  assert.ok(demo.intelligence?.weatherSimulation);
  const r = demo.intelligence.coordination[0];
  assert.ok(r, 'no coordination request');
  assert.equal(r.providerId, 'prov-a');
  assert.equal(r.status, 'reviewing');
});
await test('S6', 'notifications and tasks exist for the demo accounts', () => {
  for (const who of ['u-noura', 'sahab', 'rabet']) assert.ok(demo.notifications.some((n) => n.recipient === who), who);
  assert.ok(demo.notifications.some((n) => n.recipient === 'sahab' && !n.read));
});
await test('S7', 'all forecast kinds are present at seed time (escalation, SLA, institutional, weather)', () => {
  const kinds = new Set(forecastsAt(demo, T0).map((f) => f.kind));
  for (const k of ['escalation', 'sla', 'institutional', 'weather']) assert.ok(kinds.has(k), `missing ${k}`);
});

console.log('Forecasts do not age out');
await test('R1', 'without rebasing, the scenario ages: 30 h later forecasts are gone or changed', () => {
  const later = forecastsAt(structuredClone(demo), T0 + 30 * HOUR).map((f) => f.kind).sort();
  assert.notDeepEqual(later, forecastsAt(demo, T0).map((f) => f.kind).sort());
});
await test('R2', 'rebasing moves every timestamp by the same amount and keeps the scenario identical', () => {
  const s = structuredClone(demo);
  const S0 = new Date(demo.seededAt).getTime();
  assert.equal(M.rebaseTimestamps(s, S0 + 30 * HOUR), true);
  assert.equal(new Date(s.seededAt).getTime() - new Date(demo.seededAt).getTime(), 30 * HOUR);
  const a = caseOf(demo, DEMO_CASE_ID), b = caseOf(s, DEMO_CASE_ID);
  assert.equal(new Date(b.createdAt) - new Date(a.createdAt), 30 * HOUR);
  assert.equal(new Date(b.deadline) - new Date(b.createdAt), new Date(a.deadline) - new Date(a.createdAt));
  const k = (fs) => fs.map((f) => `${f.kind}:${f.level}`).sort();
  assert.deepEqual(k(forecastsAt(s, S0 + 30 * HOUR)), k(forecastsAt(demo, S0)));
});
await test('R3', 'a page load within two minutes does not rebase', () => {
  const s = structuredClone(demo);
  assert.equal(M.rebaseTimestamps(s, new Date(s.seededAt).getTime() + 60_000), false);
});
await test('R4', 'non-date strings are never touched', () => {
  const s = structuredClone(demo);
  M.rebaseTimestamps(s, T0 + 5 * HOUR);
  assert.equal(caseOf(s, DEMO_CASE_ID).summary.startTime, caseOf(demo, DEMO_CASE_ID).summary.startTime);
  assert.equal(caseOf(s, DEMO_CASE_ID).id, DEMO_CASE_ID);
});

await test('V1', 'every scripted line has a pre-recorded ElevenLabs clip on disk', async () => {
  const { readFileSync, existsSync, statSync } = await import('node:fs');
  const lines = JSON.parse(readFileSync('scripts/demo-audio-lines.json', 'utf8'));
  const { clips } = JSON.parse(readFileSync('public/demo-audio/manifest.json', 'utf8'));
  for (const lang of ['ar', 'en']) {
    assert.ok(lines[lang].length >= 6);
    for (const text of lines[lang]) {
      const file = clips[`${lang}:${text.slice(0, 600).replace(/\s+/g, ' ').trim()}`];
      assert.match(file ?? '', /^[a-f0-9]{16}\.mp3$/, `no clip for ${lang}: ${text.slice(0, 40)}`);
      assert.ok(existsSync(`public/demo-audio/${file}`) && statSync(`public/demo-audio/${file}`).size > 10_000);
    }
  }
});

await vite.close();
const failed = results.filter((r) => !r[2]);
console.log(`\n${results.length - failed.length}/${results.length} passed (offline, deterministic)`);
process.exit(failed.length ? 1 : 0);
