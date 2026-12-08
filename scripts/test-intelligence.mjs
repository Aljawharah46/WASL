/**
 * WASL Intelligence tests — the explainable risk engine (Phase 1).
 * Pure and offline: runs on the demo seed with a FIXED "now" (state.seededAt), no network, no randomness.
 *
 *   npm.cmd run test:intelligence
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
const E = await load('/src/services/intelligence/engine.ts');
const SLA = await load('/src/services/intelligence/sla.ts');
const ESC = await load('/src/services/intelligence/escalation.ts');
const H = await load('/src/data/intelligence/history.ts');
const LINKS = await load('/src/data/intelligence/providerLinks.ts');

const HOUR = 3_600_000;
const seed = buildSeed();
const NOW = new Date(seed.seededAt).getTime();
const clone = () => structuredClone(seed);
const run = (s = seed, opts = {}) => E.assessRisk(s, { now: NOW, ...opts });
const base = run();
const byId = (r, id) => r.forecasts.find((f) => f.id === id);
const caseOf = (s, id) => s.cases.find((c) => c.id === id);

console.log('Determinism');
await test('D1', 'same state + same now → identical output', () => {
  assert.deepEqual(run(clone()), run(clone()));
  assert.equal(JSON.stringify(run()), JSON.stringify(base));
});
await test('D2', 'the engine never calls Math.random or reads the clock', () => {
  const rnd = Math.random, dn = Date.now;
  Math.random = () => { throw new Error('Math.random used'); };
  Date.now = () => { throw new Error('Date.now used'); };
  try { run(clone()); } finally { Math.random = rnd; Date.now = dn; }
});
await test('D3', 'assessRisk does not mutate the state', () => {
  const s = clone(); const before = JSON.stringify(s); run(s); assert.equal(JSON.stringify(s), before);
});

console.log('\nSynthetic hourly history');
await test('H1', 'history counts are deterministic, whole and non-negative', () => {
  const spec = H.SERIES[0]; const h = H.hourIndex(NOW);
  for (let i = 0; i < 200; i++) {
    const a = H.historyCount(spec, h - i, NOW), b = H.historyCount(spec, h - i, NOW);
    assert.equal(a, b); assert.ok(Number.isInteger(a) && a >= 0, String(a));
  }
});
await test('H2', 'history follows a time-of-day profile (not flat, not random noise)', () => {
  const spec = H.SERIES.find((x) => x.providerId === 'sahab' && x.region === 'riyadh');
  const h = H.hourIndex(NOW); let night = 0, evening = 0;
  for (let d = 1; d <= 28; d++) for (let k = 0; k < 24; k++) {
    const hour = h - d * 24 - k; const local = ((hour + 3) % 24 + 24) % 24; const n = H.historyCount(spec, hour, NOW);
    if (local >= 2 && local <= 5) night += n; if (local >= 19 && local <= 22) evening += n;
  }
  assert.ok(evening > night * 1.5, `evening ${evening} vs night ${night}`);
});
await test('H3', 'the baseline is the median of the same 6 h in 4 prior weeks', () => {
  const spec = H.SERIES.find((x) => x.providerId === 'sahab' && x.region === 'riyadh');
  const st = ESC.regionStat(seed, spec, NOW); const end = H.hourIndex(NOW);
  // window = the 6 whole hours ending with the current hour, shifted back w weeks
  const weeks = [1, 2, 3, 4].map((w) => H.historyWindow(spec, end + 1 - w * 168, 6, NOW)).sort((a, b) => a - b);
  assert.equal(st.baseline, Math.max((weeks[1] + weeks[2]) / 2, spec.minBaseline6h));
});

console.log('\nIncident escalation forecasts');
const sahab = byId(base, 'esc:sahab:home_internet');
const provA = byId(base, 'esc:prov-a:enterprise');
await test('E1', 'sahab home internet: multi-region surge is forecast to escalate', () => {
  assert.ok(sahab, 'no sahab forecast'); assert.ok(['elevated', 'high'].includes(sahab.level), sahab.level);
  assert.ok(sahab.metrics.elevatedRegions >= 3); assert.ok(sahab.metrics.ratio >= 1.8);
  assert.ok(sahab.factors.some((f) => f.id === 'spread'));
  assert.ok(sahab.affected.regions.length >= 3);
});
await test('E2', 'hospital cluster (prov-a enterprise) is forecast, with the hospital in scope', () => {
  assert.ok(provA, 'no prov-a forecast');
  assert.ok(provA.factors.some((f) => f.id === 'critical'));
  assert.ok(provA.affected.entityIds.includes('gov-hospital'));
  assert.ok(provA.affected.caseIds.length >= 3);
});
await test('E3', 'quiet series stay silent (no ofoq / madar escalation without a surge)', () => {
  assert.ok(!base.forecasts.some((f) => f.kind === 'escalation' && ['ofoq', 'madar', 'prov-b', 'prov-c'].includes(f.affected.providerIds[0])));
});
await test('E4', 'a small absolute count is not "elevated" even with a high ratio (volume guard)', () => {
  const s = clone(); s.signals = []; s.cases = s.cases.filter((c) => !c.gov); s.incidents = [];
  s.signals.push({ id: 'x', providerId: 'madar', service: 'home_internet', region: 'dammam', symptom: 'full_outage', reports: 3, at: new Date(NOW - HOUR).toISOString() });
  const spec = H.SERIES.find((x) => x.providerId === 'madar' && x.region === 'dammam');
  assert.equal(ESC.regionStat(s, spec, NOW).elevated, false);
});
await test('E5', 'escalation forecasts reference the detected incident, never replace it', () => {
  assert.equal(sahab.relatedIncidentId, 'INC-1093');
  assert.ok(base.detected.incidents.some((i) => i.id === 'INC-1093'));
  assert.ok(!base.forecasts.some((f) => f.id === 'INC-1093'));
});

console.log('\nProvider links (institutional ↔ customer-side)');
await test('P1', 'no link is confirmed in the demo data, so sahab gets no institutional factor', () => {
  assert.equal(LINKS.confirmedLinks().size, 0);
  assert.ok(!sahab.factors.some((f) => ['critical', 'linked'].includes(f.id)));
  assert.ok(!sahab.sources.includes('provider_mapping'));
  assert.deepEqual(sahab.affected.entityIds, []);
});
await test('P2', 'an UNCONFIRMED link changes nothing', () => {
  const r = run(seed, { links: [{ institutionalId: 'prov-a', customerSideId: 'sahab', confirmed: false, note: 'test' }] });
  assert.deepEqual(byId(r, 'esc:sahab:home_internet'), sahab);
});
await test('P3', 'a CONFIRMED link connects them and is labelled as provider_mapping', () => {
  const r = run(seed, { links: [{ institutionalId: 'prov-a', customerSideId: 'sahab', confirmed: true, note: 'test' }] });
  const f = byId(r, 'esc:sahab:home_internet');
  assert.ok(f.factors.some((x) => x.id === 'critical' && x.source === 'provider_mapping'));
  assert.ok(f.sources.includes('provider_mapping'));
  assert.ok(f.affected.entityIds.includes('gov-hospital'));
});

console.log('\nSLA breach risk (stage-aware)');
await test('S1', 'in-progress case: only the REST of processing is counted', () => {
  const c = caseOf(seed, 'WSL-G-3044');
  const est = SLA.remainingEstimate(seed, c, NOW);
  assert.equal(est.stage, 'processing'); assert.ok(est.elapsed > 0);
  const med = est.baseline.process.median;
  assert.ok(Math.abs(est.typical - Math.max(med - est.elapsed, med * 0.25)) < 1e-9);
  assert.ok(est.typical < med, `${est.typical} should be < full processing ${med}`);
});
await test('S2', 'remaining time shrinks as the case progresses within a stage', () => {
  const c = caseOf(seed, 'WSL-G-3044');
  const a = SLA.remainingEstimate(seed, c, NOW - HOUR).typical, b = SLA.remainingEstimate(seed, c, NOW).typical;
  assert.ok(b <= a, `${b} > ${a}`);
});
await test('S3', 'awaiting acceptance = rest of acceptance + full processing; accepted = full processing', () => {
  const s = clone();
  const sub = caseOf(s, 'WSL-G-3047'); const e1 = SLA.remainingEstimate(s, sub, NOW);
  assert.equal(e1.stage, 'acceptance');
  assert.ok(Math.abs(e1.typical - (Math.max(e1.baseline.accept.median - e1.elapsed, e1.baseline.accept.median * 0.25) + e1.baseline.process.median)) < 1e-9);
  sub.status = 'accepted'; sub.acceptedAt = new Date(NOW).toISOString();
  const e2 = SLA.remainingEstimate(s, sub, NOW);
  assert.equal(e2.stage, 'accepted'); assert.equal(e2.typical, e2.baseline.process.median);
});
await test('S4', 'reassignment uses the RECEIVING organization’s acceptance + processing', () => {
  // the seed's pending routing review (WSL-29944) is a reassignment stage too
  assert.equal(SLA.caseStage(seed, caseOf(seed, 'WSL-29944')).stage, 'reassignment');
  const s = clone(); const c = caseOf(s, 'WSL-30302');
  c.pendingTransfer = { toOrgId: 'nitaq', at: new Date(NOW - HOUR).toISOString(), by: 'test', reason: 'test' };
  const est = SLA.remainingEstimate(s, c, NOW);
  assert.equal(est.stage, 'reassignment'); assert.equal(est.target, 'nitaq');
  const k = { institutional: false, priority: c.priority.level };
  const nb = SLA.stageBaseline(s, 'nitaq', k);
  assert.ok(Math.abs(est.typical - (Math.max(nb.transfer.median - 1, nb.transfer.median * 0.25) + nb.accept.median + nb.process.median)) < 1e-9);
});
await test('S5', 'a faster provider gets a shorter estimate and lower risk for the same case', () => {
  const mk = (org) => { const s = clone(); caseOf(s, 'WSL-G-3047').responsibleOrgId = org; return s; };
  const fast = mk('prov-c'), slow = mk('prov-b');
  const ef = SLA.remainingEstimate(fast, caseOf(fast, 'WSL-G-3047'), NOW), es = SLA.remainingEstimate(slow, caseOf(slow, 'WSL-G-3047'), NOW);
  assert.ok(ef.typical < es.typical, `${ef.typical} vs ${es.typical}`);
  const pf = byId(run(fast), 'sla:WSL-G-3047')?.points ?? 0, ps = byId(run(slow), 'sla:WSL-G-3047')?.points ?? 0;
  assert.ok(pf < ps, `fast ${pf} vs slow ${ps}`);
});
await test('S6', 'resolved demo cases feed the stage baselines', () => {
  const s = clone(); const before = SLA.stageBaseline(s, 'prov-c', { institutional: true, priority: 'critical' }).observed;
  const c = structuredClone(caseOf(s, 'WSL-G-3047'));
  Object.assign(c, { id: 'T-1', responsibleOrgId: 'prov-c', status: 'resolved', acceptedAt: c.createdAt, resolution: { at: new Date(new Date(c.createdAt).getTime() + 2 * HOUR).toISOString(), by: 't', orgId: 'prov-c', text: 't' } });
  s.cases.push(c);
  assert.ok(SLA.stageBaseline(s, 'prov-c', { institutional: true, priority: 'critical' }).observed > before);
});
await test('S7', 'missed deadlines are DETECTED breaches, not forecasts', () => {
  assert.ok(base.detected.breachedCaseIds.includes('WSL-29655'));
  assert.ok(!byId(base, 'sla:WSL-29655'));
  const c = caseOf(seed, 'WSL-G-3044'); const later = new Date(c.deadline).getTime() + 60_000;
  const r = E.assessRisk(seed, { now: later });
  assert.ok(!byId(r, 'sla:WSL-G-3044')); assert.ok(r.detected.breachedCaseIds.includes('WSL-G-3044'));
});
await test('S8', 'impact alone (critical, no time pressure) is not an SLA risk', () => {
  const s = clone(); const c = caseOf(s, 'WSL-G-3044');
  c.deadline = new Date(NOW + 48 * HOUR).toISOString();
  assert.ok(!byId(run(s), 'sla:WSL-G-3044'));
});
await test('S9', 'resolved cases are never forecast', () => {
  for (const c of seed.cases.filter((x) => x.status === 'resolved')) assert.ok(!byId(base, `sla:${c.id}`), c.id);
});

const INST = await load('/src/services/intelligence/institutional.ts');
const WX = await load('/src/services/intelligence/weather.ts');
const WD = await load('/src/services/intelligence/weatherData.ts');
const SIM = WD.simulatedSevereWeather(WD.sitePoints(seed.gov[0].sites), NOW);
const full = run(seed, { weather: SIM });
const ALL = [...base.forecasts, ...full.forecasts];

console.log('\nForecast contract (every forecast is explainable — all four kinds)');
await test('F1', 'each forecast has level, factors, window, scope, actions, sources, limitations', () => {
  assert.ok(base.forecasts.length > 0);
  assert.deepEqual([...new Set(full.forecasts.map((f) => f.kind))].sort(), ['escalation', 'institutional', 'sla', 'weather']);
  for (const f of ALL) {
    assert.equal(f.status, 'forecast');
    assert.ok(['watch', 'elevated', 'high'].includes(f.level), f.id);
    assert.ok(f.factors.length > 0 && f.actions.length > 0 && f.sources.length > 0 && f.limitations.length > 0, f.id);
    assert.equal(f.points, f.factors.reduce((a, x) => a + x.points, 0), f.id);
    assert.ok(f.points <= f.maxPoints, f.id);
    assert.ok(new Date(f.window.from).getTime() < new Date(f.window.to).getTime(), f.id);
    assert.ok(f.affected.caseIds.length + f.affected.regions.length > 0, f.id);
    for (const l of [f.title, ...f.factors.map((x) => x.label), ...f.actions, ...f.limitations]) assert.ok(l.ar && l.en, f.id);
  }
});
await test('F2', 'levels follow the published point thresholds', () => {
  const t = { escalation: ESC.ESCALATION_THRESHOLDS, sla: SLA.SLA_THRESHOLDS, weather: WX.WEATHER_THRESHOLDS, institutional: INST.INSTITUTIONAL_THRESHOLDS };
  for (const f of ALL) {
    if (f.kind === 'weather' && f.metrics.weatherOnly === 'yes') { assert.equal(f.level, 'watch', f.id); continue; }
    const th = t[f.kind]; const exp = f.points >= th.high ? 'high' : f.points >= th.elevated ? 'elevated' : 'watch';
    assert.equal(f.level, exp, f.id);
  }
});
await test('F3', 'no probability wording: limitations state points are not probabilities', () => {
  for (const f of ALL) {
    assert.ok(f.limitations.some((l) => /not a calibrated probability|not calibrated/i.test(l.en)), f.id);
    assert.ok(!JSON.stringify(f).match(/probability of (an )?(outage|breach) is|\d+% (chance|probability)/i), f.id);
  }
  assert.ok(base.notes.some((n) => /not a trained or validated machine-learning model/.test(n.en)));
});
await test('F4', 'forecasts are sorted by risk (level, then points)', () => {
  const rank = { watch: 1, elevated: 2, high: 3 };
  for (const r of [base, full]) for (let i = 1; i < r.forecasts.length; i++) {
    const a = r.forecasts[i - 1], b = r.forecasts[i];
    assert.ok(rank[a.level] > rank[b.level] || (rank[a.level] === rank[b.level] && a.points >= b.points), `${a.id} before ${b.id}`);
  }
});

console.log('\nWho sees what');
await test('V1', 'customers see no internal forecasts', () => {
  const r = E.forViewer(base, { role: 'customer', orgId: undefined }, seed);
  assert.equal(r.forecasts.length, 0); assert.equal(r.detected.incidents.length, 0);
});
await test('V2', 'a provider sees only forecasts involving its organization', () => {
  const r = E.forViewer(base, { role: 'provider', orgId: 'prov-a' }, seed);
  assert.ok(r.forecasts.length > 0);
  for (const f of r.forecasts) assert.ok(f.affected.orgIds.includes('prov-a') || f.affected.providerIds.includes('prov-a'), f.id);
  assert.ok(!r.forecasts.some((f) => f.id === 'esc:sahab:home_internet'));
});
await test('V3', 'the hospital sees only forecasts touching its entity', () => {
  const r = E.forViewer(base, { role: 'government', orgId: 'gov-hospital' }, seed);
  assert.ok(r.forecasts.some((f) => f.id === 'esc:prov-a:enterprise'));
  for (const f of r.forecasts) assert.ok(f.affected.entityIds.includes('gov-hospital'), f.id);
  assert.ok(!r.forecasts.some((f) => f.affected.providerIds.includes('sahab')));
});
await test('V4', 'WASL operations and the regulator see everything', () => {
  for (const role of ['operations', 'regulator']) assert.equal(E.forViewer(base, { role, orgId: 'x' }, seed).forecasts.length, base.forecasts.length);
});

/* ====================================================== PHASE 2 */
const ENT = await load('/src/services/intelligence/entitlements.ts');
const ECO = await load('/src/services/intelligence/economics.ts');
const COST = await load('/src/data/intelligence/costAssumptions.ts');
const PROF = await load('/src/data/intelligence/siteProfiles.ts');
const SW = await load('/shared/weather.ts');
const inst = (r, site) => byId(r, `inst:${site}`);

console.log('\nEntitlements (Freemium: Core free, Intelligence premium)');
await test('N1', 'a Core organization keeps detected incidents but gets no forecasts or impact', () => {
  const r = E.visibleTo(full, { role: 'provider', orgId: 'sahab' }, seed);
  assert.equal(r.forecasts.length, 0); assert.equal(r.impact, undefined);
  assert.ok(r.detected.incidents.some((i) => i.id === 'INC-1093'), 'Core must keep detected incidents');
  assert.deepEqual([...r.locked].sort(), [...ENT.INTELLIGENCE_FEATURES].sort());
});
await test('N2', 'an Intelligence organization (demo hospital) sees forecasts and its impact', () => {
  const r = E.visibleTo(full, { role: 'government', orgId: 'gov-hospital' }, seed);
  assert.ok(r.forecasts.length > 0 && r.impact); assert.deepEqual(r.locked, []);
});
await test('N3', 'Core features are always on, whatever the plan', () => {
  for (const f of ENT.CORE_FEATURES) assert.equal(ENT.hasFeature({ role: 'customer', orgId: 'nobody' }, f, NOW, []), true, f);
});
await test('N4', 'an expired term falls back to Core; platform roles are not plan-gated', () => {
  const table = [{ orgId: 'gov-hospital', plan: 'intelligence', until: new Date(NOW - 1000).toISOString() }];
  assert.equal(ENT.planOf('gov-hospital', NOW, table), 'core');
  assert.equal(E.visibleTo(full, { role: 'government', orgId: 'gov-hospital' }, seed, table).forecasts.length, 0);
  assert.equal(E.visibleTo(full, { role: 'operations', orgId: 'wasl-ops' }, seed, []).forecasts.length, full.forecasts.length);
});

console.log('\nInstitutional operational risk');
await test('I1', 'every hospital site is assessed; the data centre (redundant) scores lowest', () => {
  const ids = ['site-main', 'site-er', 'site-clinics', 'site-dc'];
  for (const id of ids) assert.ok(inst(base, id), id);
  const dc = inst(base, 'site-dc').points;
  for (const id of ids.slice(0, 3)) assert.ok(inst(base, id).points > dc, id);
});
await test('I2', 'backup readiness reflects contracts, profile and the seeded "backup not working" report', () => {
  const f = (site) => inst(base, site).factors.map((x) => x.id);
  assert.ok(f('site-main').includes('backup_down'), 'WSL-G-3044 reports the backup is not working');
  assert.ok(f('site-clinics').includes('no_backup'));
  assert.ok(!f('site-dc').some((x) => x.startsWith('backup') || x === 'no_backup' || x === 'manual_failover'));
  assert.equal(inst(base, 'site-dc').metrics.backupReadiness, 'ready');
});
await test('I3', 'provider history vs contract: prov-a closed 3 of 4 within its 4 h SLA', () => {
  const e = seed.gov[0]; const h = INST.providerHistory(seed, e, 'prov-a', NOW);
  assert.equal(h.resolved, 4); assert.equal(h.onTimeRate, 0.75);
  assert.ok(inst(base, 'site-main').factors.some((x) => x.id === 'provider_history'));
  const c = INST.providerHistory(seed, e, 'prov-c', NOW); assert.equal(c.onTimeRate, 1);
});
await test('I4', 'existing risks are folded in once per kind, and weather raises the assessment', () => {
  for (const r of [base, full]) for (const f of r.forecasts.filter((x) => x.kind === 'institutional')) {
    const ids = f.factors.map((x) => x.id); assert.equal(ids.length, new Set(ids).size, f.id);
  }
  assert.ok(inst(full, 'site-main').points > inst(base, 'site-main').points);
  assert.ok(inst(full, 'site-main').factors.some((x) => x.id === 'existing_weather'));
});
await test('I5', 'better resilience in the profile lowers the score', () => {
  const profiles = structuredClone(PROF.SITE_PROFILES);
  Object.assign(profiles['site-main'], { fiberEntries: 2, fiberRoute: 'underground', autoFailover: true, backupTestedDaysAgo: 10 });
  assert.ok(inst(run(seed, { profiles }), 'site-main').points < inst(base, 'site-main').points);
});
await test('I6', 'the hospital scenario is unchanged (same open cases, statuses and incident)', () => {
  const s = clone(); run(s, { weather: SIM });
  const open = s.cases.filter((c) => c.gov && c.status !== 'resolved').map((c) => `${c.id}:${c.status}`).sort();
  assert.deepEqual(open, ['WSL-G-3044:in_progress', 'WSL-G-3047:submitted', 'WSL-G-3049:submitted']);
  assert.deepEqual(s.gov, seed.gov);
});

console.log('\nEconomic impact (scenarios, no double counting)');
const A = COST.DEFAULT_COST_ASSUMPTIONS;
await test('C1', 'scenario formula: recovery + switch-over at full loss + the rest mitigated', () => {
  const er = full.impact.sites.find((x) => x.siteId === 'site-er');
  assert.equal(er.backup, 'ready'); assert.equal(er.hourlyLoss, 350 * A.costPerUserHour + A.fixedPerHour.emergency);
  const sw = A.switchoverMinutes.automatic / 60;
  const exp = Math.round(A.recoveryPerIncident + er.hourlyLoss * sw + er.hourlyLoss * (1 - A.backupMitigation) * (4 - sw));
  assert.equal(er.scenarios.find((x) => x.hours === 4).expected, exp);
  const cl = full.impact.sites.find((x) => x.siteId === 'site-clinics');
  assert.equal(cl.backup, 'none'); assert.equal(cl.scenarios[1].expected, cl.scenarios[1].withoutBackup);
});
await test('C2', 'several overlapping risks on one site = ONE episode, counted once', () => {
  const eps = full.impact.potential.episodes.filter((e) => e.siteId === 'site-main');
  assert.equal(eps.length, 1); assert.ok(eps[0].riskIds.length >= 3, eps[0].riskIds.join(','));
  // duplicating every forecast (same windows, different ids) must not change the totals
  const dup = [...full.forecasts, ...full.forecasts.map((f) => ({ ...f, id: f.id + ':dup' }))];
  assert.deepEqual(ECO.economicImpact(seed, NOW, dup).potential.totals, full.impact.potential.totals);
  for (const [i, t] of full.impact.potential.totals.entries()) assert.equal(t.expected, full.impact.potential.episodes.reduce((a, e) => a + e.scenarios[i].expected, 0));
});
await test('C3', 'separate (non-overlapping) periods at one site are separate episodes', () => {
  const mk = (id, h0, h1) => ({ id, kind: 'weather', affected: { siteIds: ['site-dc'] }, window: { from: new Date(NOW + h0 * HOUR).toISOString(), to: new Date(NOW + h1 * HOUR).toISOString() } });
  const r = ECO.economicImpact(seed, NOW, [mk('a', 2, 5), mk('b', 4, 8), mk('c', 20, 24)]);
  const eps = r.potential.episodes.filter((e) => e.siteId === 'site-dc');
  assert.equal(eps.length, 2); assert.deepEqual(eps[0].riskIds, ['a', 'b']);
});
await test('C4', 'detected disruptions are costed separately and are not repeated in potential exposure', () => {
  const d = full.impact.detected;
  assert.deepEqual(d.disruptions.map((x) => x.siteId).sort(), ['site-clinics', 'site-er', 'site-main']);
  assert.deepEqual(base.impact.detected, d, 'weather must not change detected costs');
  const main = full.impact.potential.episodes.find((e) => e.siteId === 'site-main');
  assert.equal(main.continuesDetected, true);
  const hourly = full.impact.sites.find((x) => x.siteId === 'site-main').hourlyLoss;
  assert.equal(main.scenarios[1].expected, hourly * 4, 'continuation: no second recovery cost');
  for (const e of full.impact.potential.episodes) assert.ok(new Date(e.from).getTime() >= NOW, 'potential starts at now');
});
await test('C5', 'assumptions are editable and validated (bad values keep defaults and are reported)', () => {
  const r = COST.normalizeAssumptions({ costPerUserHour: 80, backupMitigation: 1.5, recoveryPerIncident: -1, fixedPerHour: { emergency: 'x' }, scenarioHours: [8, 2, 2] });
  assert.equal(r.assumptions.costPerUserHour, 80);
  assert.equal(r.assumptions.backupMitigation, A.backupMitigation); assert.equal(r.assumptions.recoveryPerIncident, A.recoveryPerIncident);
  assert.deepEqual(r.assumptions.scenarioHours, [2, 8]);
  assert.deepEqual(r.errors.sort(), ['backupMitigation', 'fixedPerHour.emergency', 'recoveryPerIncident']);
  const higher = run(seed, { weather: SIM, assumptions: r.assumptions });
  assert.ok(higher.impact.sites[0].hourlyLoss > full.impact.sites[0].hourlyLoss);
});
await test('C6', 'assumptions persist in their own storage key; corrupt data falls back to defaults', () => {
  const mem = new Map(); const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  COST.saveAssumptions({ costPerUserHour: 55 }, st);
  assert.equal(COST.loadAssumptions(st).costPerUserHour, 55);
  assert.ok(![...mem.keys()].includes('wasl.prototype.state.v1'));
  mem.set(COST.COST_ASSUMPTIONS_STORAGE_KEY, '{not json'); assert.deepEqual(COST.loadAssumptions(st), A);
});
await test('C7', 'economic outputs are scenarios, never guaranteed savings', () => {
  const lim = full.impact.limitations.map((l) => l.en).join(' ');
  assert.match(lim, /not guaranteed losses or savings/); assert.match(lim, /upper bound/);
  assert.ok(!JSON.stringify(full.impact).match(/guaranteed saving(?!s\.)|will save/i));
});

/* ====================================================== PHASE 3 */
console.log('\nWeather-driven risk');
await test('W1', 'the severe-weather simulation is deterministic and labelled as simulated', () => {
  assert.deepEqual(WD.simulatedSevereWeather(WD.sitePoints(seed.gov[0].sites), NOW), SIM);
  const rnd = Math.random, dn = Date.now;
  Math.random = () => { throw new Error('Math.random used'); }; Date.now = () => { throw new Error('Date.now used'); };
  try { assert.deepEqual(run(clone(), { weather: SIM }), full); } finally { Math.random = rnd; Date.now = dn; }
  assert.equal(SIM.source, 'simulated'); assert.match(SIM.attribution, /not a real forecast/);
  assert.equal(full.weatherMode, 'simulated');
  for (const f of full.forecasts.filter((x) => x.kind === 'weather')) {
    assert.ok(f.sources.includes('simulated_weather') && !f.sources.includes('live_weather'), f.id);
    assert.ok(f.limitations.some((l) => /Simulated weather scenario/.test(l.en)), f.id);
  }
});
await test('W2', 'hazard thresholds and windows (rain, storm, gusts, heat, cold, dust)', () => {
  const t0 = Math.floor(NOW / HOUR) * HOUR;
  const h = (i, o) => ({ t: new Date(t0 + i * HOUR).toISOString(), tempC: 30, precipMm: 0, code: 1, gustKmh: 20, dustUgm3: 50, ...o });
  const hours = [h(0), h(1, { precipMm: 5 }), h(2, { precipMm: 12, code: 95 }), h(3), h(4, { gustKmh: 85 }), h(5, { tempC: 47 }), h(6, { tempC: 0 }), h(7, { dustUgm3: 1600 })];
  const w = Object.fromEntries(WX.hazardWindows(hours, NOW).map((x) => [x.hazard, x]));
  assert.equal(w.heavy_rain.severity, 'severe'); assert.equal(w.heavy_rain.hours, 2); assert.equal(w.heavy_rain.peak, 12);
  assert.equal(w.thunderstorm.severity, 'moderate'); assert.equal(w.wind.severity, 'severe');
  assert.equal(w.heat.severity, 'moderate'); assert.equal(w.cold.severity, 'moderate'); assert.equal(w.dust.severity, 'severe');
  assert.equal(WX.hazardWindows([h(0), h(1)], NOW).length, 0);
});
await test('W3', 'weather alone is never proof: with no matching vulnerability the level stays at "watch"', () => {
  const dc = full.forecasts.find((f) => f.kind === 'weather' && f.affected.siteIds[0] === 'site-dc');
  assert.ok(dc); assert.equal(dc.level, 'watch'); assert.equal(dc.metrics.weatherOnly, 'yes'); assert.deepEqual(dc.affected.serviceIds, []);
  const calm = structuredClone(PROF.SITE_PROFILES);
  for (const p of Object.values(calm)) Object.assign(p, { floodProne: 'low', outdoorCabinets: 0, fiberRoute: 'underground', rooftopEquipment: false, powerBackupHours: 48, coolingMargin: 'good' });
  const r = run(seed, { weather: SIM, profiles: calm });
  const wx = r.forecasts.filter((f) => f.kind === 'weather');
  assert.ok(wx.length > 0); for (const f of wx) assert.equal(f.level, 'watch', f.id);
  for (const f of wx) assert.ok(f.limitations.some((l) => /not evidence of an upcoming outage/.test(l.en)));
});
await test('W4', 'exposure is matched to the hazard: aerial fiber + gusts → fiber at risk; calm weather → nothing', () => {
  const cl = full.forecasts.find((f) => f.kind === 'weather' && f.affected.siteIds[0] === 'site-clinics');
  assert.ok(cl.factors.some((x) => x.id === 'exposure_aerial_route' && x.source === 'synthetic_exposure'));
  assert.ok(cl.affected.serviceIds.includes('svc-cl-fiber'));
  const site = seed.gov[0].sites.find((x) => x.id === 'site-clinics');
  for (const id of cl.affected.serviceIds) assert.ok(site.services.some((v) => v.id === id));
  const calmWx = { ...SIM, source: 'live', locations: SIM.locations.map((l) => ({ ...l, hours: l.hours.map((h) => ({ ...h, precipMm: 0, code: 1, gustKmh: 20, dustUgm3: 40, tempC: 25 })) })) };
  assert.equal(run(seed, { weather: calmWx }).forecasts.filter((f) => f.kind === 'weather').length, 0);
});
await test('W5', 'live vs simulated vs synthetic are labelled distinctly', () => {
  const live = { ...SIM, source: 'live', attribution: SW.OPEN_METEO_ATTRIBUTION };
  const r = run(seed, { weather: live });
  assert.equal(r.weatherMode, 'live');
  for (const f of r.forecasts.filter((x) => x.kind === 'weather')) {
    assert.ok(f.sources.includes('live_weather') && !f.sources.includes('simulated_weather'));
    assert.ok(f.sources.includes('synthetic_exposure') || f.metrics.weatherOnly === 'yes');
    assert.match(String(f.metrics.attribution), /Open-Meteo/);
  }
});
await test('W6', 'no weather / unavailable weather → no weather forecasts, everything else still works', () => {
  const r = run(seed, { weather: WD.unavailableWeather('network') });
  assert.equal(r.weatherMode, 'unavailable'); assert.equal(r.forecasts.filter((f) => f.kind === 'weather').length, 0);
  assert.equal(r.forecasts.length, base.forecasts.length); assert.equal(base.weatherMode, 'none');
});
await test('W7', 'risk windows are in the future, inside the 72 h horizon', () => {
  for (const f of full.forecasts.filter((x) => x.kind === 'weather')) {
    const a = new Date(f.window.from).getTime(), b = new Date(f.window.to).getTime();
    assert.ok(a >= NOW && b > a && b <= NOW + 73 * HOUR, f.id);
  }
});
await test('W8', 'Open-Meteo responses are normalized (single, multi-location, missing dust, malformed)', () => {
  const pts = [{ lat: 24.661, lng: 46.731 }, { lat: 24.695, lng: 46.685 }];
  const t = Math.floor(NOW / 1000 / 3600) * 3600;
  const fc = (k) => ({ hourly: { time: [t, t + 3600], temperature_2m: [30 + k, 31], precipitation: [0, 4.2], weather_code: [1, 95], wind_gusts_10m: [20, 70] } });
  const aq = { hourly: { time: [t, t + 3600], dust: [40, 900] } };
  const m = SW.normalizeOpenMeteo(pts, [fc(0), fc(1)], [aq, aq]);
  assert.equal(m.dustSupported, true); assert.equal(m.locations[1].hours[1].dustUgm3, 900); assert.equal(m.locations[1].hours[0].tempC, 31);
  const one = SW.normalizeOpenMeteo(pts.slice(0, 1), fc(0), null);
  assert.equal(one.dustSupported, false); assert.equal(one.locations[0].hours[1].dustUgm3, null); assert.equal(one.locations[0].hours[1].code, 95);
  assert.throws(() => SW.normalizeOpenMeteo(pts, [fc(0)], null)); assert.throws(() => SW.normalizeOpenMeteo(pts.slice(0, 1), { nope: 1 }, null));
});
await test('W10', 'the 72 h window starts at the current hour, not at 00:00 GMT of the day (Open-Meteo day boundary)', () => {
  const pts = [{ lat: 24.661, lng: 46.731 }];
  const midnight = Math.floor(NOW / 86_400_000) * 86_400;
  const time = Array.from({ length: 96 }, (_, i) => midnight + i * 3600);
  const fc = { hourly: { time, temperature_2m: time.map(() => 20), precipitation: time.map(() => 0), weather_code: time.map(() => 1), wind_gusts_10m: time.map(() => 10) } };
  const m = SW.normalizeOpenMeteo(pts, fc, null, NOW);
  const hrs = m.locations[0].hours;
  assert.equal(hrs.length, 72);
  assert.equal(new Date(hrs[0].t).getTime(), Math.floor(NOW / HOUR) * HOUR);
  assert.equal(new Date(hrs[71].t).getTime(), Math.floor(NOW / HOUR) * HOUR + 71 * HOUR);
  // without a start time the old behaviour (first 72 entries) is kept for fixtures
  assert.equal(new Date(SW.normalizeOpenMeteo(pts, fc, null).locations[0].hours[0].t).getTime(), midnight * 1000);
});
await test('W9', 'the weather route only accepts up to 8 points inside the Saudi service area', () => {
  assert.deepEqual(SW.parsePoints('24.66123,46.73129'), [{ lat: 24.661, lng: 46.731 }]);
  for (const bad of [null, '', '51.5,-0.12', '24.6', 'a,b', Array(9).fill('24.6,46.7').join(';'), '24.6,46.7;;']) assert.equal(SW.parsePoints(bad), null, String(bad));
});

console.log('\nWeather server route (mocked network)');
const realFetch = globalThis.fetch;
const SRV = await load('/server/weather.ts');
const API = await load('/api/weather.ts');
const PTS = WD.sitePoints(seed.gov[0].sites);
const okForecast = () => PTS.map(() => ({ hourly: { time: [Math.floor(NOW / 1000)], temperature_2m: [30], precipitation: [0], weather_code: [1], wind_gusts_10m: [20] } }));
let upstream = 0, mode = 'ok';
globalThis.fetch = async (url) => {
  upstream++;
  if (mode === 'abort') throw new DOMException('aborted', 'AbortError');
  if (mode === 'down') return new Response('{}', { status: 503 });
  return new Response(JSON.stringify(String(url).includes('air-quality') ? PTS.map(() => ({ hourly: { time: [Math.floor(NOW / 1000)], dust: [42] } })) : okForecast()), { headers: { 'content-type': 'application/json' } });
};
try {
  await test('R1', 'live fetch, then served from cache (no second upstream call)', async () => {
    SRV._resetWeatherCache(); upstream = 0; mode = 'ok';
    const a = await SRV.weatherFor(PTS, NOW);
    assert.equal(a.source, 'live'); assert.equal(a.dustSupported, true); assert.match(a.attribution, /Open-Meteo/);
    const n = upstream; const b = await SRV.weatherFor(PTS, NOW + 60_000);
    assert.equal(b.source, 'cached'); assert.equal(upstream, n);
  });
  await test('R2', 'upstream timeout/outage → last good copy labelled "cached" (within 6 h)', async () => {
    mode = 'abort';
    const c = await SRV.weatherFor(PTS, NOW + SRV.FRESH_MS + 5_000);
    assert.equal(c.source, 'cached'); assert.equal(c.reason, 'timeout');
  });
  await test('R3', 'no cache and upstream down → clean error; dust failure alone is tolerated', async () => {
    SRV._resetWeatherCache(); mode = 'down';
    await assert.rejects(SRV.weatherFor(PTS, NOW), (e) => e.code === 'provider');
    SRV._resetWeatherCache(); mode = 'ok';
    const orig = globalThis.fetch;
    globalThis.fetch = async (url, init) => (String(url).includes('air-quality') ? new Response('{}', { status: 500 }) : orig(url, init));
    const r = await SRV.weatherFor(PTS, NOW); globalThis.fetch = orig;
    assert.equal(r.source, 'live'); assert.equal(r.dustSupported, false);
  });
  await test('R4', 'GET /api/weather validates input and never proxies arbitrary places', async () => {
    SRV._resetWeatherCache(); mode = 'ok';
    const get = (q) => API.GET(new Request(`http://localhost:5173/api/weather?${q}`, { headers: { host: 'localhost:5173' } }));
    assert.equal((await get('points=51.5,-0.12')).status, 400);
    const ok = await get(`points=${encodeURIComponent(PTS.map((p) => `${p.lat},${p.lng}`).join(';'))}`);
    assert.equal(ok.status, 200); const body = await ok.json(); assert.equal(body.locations.length, 4);
    assert.equal((await API.GET(new Request('http://localhost:5173/api/weather?points=24.6,46.7', { headers: { host: 'localhost:5173', origin: 'https://evil.example' } }))).status, 403);
  });
  await test('R5', 'browser loader: live → stored; offline → stored copy as "cached"; nothing → "unavailable"', async () => {
    const mem = new Map(); const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
    const live = { ...SIM, source: 'live', attribution: SW.OPEN_METEO_ATTRIBUTION };
    const a = await WD.loadWeather(PTS, { storage, now: NOW, fetchImpl: async () => new Response(JSON.stringify(live)) });
    assert.equal(a.source, 'live');
    const b = await WD.loadWeather(PTS, { storage, now: NOW + HOUR, fetchImpl: async () => { throw new TypeError('offline'); } });
    assert.equal(b.source, 'cached'); assert.equal(b.reason, 'network'); assert.equal(b.locations.length, 4);
    const c = await WD.loadWeather(PTS, { storage, now: NOW + 13 * HOUR, fetchImpl: async () => new Response('{}', { status: 502 }) });
    assert.equal(c.source, 'unavailable'); assert.equal(c.reason, 'http_502');
    const d = await WD.loadWeather(PTS, { storage: { getItem: () => null, setItem() {} }, now: NOW, timeoutMs: 20,
      fetchImpl: (_u, init) => new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(new DOMException('a', 'AbortError')))) });
    assert.equal(d.source, 'unavailable'); assert.equal(d.reason, 'timeout');
  });
} finally { globalThis.fetch = realFetch; }

/* ====================================================== PHASE 4 */
const OPS = await load('/src/services/mock/intelligenceOps.ts');
const userOf = (s, id) => { const u = s.users.find((x) => x.id === id); return { id: u.id, name: u.name, role: u.role, orgId: u.orgId }; };
const GOV = (s) => userOf(s, 'u-gov-it'), PA = (s) => userOf(s, 'u-prov-a'), PB = (s) => userOf(s, 'u-prov-b'), SAHAB = (s) => userOf(s, 'u-khalid');
const AT = new Date(NOW).toISOString();
const viewerOf = (u) => ({ role: u.role, orgId: u.orgId });

console.log('\nSubscription experience (simulated activation)');
await test('U1', 'a Core provider activates the demo plan for its OWN organization, and can cancel it', () => {
  const s = clone(); const k = SAHAB(s);
  assert.equal(E.visibleTo(run(s), viewerOf(k), s, ENT.planTable(s)).forecasts.length, 0);
  OPS.setDemoPlan(s, k, 'intelligence', AT);
  const rec = s.intelligence.plans.find((p) => p.orgId === 'sahab');
  assert.equal(rec.plan, 'intelligence'); assert.equal(rec.simulated, true); assert.match(rec.note, /no payment/);
  const r = E.visibleTo(run(s), viewerOf(k), s, ENT.planTable(s));
  assert.ok(r.forecasts.some((f) => f.id === 'esc:sahab:home_internet')); assert.deepEqual(r.locked, []);
  OPS.setDemoPlan(s, k, 'core', AT);
  assert.equal(E.visibleTo(run(s), viewerOf(k), s, ENT.planTable(s)).forecasts.length, 0);
  assert.ok(s.intelligence.plans.some((p) => p.orgId === 'gov-hospital' && p.plan === 'intelligence'), 'other organizations keep their plan');
});
await test('U2', 'customers cannot change plans; plan changes never touch cases or Core results', () => {
  const s = clone(); const before = JSON.stringify(s.cases);
  const cust = s.users.find((u) => u.role === 'customer');
  assert.throws(() => OPS.setDemoPlan(s, { id: cust.id, name: cust.name, role: 'customer' }, 'intelligence', AT));
  OPS.setDemoPlan(s, GOV(s), 'core', AT);
  const r = E.visibleTo(run(s), viewerOf(GOV(s)), s, ENT.planTable(s));
  assert.equal(r.forecasts.length, 0); assert.equal(r.impact, undefined);
  assert.ok(r.detected.breachedCaseIds.length + r.detected.incidents.length >= 0 && r.detected.incidents.some((i) => i.id === 'INC-G-1202'), 'detected incident stays visible on Core');
  assert.equal(JSON.stringify(s.cases), before);
});
await test('U3', 'the shared weather simulation switch: institution/oversight only, anchored to the hour', () => {
  const s = clone();
  assert.throws(() => OPS.setWeatherSimulation(s, PA(s), true, AT));
  OPS.setWeatherSimulation(s, GOV(s), true, AT);
  assert.equal(new Date(s.intelligence.weatherSimulation.anchor).getTime() % HOUR, 0);
  OPS.setWeatherSimulation(s, GOV(s), false, AT); assert.equal(s.intelligence.weatherSimulation, null);
});

console.log('\nPreventive coordination workflow');
const wxClinics = full.forecasts.find((f) => f.kind === 'weather' && f.affected.siteIds[0] === 'site-clinics');
const newReq = (s, over = {}) => OPS.requestCoordination(s, GOV(s), { riskId: wxClinics.id, siteId: 'site-clinics', providerId: 'prov-a', asks: ['verify_route', 'standby_team'], note: 'قبل العاصفة', ...over }, wxClinics, AT);
await test('K1', 'an institution sends a request — no case, outage, incident, signal or case event is created', () => {
  const s = clone(); const snap = JSON.stringify({ c: s.cases, i: s.incidents, g: s.signals, e: s.events, gov: s.gov });
  const r = newReq(s);
  assert.match(r.id, /^PCR-\d+$/); assert.equal(r.status, 'sent'); assert.deepEqual(r.serviceIds, ['svc-cl-fiber']);
  assert.equal(r.risk.weatherSource, 'simulated'); assert.ok(r.risk.factors.length > 0);
  assert.equal(JSON.stringify({ c: s.cases, i: s.incidents, g: s.signals, e: s.events, gov: s.gov }), snap);
  assert.ok(s.notifications.some((n) => n.recipient === 'prov-a' && /not an outage report/.test(n.body.en)));
});
await test('K2', 'only a provider CONTRACTED at that site can receive it (no false links)', () => {
  const s = clone();
  assert.throws(() => newReq(s, { providerId: 'prov-b' }), /no contract/); // prov-b serves no service at the clinics
  assert.throws(() => newReq(s, { providerId: 'sahab' }), /no contract/); // consumer provider, unrelated
  assert.throws(() => newReq(s, { siteId: 'site-dc', providerId: 'prov-c' }), /no longer applies/); // the forecast is not about that site
  assert.throws(() => OPS.requestCoordination(s, PA(s), { riskId: wxClinics.id, siteId: 'site-clinics', providerId: 'prov-a', asks: ['other'], note: '' }, wxClinics, AT));
});
await test('K3', 'full lifecycle: acknowledge → review → provider report → institution closes; no skipping', () => {
  const s = clone(); const r = newReq(s);
  assert.throws(() => OPS.reportCoordination(s, r.id, PA(s), 'action_taken', 'Field team staged near the site', AT), /not possible/);
  assert.throws(() => OPS.acknowledgeCoordination(s, r.id, PB(s), AT), /another provider/);
  assert.throws(() => OPS.acknowledgeCoordination(s, r.id, GOV(s), AT), /another provider/);
  OPS.acknowledgeCoordination(s, r.id, PA(s), AT);
  OPS.startCoordinationReview(s, r.id, PA(s), AT);
  assert.throws(() => OPS.reportCoordination(s, r.id, PA(s), 'action_taken', 'ok', AT), /at least 10/);
  assert.throws(() => OPS.closeCoordination(s, r.id, GOV(s), AT), /not possible/);
  OPS.reportCoordination(s, r.id, PA(s), 'action_taken', 'Field team staged near Al Wurud and the aerial span inspected.', AT);
  assert.throws(() => OPS.closeCoordination(s, r.id, PA(s), AT), /requesting institution/);
  OPS.closeCoordination(s, r.id, GOV(s), AT);
  const done = s.intelligence.coordination[0];
  assert.equal(done.status, 'closed'); assert.equal(done.report.outcome, 'action_taken');
  assert.deepEqual(done.history.map((h) => h.status), ['sent', 'acknowledged', 'reviewing', 'action_reported', 'closed']);
  assert.ok(s.notifications.some((n) => n.recipient === 'u-gov-it' && /reported a preventive action/.test(n.body.en)));
});
await test('K4', 'no duplicate open request; sending needs Intelligence; receiving does not', () => {
  const s = clone(); newReq(s);
  assert.throws(() => newReq(s), /already an open request/);
  const s2 = clone(); OPS.setDemoPlan(s2, GOV(s2), 'core', AT);
  assert.throws(() => newReq(s2), /part of WASL Intelligence/);
  // prov-c is on Core and can still see and answer a request addressed to it
  const s3 = clone();
  const wxDc = full.forecasts.find((f) => f.kind === 'weather' && f.affected.siteIds[0] === 'site-dc');
  const r = OPS.requestCoordination(s3, GOV(s3), { riskId: wxDc.id, siteId: 'site-dc', providerId: 'prov-c', asks: ['test_backup'], note: '' }, wxDc, AT);
  assert.equal(ENT.planOf('prov-c', NOW, ENT.planTable(s3)), 'core');
  assert.deepEqual(OPS.coordinationFor(s3, 'prov-c').map((x) => x.id), [r.id]);
  OPS.acknowledgeCoordination(s3, r.id, userOf(s3, 'u-prov-c'), AT);
  assert.equal(OPS.coordinationFor(s3, 'prov-a').length, 0, 'other providers never see it');
});

console.log('\nRole-specific visibility (Phase 4)');
await test('V5', 'providers never get institutional financial data or the institution’s own site assessments', () => {
  const r = E.visibleTo(full, { role: 'provider', orgId: 'prov-a' }, seed);
  assert.equal(r.impact, undefined);
  assert.ok(!r.forecasts.some((f) => f.kind === 'institutional'));
  assert.ok(r.forecasts.some((f) => f.kind === 'weather') && r.forecasts.some((f) => f.kind === 'escalation'));
  for (const f of r.forecasts.filter((x) => x.kind === 'weather')) assert.ok(f.providerActions?.length >= 0 && !JSON.stringify(f).match(/SAR|ر\.س/));
});
await test('V6', 'the institution sees only its own economic figures; oversight results carry no customer identity', () => {
  const g = E.visibleTo(full, { role: 'government', orgId: 'gov-hospital' }, seed);
  assert.ok(g.impact.sites.every((x) => x.entityId === 'gov-hospital'));
  const other = E.visibleTo(full, { role: 'government', orgId: 'gov-other' }, seed, [{ orgId: 'gov-other', plan: 'intelligence' }]);
  assert.equal(other.forecasts.length, 0); assert.equal(other.impact.sites.length, 0); assert.equal(other.impact.detected.totalToDate, 0);
  const names = seed.users.filter((u) => u.role === 'customer').map((u) => u.name);
  const reg = JSON.stringify(E.visibleTo(full, { role: 'regulator', orgId: 'regulator' }, seed).forecasts);
  for (const n of names) assert.ok(!reg.includes(n), n);
});
await test('C8', 'changing assumptions changes every derived figure consistently (no hard-coded results)', () => {
  const a2 = COST.normalizeAssumptions({ costPerUserHour: A.costPerUserHour * 2 }).assumptions;
  const r2 = run(seed, { weather: SIM, assumptions: a2 });
  for (const [i, t] of r2.impact.potential.totals.entries()) {
    assert.ok(t.expected > full.impact.potential.totals[i].expected);
    assert.ok(t.withWorkingBackup <= t.withoutBackup && full.impact.potential.totals[i].withWorkingBackup <= full.impact.potential.totals[i].withoutBackup);
  }
  assert.ok(r2.impact.detected.totalToDate > full.impact.detected.totalToDate);
  const main = r2.impact.sites.find((x) => x.siteId === 'site-main');
  assert.equal(main.hourlyLoss, 1200 * a2.costPerUserHour + a2.fixedPerHour.inpatient);
  // the risk levels do not depend on money
  assert.deepEqual(r2.forecasts.map((f) => [f.id, f.level]), full.forecasts.map((f) => [f.id, f.level]));
});
await test('C10', 'only sites with an OPEN case are a continuation; an operating site (data centre) is a possible new disruption', () => {
  const eps = full.impact.potential.episodes;
  assert.ok(eps.length > 0);
  for (const e of eps) {
    const open = seed.cases.some((c) => c.status !== 'resolved' && c.gov?.siteId === e.siteId);
    assert.equal(e.continuesDetected, open && new Date(e.from).getTime() <= NOW, e.siteId);
  }
  const dc = eps.find((e) => e.siteId === 'site-dc');
  assert.ok(dc && !dc.continuesDetected, 'data centre has only resolved cases');
  assert.ok(seed.cases.some((c) => c.gov?.siteId === 'site-dc' && c.status === 'resolved'));
  // a new disruption carries the recovery cost; a continuation does not
  const a = COST.DEFAULT_COST_ASSUMPTIONS;
  assert.ok(dc.scenarios.every((sc) => sc.withoutBackup >= a.recoveryPerIncident));
});
await test('C11', 'one set of risk-level names for every portal, mapped to the unchanged engine levels', async () => {
  const LV = await load('/src/services/intelligence/levels.ts');
  assert.deepEqual(Object.keys(LV.LEVEL_NAME), ['low', 'watch', 'elevated', 'high']);
  assert.deepEqual(Object.values(LV.LEVEL_NAME).map((x) => x.ar), ['منخفض', 'تحت المراقبة', 'مرتفع', 'مرتفع جدًا']);
});
await test('C9', 'an invalid edit keeps the previously saved value, not the default', () => {
  const mem = new Map(); const storage = { setItem: (k, v) => mem.set(k, v), getItem: (k) => mem.get(k) ?? null };
  const saved = COST.saveAssumptions({ ...A, fixedPerHour: { ...A.fixedPerHour, emergency: 30000 } }, storage).assumptions;
  const r = COST.saveAssumptions({ ...saved, fixedPerHour: { ...saved.fixedPerHour, emergency: -5 } }, storage, saved);
  assert.equal(r.assumptions.fixedPerHour.emergency, 30000);
  assert.ok(r.errors.some((e) => e.includes('emergency')));
  assert.equal(COST.loadAssumptions(storage).fixedPerHour.emergency, 30000);
});

/* ------------------------------------------------------------ summary */
await vite.close();
const failed = results.filter((r) => !r[2]);
console.log(`\n${results.length - failed.length}/${results.length} passed (offline, deterministic, fixed now = seededAt)`);
process.exit(failed.length ? 1 : 0);
