/**
 * WASL AI integration tests — MOCKED providers only (no network, no real keys).
 * `fetch` is replaced so Gemini / ElevenLabs HTTP calls are answered locally, and the real
 * endpoint handlers, shared model, validation and client conversation logic are exercised.
 * Passing these tests does NOT mean the live APIs work: that needs real keys (see README).
 *
 *   npm.cmd run test:ai
 */
import { createServer } from 'vite';
import assert from 'node:assert/strict';

const FAKE_GEMINI = 'test-gemini-key-not-real';
const FAKE_XI = 'test-xi-key-not-real';
const FAKE_VOICE = 'TestVoice0123456789';

const vite = await createServer({
  configFile: false, root: process.cwd(), logLevel: 'error', appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false },
});
const load = (p) => vite.ssrLoadModule(p);
const fresh = async (p) => { vite.moduleGraph.invalidateAll(); return load(p); };

/* ------------------------------------------------------------ fetch mock */
const realFetch = globalThis.fetch;
let calls = [];
let gemini = () => geminiJson({ reply: 'تمام. من متى بدأت المشكلة؟', complaint: {}, offTopic: false });
let eleven = () => new Response(JSON.stringify({ text: 'النت يفصل كل يوم', language_code: 'ara', language_probability: 0.97 }), { headers: { 'content-type': 'application/json' } });
let apiRoutes = null; // when set, relative /api/* calls (from the browser client) go to the real handlers
function geminiJson(obj) {
  return new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(obj) }] }, finishReason: 'STOP' }] }), { headers: { 'content-type': 'application/json' } });
}
globalThis.fetch = async (input, init = {}) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const headers = new Headers(init.headers ?? (typeof input === 'object' && 'headers' in input ? input.headers : undefined));
  const body = init.body ?? (input instanceof Request ? await input.clone().text() : undefined);
  calls.push({ url, headers, body, method: init.method ?? (input instanceof Request ? input.method : 'GET') });
  const signal = init.signal ?? (input instanceof Request ? input.signal : undefined);
  const abortable = (p) => !signal ? p : Promise.race([p, new Promise((_, rej) => {
    if (signal.aborted) rej(new DOMException('aborted', 'AbortError'));
    signal.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')), { once: true });
  })]);
  if (url.includes('generativelanguage.googleapis.com')) return abortable(Promise.resolve(gemini({ url, headers, body })));
  if (url.startsWith('https://api.elevenlabs.io')) return eleven({ url, headers, body });
  if (url.startsWith('/api/') && apiRoutes) {
    const name = url.split('?')[0].slice(5);
    const mod = await load(`/api/${name}.ts`);
    const req = new Request(`http://localhost:5173${url}`, { method: init.method ?? 'GET', headers: { ...Object.fromEntries(new Headers(init.headers)), origin: 'http://localhost:5173', 'x-forwarded-host': 'localhost:5173', 'x-forwarded-for': `10.9.${ipN++}.9` }, body: init.body });
    return mod[req.method](req);
  }
  throw new Error(`unexpected network call in test: ${url}`);
};

/* ------------------------------------------------------------ helpers */
const ORIGIN = 'http://localhost:5173';
let ipN = 1;
const req = (path, { method = 'POST', body, headers = {}, origin = ORIGIN, ip } = {}) =>
  new Request(`${ORIGIN}${path}`, {
    method, body,
    headers: { 'x-forwarded-host': 'localhost:5173', 'x-forwarded-for': ip ?? `10.0.0.${ipN++}`, ...(origin ? { origin } : {}), ...headers },
  });
const jsonReq = (path, obj, opts = {}) => req(path, { ...opts, body: JSON.stringify(obj), headers: { 'content-type': 'application/json', ...(opts.headers ?? {}) } });
const setKeys = (on) => {
  for (const [k, v] of Object.entries({ GEMINI_API_KEY: FAKE_GEMINI, ELEVENLABS_API_KEY: FAKE_XI, ELEVENLABS_VOICE_ID: FAKE_VOICE })) {
    if (on) process.env[k] = v; else delete process.env[k];
  }
};
const turnBody = (text = 'الإنترنت في البيت يفصل كل يوم', extra = {}) => ({
  lang: 'ar',
  history: [{ role: 'assistant', text: 'ياهلا فيك، وش المشكلة؟' }, { role: 'customer', text }],
  complaint: null, profile: [{ service: 'home_internet', providerId: 'sahab' }], ...extra,
});

const results = [];
async function test(id, name, fn) {
  calls = [];
  try { await fn(); results.push([id, name, true]); console.log(`  PASS  ${id} ${name}`); }
  catch (e) { results.push([id, name, false]); console.log(`  FAIL  ${id} ${name}\n        ${e?.message?.split('\n')[0]}`); }
}

const C = await load('/shared/complaint.ts');
const G = await load('/server/gemini.ts');
const A = await load('/src/services/ai/approval.ts');

console.log('\nShared complaint model');
await test('M1', 'completion is decided by the app (missingFields), unknown counts as answered', () => {
  assert.deepEqual(C.missingFields(C.emptyComplaint()), ['service']);
  const c = { ...C.emptyComplaint(), service: 'home_internet', symptom: 'intermittent', startTime: 'من أسبوع', providerId: 'unknown', region: 'riyadh', previousContact: 'no' };
  assert.deepEqual(C.missingFields(c), []);
  assert.deepEqual(C.missingFields({ ...c, previousContact: 'yes' }), ['previousRef']);
});
await test('M2', 'invalid enum / provider ids from the model are rejected', () => {
  const out = C.sanitizeComplaint({ service: 'satellite', providerId: 'stc_fake', region: 'mars', symptom: 'intermittent' }, C.emptyComplaint(), []);
  assert.equal(out.service, null); assert.equal(out.providerId, null); assert.equal(out.region, null); assert.equal(out.symptom, 'intermittent');
});
await test('M3', 'previous reference number only accepted if the customer actually said it', () => {
  const inv = C.sanitizeComplaint({ previousContact: 'yes', previousRef: '884512' }, C.emptyComplaint(), ['تواصلت معهم']);
  assert.equal(inv.previousRef, null);
  const ok = C.sanitizeComplaint({ previousContact: 'yes', previousRef: '884512' }, C.emptyComplaint(), ['رقم البلاغ ٨٨٤٥١٢']);
  assert.equal(ok.previousRef, '884512');
});
await test('M4', 'provider not in the directory is kept as a mention, never mapped to an organization', () => {
  const out = C.sanitizeComplaint({ providerId: '', providerMention: 'شركة نجوم' }, C.emptyComplaint(), []);
  assert.equal(out.providerId, null); assert.equal(out.providerMention, 'شركة نجوم');
  const s = C.toCaseSummary({ ...out, service: 'mobile_network' }, 'x', 'ar');
  assert.equal(s.providerId, undefined); assert.match(s.additional, /نجوم/);
});
await test('M5', 'unknown values become «لم يحدده العميل» in the summary (no guessing)', () => {
  const s = C.toCaseSummary({ ...C.emptyComplaint(), service: 'home_internet', startTime: 'unknown' }, 'النت يفصل', 'ar');
  assert.equal(s.startTime, 'لم يحدده العميل'); assert.equal(s.description, 'النت يفصل');
});

console.log('\nServer endpoints (no keys)');
setKeys(false);
await test('S1', '/api/status with no keys → all false, model null', async () => {
  const r = await (await load('/api/status.ts')).GET();
  assert.deepEqual(await r.json(), { ai: false, stt: false, tts: false, model: null });
});
await test('S2', '/api/assistant with no key → 503 not_configured, no provider call', async () => {
  const r = await (await load('/api/assistant.ts')).POST(jsonReq('/api/assistant', turnBody()));
  assert.equal(r.status, 503); assert.deepEqual(await r.json(), { error: 'not_configured' }); assert.equal(calls.length, 0);
});
await test('S3', '.env.example placeholders count as not configured', async () => {
  process.env.GEMINI_API_KEY = 'your-gemini-api-key-here';
  const r = await (await load('/api/status.ts')).GET();
  assert.equal((await r.json()).ai, false);
  delete process.env.GEMINI_API_KEY;
});

console.log('\nServer endpoints (mocked providers)');
setKeys(true);
const assistant = (await load('/api/assistant.ts')).POST;
await test('S4', '/api/status reports booleans only — never key values', async () => {
  const r = await (await load('/api/status.ts')).GET();
  const txt = await r.text();
  assert.deepEqual(JSON.parse(txt), { ai: true, stt: true, tts: true, model: 'gemini-3.5-flash-lite' });
  for (const k of [FAKE_GEMINI, FAKE_XI, FAKE_VOICE]) assert.ok(!txt.includes(k));
});
await test('S5', 'origin checks: cross-origin and missing Origin rejected; wrong method rejected', async () => {
  assert.equal((await assistant(jsonReq('/api/assistant', turnBody(), { origin: 'https://evil.example' }))).status, 403);
  assert.equal((await assistant(jsonReq('/api/assistant', turnBody(), { origin: null }))).status, 403);
  assert.equal((await assistant(req('/api/assistant', { method: 'GET' }))).status, 405);
  assert.equal(calls.length, 0);
});
await test('S6', 'input validation: language, history length, message length, last turn must be the customer', async () => {
  const bad = [
    turnBody('x', { lang: 'fr' }),
    turnBody('x', { history: Array.from({ length: 25 }, (_, i) => ({ role: i % 2 ? 'customer' : 'assistant', text: 'a' })) }),
    turnBody('a'.repeat(601)),
    turnBody('x', { history: [{ role: 'customer', text: 'hi' }, { role: 'assistant', text: 'hello' }] }),
  ];
  for (const b of bad) assert.equal((await assistant(jsonReq('/api/assistant', b))).status, 400);
  assert.equal((await assistant(req('/api/assistant', { body: 'x'.repeat(40_000), headers: { 'content-type': 'application/json' } }))).status, 413);
  assert.equal(calls.length, 0);
});
await test('S7', 'Gemini request: fixed model, system instruction, JSON schema, key in header (not URL), no customer identity', async () => {
  const r = await assistant(jsonReq('/api/assistant', turnBody()));
  assert.equal(r.status, 200);
  const g = calls.find((c) => c.url.includes('generativelanguage'));
  assert.ok(g, 'gemini called');
  assert.match(g.url, /models\/gemini-3\.5-flash-lite:generateContent/);
  assert.ok(!g.url.includes(FAKE_GEMINI), 'key not in URL');
  assert.equal(g.headers.get('x-goog-api-key'), FAKE_GEMINI);
  const body = JSON.parse(g.body);
  assert.match(JSON.stringify(body.systemInstruction ?? body.system_instruction), /WASL Assistant/);
  assert.equal(body.generationConfig.responseMimeType, 'application/json');
  assert.ok(body.generationConfig.responseJsonSchema);
  assert.equal(body.contents[0].role, 'user', 'local greeting dropped, starts with the customer');
  assert.match(JSON.stringify(body.contents), /APPLICATION STATE/);
});
await test('S8', 'model output is validated: invented values stripped before reaching the app', async () => {
  gemini = () => geminiJson({ reply: 'تمام. من متى بدأت المشكلة؟', complaint: { service: 'home_internet', providerId: 'made_up', previousRef: '777999', region: 'riyadh' }, offTopic: false });
  const out = await (await assistant(jsonReq('/api/assistant', turnBody()))).json();
  assert.equal(out.complaint.service, 'home_internet'); assert.equal(out.complaint.providerId, null);
  assert.equal(out.complaint.previousRef, null); assert.equal(out.complaint.region, 'riyadh');
  assert.equal('done' in out, false, 'the model cannot declare completion');
});
await test('S9', 'malformed model JSON → 502 invalid_response', async () => {
  gemini = () => new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'not json {' }] } }] }), { headers: { 'content-type': 'application/json' } });
  const r = await assistant(jsonReq('/api/assistant', turnBody()));
  assert.equal(r.status, 502); assert.deepEqual(await r.json(), { error: 'invalid_response' });
});
await test('S10', 'a reply claiming the case was submitted is rejected; legitimate questions are not', async () => {
  gemini = () => geminiJson({ reply: 'تم رفع البلاغ بنجاح، شكرًا لك.', complaint: {}, offTopic: false });
  assert.equal((await assistant(jsonReq('/api/assistant', turnBody()))).status, 502);
  assert.equal(G.claimsSubmission('هل تم رفع بلاغ سابق للشركة؟'), false);
  assert.equal(G.claimsSubmission('Your case has been submitted.'), true);
});
await test('S11', 'provider errors are mapped (daily quota / per-minute limit / auth) without leaking details', async () => {
  const err = (status, message) => () => new Response(JSON.stringify({ error: { code: status, message, status: 'X' } }), { status, headers: { 'content-type': 'application/json' } });
  gemini = err(429, 'Quota exceeded for metric GenerateRequestsPerDayPerProjectPerModel-FreeTier');
  let r = await assistant(jsonReq('/api/assistant', turnBody()));
  assert.equal(r.status, 429); assert.deepEqual(await r.json(), { error: 'quota' });
  gemini = err(429, 'Quota exceeded for metric GenerateRequestsPerMinutePerProjectPerModel-FreeTier');
  assert.deepEqual(await (await assistant(jsonReq('/api/assistant', turnBody()))).json(), { error: 'rate_limited' });
  gemini = err(403, 'API key not valid');
  r = await assistant(jsonReq('/api/assistant', turnBody()));
  const txt = await r.text();
  assert.equal(r.status, 502); assert.equal(txt, '{"error":"auth"}');
});
await test('S12', 'only Flash / Flash-Lite model names accepted (paid-only Pro names ignored)', async () => {
  gemini = () => geminiJson({ reply: 'من متى بدأت المشكلة؟', complaint: {}, offTopic: false });
  process.env.GEMINI_MODEL = 'gemini-2.5-pro';
  await assistant(jsonReq('/api/assistant', turnBody()));
  assert.match(calls.find((c) => c.url.includes('generativelanguage')).url, /gemini-3\.5-flash-lite/);
  delete process.env.GEMINI_MODEL;
});
await test('S13', 'rate limiting: 13th request in a minute from one client → 429', async () => {
  const codes = [];
  for (let i = 0; i < 13; i++) codes.push((await assistant(jsonReq('/api/assistant', turnBody(), { ip: '10.1.1.1' }))).status);
  assert.deepEqual(codes.slice(0, 12), Array(12).fill(200)); assert.equal(codes[12], 429);
});
await test('S14', 'Gemini timeout → 504 timeout', async () => {
  process.env.GEMINI_TIMEOUT_MS = '3000';
  gemini = () => new Promise(() => {}); // never answers
  const r = await assistant(jsonReq('/api/assistant', turnBody()));
  assert.equal(r.status, 504);
  delete process.env.GEMINI_TIMEOUT_MS;
  gemini = () => geminiJson({ reply: 'من متى بدأت المشكلة؟', complaint: {}, offTopic: false });
});

await test('S15', 'one retry on a temporary Google 503, then success (no retry for other errors)', async () => {
  let n = 0;
  gemini = () => (++n === 1 ? new Response('{"error":{"code":503,"message":"overloaded","status":"UNAVAILABLE"}}', { status: 503, headers: { 'content-type': 'application/json' } })
    : geminiJson({ reply: 'من متى بدأت المشكلة؟', complaint: {}, offTopic: false }));
  const r = await assistant(jsonReq('/api/assistant', turnBody()));
  assert.equal(r.status, 200); assert.equal(n, 2);
  n = 0;
  gemini = () => { n++; return new Response('{"error":{"code":400,"message":"bad"}}', { status: 400, headers: { 'content-type': 'application/json' } }); };
  assert.equal((await assistant(jsonReq('/api/assistant', turnBody()))).status, 502); assert.equal(n, 1);
  gemini = () => geminiJson({ reply: 'من متى بدأت المشكلة؟', complaint: {}, offTopic: false });
});

console.log('\nElevenLabs speech endpoints (mocked)');
const stt = (await load('/api/speech-to-text.ts')).POST;
const tts = (await load('/api/text-to-speech.ts')).POST;
const audio = (n = 4000) => new Uint8Array(n).fill(7);
await test('E1', 'STT: one finalized clip → Scribe with model, language and key header; text returned', async () => {
  const r = await stt(req('/api/speech-to-text?lang=ar', { body: audio(), headers: { 'content-type': 'audio/webm' } }));
  assert.equal(r.status, 200);
  assert.equal((await r.json()).text, 'النت يفصل كل يوم');
  const c = calls.find((x) => x.url === 'https://api.elevenlabs.io/v1/speech-to-text');
  assert.equal(c.headers.get('xi-api-key'), FAKE_XI);
  assert.equal(c.body.get('model_id'), 'scribe_v3'); assert.equal(c.body.get('language_code'), 'ar');
});
await test('E2', 'STT validation: audio type, size ≤ 2 MB, language', async () => {
  assert.equal((await stt(req('/api/speech-to-text?lang=ar', { body: audio(), headers: { 'content-type': 'text/plain' } }))).status, 400);
  assert.equal((await stt(req('/api/speech-to-text?lang=ar', { body: audio(2_000_001), headers: { 'content-type': 'audio/webm' } }))).status, 413);
  assert.equal((await stt(req('/api/speech-to-text?lang=xx', { body: audio(), headers: { 'content-type': 'audio/webm' } }))).status, 400);
  assert.equal(calls.length, 0);
});
await test('E3', 'STT quota exhaustion and bad key are mapped', async () => {
  eleven = () => new Response(JSON.stringify({ detail: { status: 'quota_exceeded', message: 'credits' } }), { status: 401, headers: { 'content-type': 'application/json' } });
  assert.deepEqual(await (await stt(req('/api/speech-to-text?lang=ar', { body: audio(), headers: { 'content-type': 'audio/webm' } }))).json(), { error: 'quota' });
  eleven = () => new Response(JSON.stringify({ detail: { status: 'invalid_api_key' } }), { status: 401, headers: { 'content-type': 'application/json' } });
  assert.deepEqual(await (await stt(req('/api/speech-to-text?lang=ar', { body: audio(), headers: { 'content-type': 'audio/webm' } }))).json(), { error: 'auth' });
});
await test('E4', 'TTS: server-fixed voice and model, language enforced, audio/mpeg; client cannot pick the voice', async () => {
  eleven = () => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'audio/mpeg' } });
  const r = await tts(jsonReq('/api/text-to-speech', { text: 'من متى بدأت المشكلة؟', lang: 'ar', voice_id: 'attackerVoice123', model_id: 'eleven_v3' }));
  assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'audio/mpeg');
  const c = calls.find((x) => x.url.includes('/v1/text-to-speech/'));
  assert.ok(c.url.includes(`/v1/text-to-speech/${FAKE_VOICE}?`)); assert.ok(!c.url.includes('attacker'));
  const b = JSON.parse(c.body);
  assert.equal(b.model_id, 'eleven_flash_v2_5'); assert.equal(b.language_code, 'ar');
});
await test('E5', 'TTS: identical text is served from cache (no extra credits); > 600 chars rejected', async () => {
  await tts(jsonReq('/api/text-to-speech', { text: 'من متى بدأت المشكلة؟', lang: 'ar' }));
  assert.equal(calls.filter((x) => x.url.includes('elevenlabs')).length, 0);
  assert.equal((await tts(jsonReq('/api/text-to-speech', { text: 'ا'.repeat(601), lang: 'ar' }))).status, 400);
});
await test('E6', 'TTS without a voice id → not_configured; status reports tts:false', async () => {
  delete process.env.ELEVENLABS_VOICE_ID;
  const r = await tts(jsonReq('/api/text-to-speech', { text: 'جملة جديدة للاختبار', lang: 'ar' }));
  assert.equal(r.status, 503);
  assert.equal((await (await load('/api/status.ts')).GET().then((x) => x.json())).tts, false);
  process.env.ELEVENLABS_VOICE_ID = FAKE_VOICE;
});

console.log('\nShared conversation (browser client → real handlers → mocked Gemini)');
apiRoutes = true;
const ctx = { lang: 'ar', customerName: 'عميل تجريبي', providers: [], profile: [{ type: 'home_internet', providerId: 'sahab', providerName: 'سحاب', region: 'riyadh' }] };
const E = await load('/src/services/assistant/engine.ts');
const greet = { id: 'g', from: 'assistant', text: 'ياهلا فيك، وش المشكلة؟', at: new Date().toISOString(), channel: 'text', source: 'app' };
const newDraft = () => ({ messages: [greet], engine: E.initEngine(), complaint: C.emptyComplaint(), updatedAt: '' });
const msg = (text, channel) => ({ id: Math.random().toString(36), from: 'customer', text, at: new Date().toISOString(), channel });

await test('C1', 'AI turn: source "ai", fields stored, not done until the app says so', async () => {
  const conv = await fresh('/src/services/ai/conversation.ts');
  gemini = () => geminiJson({ reply: 'تمام، وصلت الصورة. خلصنا!', complaint: { service: 'home_internet', symptom: 'intermittent' }, offTopic: false });
  const r = await conv.conversationTurn(newDraft(), [greet], 'النت يفصل كل يوم', ctx);
  assert.equal(r.source, 'ai'); assert.equal(r.complaint.service, 'home_internet');
  assert.equal(r.done, false, 'the model saying "done" does not complete the conversation');
  assert.match(r.reply, /[?؟]/, 'a deterministic next question is appended');
});
await test('C2', 'text and voice channels produce the same request, state and summary', async () => {
  const outs = [];
  for (const channel of ['text', 'voice']) {
    const conv = await fresh('/src/services/ai/conversation.ts');
    calls = [];
    gemini = () => geminiJson({ reply: 'سبق تواصلت مع مقدم الخدمة؟', complaint: { service: 'home_internet', symptom: 'intermittent', startTime: 'من أسبوع', providerId: 'sahab', region: 'riyadh', previousContact: 'no' }, offTopic: false });
    const before = [greet, msg('النت يفصل كل يوم', channel), { ...greet, id: 'q1', text: 'من متى بدأت؟', channel }];
    const r = await conv.conversationTurn(newDraft(), before, 'من أسبوع في الرياض، سحاب، ما تواصلت', ctx);
    const g = calls.find((c) => c.url.includes('generativelanguage'));
    outs.push({ body: g.body, complaint: r.complaint, summary: r.summary, done: r.done, channel });
  }
  assert.equal(outs[0].body, outs[1].body); assert.deepEqual(outs[0].complaint, outs[1].complaint);
  assert.deepEqual(outs[0].summary, outs[1].summary); assert.equal(outs[0].done, true);
});
await test('C3', 'completion: summary built, "no case until you approve" sentence added', async () => {
  const conv = await fresh('/src/services/ai/conversation.ts');
  gemini = () => geminiJson({ reply: 'شكرًا لك.', complaint: { service: 'home_internet', symptom: 'full_outage', startTime: 'أمس', providerId: 'sahab', region: 'riyadh', previousContact: 'no' }, offTopic: false });
  const r = await conv.conversationTurn(newDraft(), [greet], 'النت مقطوع من أمس', ctx);
  assert.equal(r.done, true); assert.ok(r.summary); assert.match(r.reply, /لن تُنشأ أي حالة قبل اعتمادك/);
  assert.equal(r.summary.providerId, 'sahab'); assert.equal(r.summary.service, 'home_internet');
});
await test('C4', 'Gemini failure → rule-based fallback continues, labelled, without losing collected info', async () => {
  const conv = await fresh('/src/services/ai/conversation.ts');
  gemini = () => new Response('{"error":{"code":500,"message":"x"}}', { status: 500, headers: { 'content-type': 'application/json' } });
  const d = newDraft(); d.complaint = { ...C.emptyComplaint(), service: 'home_internet', symptom: 'intermittent' };
  const r = await conv.conversationTurn(d, [greet, msg('النت يفصل', 'text')], 'من أسبوع', ctx);
  assert.equal(r.source, 'rules'); assert.equal(r.fallbackReason, 'provider'); assert.ok(r.reply.length > 0);
  assert.equal(r.complaint.service, 'home_internet');
});
await test('C5', 'daily quota exhausted → AI not called again for the session (no wasted calls)', async () => {
  const conv = await fresh('/src/services/ai/conversation.ts');
  gemini = () => new Response(JSON.stringify({ error: { code: 429, message: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' } }), { status: 429, headers: { 'content-type': 'application/json' } });
  const r1 = await conv.conversationTurn(newDraft(), [greet], 'النت يفصل', ctx);
  assert.equal(r1.fallbackReason, 'quota');
  calls = [];
  const r2 = await conv.conversationTurn(newDraft(), [greet], 'النت يفصل', ctx);
  assert.equal(r2.source, 'rules'); assert.equal(calls.filter((c) => c.url === '/api/assistant').length, 0);
});
await test('C6', 'no keys configured → rule-based assistant, zero AI requests', async () => {
  setKeys(false);
  const conv = await fresh('/src/services/ai/conversation.ts');
  const r = await conv.conversationTurn(newDraft(), [greet], 'النت يفصل كل يوم', ctx);
  assert.equal(r.source, 'rules'); assert.equal(calls.filter((c) => c.url === '/api/assistant').length, 0);
  setKeys(true);
});
await test('C7', 'only service + provider id leave the browser (no name, no region of the profile)', async () => {
  const conv = await fresh('/src/services/ai/conversation.ts');
  gemini = () => geminiJson({ reply: 'من متى بدأت المشكلة؟', complaint: {}, offTopic: false });
  await conv.conversationTurn(newDraft(), [greet], 'النت يفصل', ctx);
  const sent = calls.find((c) => c.url === '/api/assistant').body;
  assert.ok(!sent.includes('عميل تجريبي')); assert.deepEqual(JSON.parse(sent).profile, [{ service: 'home_internet', providerId: 'sahab' }]);
});
await test('C8', 'long conversations are closed out after the turn limit (unknowns, never invented)', async () => {
  const conv = await fresh('/src/services/ai/conversation.ts');
  gemini = () => geminiJson({ reply: 'طيب، وش بعد؟', complaint: { service: 'home_internet' }, offTopic: false });
  const hist = [greet, ...Array.from({ length: 13 }, (_, i) => [msg(`رد ${i}`, 'voice'), { ...greet, id: `a${i}` }]).flat()];
  const r = await conv.conversationTurn(newDraft(), hist, 'ما أدري', ctx);
  assert.equal(r.done, true); assert.equal(r.complaint.region, 'unknown'); assert.equal(r.summary.region, undefined);
});
await test('C9', 'final turn never asks a question next to "summary ready"', async () => {
  const conv = await fresh('/src/services/ai/conversation.ts');
  gemini = () => geminiJson({ reply: 'تمام. متى تواصلت معهم؟', complaint: { service: 'home_internet', symptom: 'intermittent', startTime: 'من أسبوعين', providerId: 'sahab', region: 'riyadh', previousContact: 'yes', previousRef: '48213' }, offTopic: false });
  const r = await conv.conversationTurn(newDraft(), [greet], 'كلمتهم ورقم البلاغ 48213', ctx);
  assert.equal(r.done, true); assert.ok(!/[?؟]/.test(r.reply), r.reply); assert.match(r.reply, /لن تُنشأ أي حالة قبل اعتمادك/);
});

apiRoutes = null;

console.log('\nSpoken approval (deterministic, no LLM)');
await test('V1', 'explicit approval words approve', () => {
  for (const t of ['اعتمد', 'أوافق', 'موافق، اعتمده', 'أؤكد', 'approve', 'I confirm']) assert.equal(A.classifyApproval(t), 'approve', t);
});
await test('V2', 'ambiguous answers never approve ("yes", hesitation, empty)', () => {
  for (const t of ['نعم', 'ايوه', 'yes', 'ممكن', 'اممم', '', 'تمام']) assert.equal(A.classifyApproval(t), 'unclear', t);
});
await test('V3', 'negations and corrections never approve', () => {
  for (const t of ['لا', 'لا ما أعتمد', 'ما أوافق', 'أبي أعدل', 'فيه غلط', "don't approve", 'no', 'edit']) assert.notEqual(A.classifyApproval(t), 'approve', t);
});

/* ------------------------------------------------------------ summary */
globalThis.fetch = realFetch;
await vite.close();
const failed = results.filter((r) => !r[2]);
console.log(`\n${results.length - failed.length}/${results.length} passed (mocked providers — no live API calls were made)`);
process.exit(failed.length ? 1 : 0);
