/**
 * مساعد وصل — prototype conversation engine (rule-based, NOT a language model).
 *
 * Slot-filling dialogue: extracts details from the customer's own words, asks ONE
 * relevant follow-up at a time, never re-asks for information already given, and
 * never invents missing values (unanswered slots are recorded as "not specified").
 * Replace with a real LLM-backed AssistantService via src/services/contracts.ts.
 */
import type { CaseSummary, Lang, Region, ServiceType } from '../../types';

type Slot =
  | 'start' | 'pattern' | 'symptom' | 'router' | 'recurring'
  | 'provider' | 'region' | 'contact' | 'contactWhen' | 'ref'
  | 'charge' | 'period' | 'location' | 'details';

type Ask = 'service' | 'timing' | 'symptom' | 'location' | 'charge' | 'details' | 'provider' | 'providerName' | 'contact' | 'contactDetail';

export const UNKNOWN = '__unknown__';

export interface EngineState {
  service?: ServiceType;
  slots: Partial<Record<Slot, string>>;
  asked: Ask[];
  lastAsked?: Ask;
  firstText?: string;
  extra: string[];
  done: boolean;
  turns: number;
}

export interface EngineContext {
  lang: Lang;
  customerName: string;
  /** services already on the customer's profile (fictional) */
  profile?: { type: ServiceType; providerId: string; providerName: string; region?: Region }[];
  providers: { id: string; name: string }[];
}

export interface EngineReply { state: EngineState; reply: string; done: boolean; captured: string[] }

export const initEngine = (): EngineState => ({ slots: {}, asked: [], extra: [], done: false, turns: 0 });

/* ----------------------------- normalisation ----------------------------- */
export function norm(t: string) {
  return t
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}
const has = (t: string, ...re: RegExp[]) => re.some((r) => r.test(t));

const DAYS: [RegExp, string, string][] = [
  [/(يوم )?الاحد|sunday/, 'يوم الأحد', 'Sunday'],
  [/(يوم )?الاثنين|monday/, 'يوم الاثنين', 'Monday'],
  [/(يوم )?الثلاثاء|tuesday/, 'يوم الثلاثاء', 'Tuesday'],
  [/(يوم )?الاربعاء|wednesday/, 'يوم الأربعاء', 'Wednesday'],
  [/(يوم )?الخميس|thursday/, 'يوم الخميس', 'Thursday'],
  [/(يوم )?الجمعه|friday/, 'يوم الجمعة', 'Friday'],
  [/(يوم )?السبت|saturday/, 'يوم السبت', 'Saturday'],
  [/امس|البارحه|yesterday/, 'أمس', 'Yesterday'],
  [/اليوم|today|this morning/, 'اليوم', 'Today'],
  [/(من|قبل) (اسبوعين)|two weeks/, 'منذ أسبوعين', 'Two weeks ago'],
  [/(من|قبل) (اسبوع)|a week|last week/, 'منذ أسبوع', 'About a week ago'],
  [/(من|قبل) (شهر)|a month/, 'منذ شهر', 'About a month ago'],
  [/(من|قبل) يومين|two days/, 'منذ يومين', 'Two days ago'],
  [/(من|قبل) (\d+|ثلاثه|ثلاث|اربعه|اربع|خمسه|خمس|سته|ست|سبعه|سبع) (ايام|يوم)|(\d+|three|four|five|six|seven) days/, '', ''],
];

const WORD_NUM: Record<string, string> = { ثلاثه: '3', ثلاث: '3', اربعه: '4', اربع: '4', خمسه: '5', خمس: '5', سته: '6', ست: '6', سبعه: '7', سبع: '7', three: '3', four: '4', five: '5', six: '6', seven: '7' };

function extractDay(t: string, lang: Lang): string | undefined {
  for (const [re, ar, en] of DAYS) {
    const m = t.match(re);
    if (m) {
      if (!ar) { const raw = m[2] || m[4]; const n = WORD_NUM[raw] ?? raw; return lang === 'ar' ? `منذ ${n} أيام` : `${n} days ago`; }
      return lang === 'ar' ? ar : en;
    }
  }
  return undefined;
}

function extractPattern(t: string, lang: Lang): string | undefined {
  const P: [RegExp, string, string][] = [
    [/المساء|مساء|المغرب|العصر|evening/, 'غالبًا في المساء', 'Mostly in the evening'],
    [/الليل|بالليل|ليلا|night/, 'غالبًا في الليل', 'Mostly at night'],
    [/الصباح|الصبح|صباحا|morning/, 'غالبًا في الصباح', 'Mostly in the morning'],
    [/الظهر|noon|afternoon/, 'غالبًا وقت الظهر', 'Mostly around noon'],
    [/طول الوقت|دايم|دائما|باستمرار|كل الوقت|all the time|constantly|always/, 'على مدار اليوم', 'Throughout the day'],
    [/اوقات مختلفه|عشوائي|بدون وقت|غير محدد|random|no specific/, 'في أوقات غير محددة', 'At no specific time'],
  ];
  for (const [re, ar, en] of P) if (re.test(t)) return lang === 'ar' ? ar : en;
  return undefined;
}

function extractService(t: string): ServiceType | undefined {
  if (has(t, /فاتوره|فواتير|رسوم|خصم|مبلغ|ريال|سداد|bill|charge|invoice|refund/)) return 'billing';
  if (has(t, /جوال|الجوال|تغطيه|مكالم|اشاره|الشبكه ضعيف|شريحه|mobile|signal|calls?|coverage|sim\b/)) return 'mobile_network';
  if (has(t, /انترنت|الانترنت|النت(?=$|[\s،,.])|واي ?فاي|راوتر|الراوتر|الياف|فايبر|wifi|wi-fi|internet|router|fiber|broadband/)) return 'home_internet';
  return undefined;
}

function extractSymptom(t: string, service?: ServiceType): string | undefined {
  if (service === 'billing') return 'billing';
  if (has(t, /يقطع ويرجع|متقطع|يفصل ويرجع|intermittent|on and off/)) return 'intermittent';
  if (has(t, /تماما|تمام|كليا|بالكامل|ما فيه نت|ما فيه شبكه|لا يوجد اتصال|لا توجد تغطيه|مافي|ينقطع نهائي|completely|no signal|no connection|totally|dead/)) return 'full_outage';
  if (has(t, /بطيء|بطء|بطي|ضعيف|ثقيل|يعلق|slow|weak|lag/)) return 'degraded';
  if (service === 'mobile_network' && has(t, /المكالمات تنقطع|تنقطع المكالم|drop/)) return 'intermittent';
  return undefined;
}

const PROVIDER_RE: [RegExp, string][] = [
  [/سحاب|sahab/, 'sahab'],
  [/ضياء|ضيا موبايل|diyaa|diya/, 'ofoq'],
  [/سري ?نت|sura/, 'madar'],
];
const REGION_RE: [RegExp, Region][] = [
  [/الرياض|رياض|riyadh/, 'riyadh'],
  [/جده|jeddah|jiddah/, 'jeddah'],
  [/الدمام|دمام|dammam/, 'dammam'],
  [/مكه|makkah|mecca/, 'makkah'],
  [/المدينه|madinah|medina/, 'madinah'],
];

// NB: \b does not work next to Arabic letters in JS regex — use an explicit terminator.
const END = '(?=$|[\\s،,.!؟?])';
const YES = new RegExp(`^\\s*(نعم|ايوه|ايوا|ايه|اي|اجل|صح|صحيح|بالضبط|اكيد|تمام|طيب|هيه|yes|yeah|yep|correct|right|sure)${END}`);
const NO = new RegExp(`^\\s*(لا|كلا|ابدا|مو|ليس|no|nope|not)${END}`);
const DONT_KNOW = /لا اعرف|ما اعرف|مدري|ما ادري|لا ادري|لا اتذكر|ما اذكر|ما اتذكر|مو متاكد|غير متاكد|don'?t know|not sure|can'?t remember|no idea/;

/* ------------------------------- extraction ------------------------------- */
function extractAll(st: EngineState, raw: string, ctx: EngineContext): string[] {
  const t = norm(raw);
  const s = st.slots;
  const captured: string[] = [];
  const set = (k: Slot, v: string | undefined) => { if (v && (!s[k] || s[k] === UNKNOWN)) { s[k] = v; captured.push(k); } };
  const { lang } = ctx;

  if (!st.service) { const sv = extractService(t); if (sv) { st.service = sv; captured.push('service'); } }

  const askedContactQ = st.lastAsked === 'contact' || st.lastAsked === 'contactDetail';
  // previous contact
  if (has(t, /تواصلت|اتصلت|كلمت|بلغت|بلغتهم|قدمت بلاغ|قدمت شكوى|رفعت|راسلت|contacted|called|reported|complained|raised a ticket/)) set('contact', 'yes');
  if (has(t, /لم اتواصل|ما تواصلت|ما اتصلت|لم اتصل|ما بلغت|لم ابلغ|haven'?t contacted|didn'?t contact|not yet/)) set('contact', 'no');
  if (st.lastAsked === 'contact' && !s.contact && !DONT_KNOW.test(t)) { if (YES.test(t)) set('contact', 'yes'); else if (NO.test(t)) set('contact', 'no'); }

  // reference number
  const ref = raw.match(/\b([A-Za-z]{2,4}-?\d{4,}|\d{5,})\b/) || norm(raw).match(/\b(\d{5,})\b/);
  if (ref && (askedContactQ || /بلاغ|رقم|ref|ticket|reference/.test(t))) set('ref', ref[1]);

  // days: route to contact date if we are talking about the previous contact
  const day = extractDay(t, lang);
  if (day) {
    if (askedContactQ || (/تواصلت|اتصلت|بلغت|contacted|called/.test(t) && s.start)) set('contactWhen', day);
    else set('start', day);
  }
  if (!s.start && has(t, /من ايام|من كم يوم|for days|for a few days/)) { /* vague — keep asking for a precise start */ }
  set('pattern', extractPattern(t, lang));
  if (has(t, /متكرر|يتكرر|كل يوم|يوميا|مره ثانيه|repeatedly|every day|keeps|recurring|ينقطع من ايام|من ايام/)) set('recurring', 'yes');

  const sym = extractSymptom(t, st.service);
  set('symptom', sym);
  if (has(t, /اعيد تشغيل|اعادة تشغيل|اطفي|اطفيه|اشغل الراوتر|restart|reboot|turn it off/)) set('router', 'yes');

  for (const [re, id] of PROVIDER_RE) if (re.test(t)) { set('provider', id); break; }
  for (const [re, id] of REGION_RE) if (re.test(t)) { set('region', id); break; }

  if (st.service === 'mobile_network') {
    if (has(t, /البيت|المنزل|home/)) set('location', lang === 'ar' ? 'في المنزل' : 'At home');
    else if (has(t, /العمل|الدوام|المكتب|work|office/)) set('location', lang === 'ar' ? 'في مقر العمل' : 'At work');
    else if (has(t, /كل مكان|كل الاماكن|everywhere/)) set('location', lang === 'ar' ? 'في كل الأماكن' : 'Everywhere');
  }
  if (st.service === 'billing') {
    const amt = raw.match(/(\d+[.,]?\d*)\s*(ريال|ر\.س|sar|riyal)/i) || norm(raw).match(/(\d+)\s*(ريال)/);
    if (amt) set('charge', lang === 'ar' ? `مبلغ ${amt[1]} ريال` : `SAR ${amt[1]}`);
    const mon = t.match(/(يناير|فبراير|مارس|ابريل|مايو|يونيو|يوليو|اغسطس|سبتمبر|اكتوبر|نوفمبر|ديسمبر|الشهر الماضي|هذا الشهر|january|february|march|april|may|june|july|august|september|october|november|december|last month|this month)/);
    if (mon) set('period', raw.match(new RegExp(mon[1].replace('ا', '[اأإآ]'), 'i'))?.[0] ?? mon[1]);
    if (st.lastAsked === 'charge' && !s.charge) set('charge', raw.trim().slice(0, 140));
  }
  if (st.lastAsked === 'details') set('details', raw.trim().slice(0, 240));

  // "I don't know" → record as not specified for whatever we just asked (never invent)
  if (DONT_KNOW.test(t) && st.lastAsked) markUnknown(st, st.lastAsked);
  return captured;
}

function markUnknown(st: EngineState, ask: Ask) {
  const s = st.slots;
  const u = (k: Slot) => { if (!s[k]) s[k] = UNKNOWN; };
  if (ask === 'timing') { u('start'); u('pattern'); }
  if (ask === 'symptom') u('symptom');
  if (ask === 'location') u('location');
  if (ask === 'charge') { u('charge'); u('period'); }
  if (ask === 'contact') u('contact');
  if (ask === 'contactDetail') { u('contactWhen'); u('ref'); }
  if (ask === 'providerName') { u('provider'); u('region'); }
  if (ask === 'details') u('details');
}

/* ------------------------------ question plan ----------------------------- */
function profileMatch(st: EngineState, ctx: EngineContext) {
  return ctx.profile?.find((p) => p.type === st.service || (st.service === 'billing' && p.type === 'home_internet'));
}

function nextAsk(st: EngineState, ctx: EngineContext): Ask | undefined {
  const s = st.slots;
  const asked = (a: Ask) => st.asked.includes(a);
  if (!st.service) return asked('service') ? undefined : 'service';
  const plan: Ask[] =
    st.service === 'home_internet' ? ['timing', 'symptom', 'contact', 'contactDetail', 'provider', 'providerName'] :
    st.service === 'mobile_network' ? ['timing', 'symptom', 'location', 'contact', 'contactDetail', 'provider', 'providerName'] :
    st.service === 'billing' ? ['charge', 'provider', 'providerName', 'contact', 'contactDetail'] :
    ['details', 'timing', 'provider', 'providerName', 'contact', 'contactDetail'];
  for (const a of plan) {
    if (asked(a)) continue;
    if (a === 'timing' && s.start) continue;
    if (a === 'symptom' && s.symptom) continue;
    if (a === 'location' && s.location) continue;
    if (a === 'charge' && s.charge) continue;
    if (a === 'details' && s.details) continue;
    if (a === 'contact' && s.contact) continue;
    if (a === 'contactDetail' && (s.contact !== 'yes' || (s.contactWhen && s.ref))) continue;
    if (a === 'provider' && (s.provider || !profileMatch(st, ctx))) continue;
    if (a === 'providerName' && s.provider && s.region) continue;
    return a;
  }
  return undefined;
}

function question(a: Ask, st: EngineState, ctx: EngineContext): string {
  const ar = ctx.lang === 'ar';
  const s = st.slots;
  switch (a) {
    case 'service':
      return ar ? 'عشان أفهم عليك صح: المشكلة في إنترنت البيت، ولا في شبكة الجوال، ولا في الفاتورة والرسوم؟'
        : 'To understand better: is this about home internet, the mobile network, or a bill/charge?';
    case 'timing':
      return st.service === 'mobile_network'
        ? (ar ? 'من متى بدأت المشكلة؟ وتصير معك في أوقات معيّنة؟' : 'When did the problem start? Does it happen at particular times?')
        : st.service === 'other'
          ? (ar ? 'تقريبًا من متى بدأت المشكلة؟' : 'Roughly when did the problem start?')
          : (ar ? 'من متى بدأ الانقطاع؟ ويصير في أوقات معيّنة؟' : 'When did the outage start? Does it happen at specific times?');
    case 'symptom':
      return st.service === 'mobile_network'
        ? (ar ? 'التغطية تروح كليًا، ولا المكالمات تفصل، ولا النت في الجوال بطيء؟' : 'Does coverage disappear completely, do calls drop, or is mobile data slow?')
        : (ar ? 'النت ينقطع كليًا، ولا يصير بطيء؟' : 'Does the internet cut out completely, or does it become slow?');
    case 'location':
      return ar ? 'وين تواجه المشكلة أكثر: في البيت، ولا في الدوام، ولا في كل مكان؟' : 'Where do you mostly face it: at home, at work, or everywhere?';
    case 'charge':
      return ar ? 'وش المبلغ أو الرسوم اللي معترض عليها؟ وفي فاتورة أي شهر؟' : 'Which charge or amount are you disputing, and on which month’s bill?';
    case 'details':
      return ar ? 'اشرح لي وش اللي يصير معك بأسلوبك، وأي خدمة متأثرة؟' : 'Please describe what happens in your own words, and which service is affected.';
    case 'provider': {
      const p = profileMatch(st, ctx)!;
      return ar
        ? `عندك خدمة مسجّلة مع ${p.providerName}. المشكلة في هذي الخدمة؟`
        : `You have a registered service with ${p.providerName}. Is the problem related to this service?`;
    }
    case 'providerName':
      return s.provider && !s.region
        ? (ar ? 'طيب، في أي مدينة تواجه المشكلة؟' : 'In which city are you facing the problem?')
        : (ar ? 'مع أي شركة اتصالات أنت؟ وفي أي مدينة؟' : 'Which service provider are you with, and in which city?');
    case 'contact':
      return ar ? 'قد بلّغت الشركة عن المشكلة قبل؟' : 'Have you already reported this problem to the company?';
    case 'contactDetail':
      return s.contactWhen
        ? (ar ? 'عندك رقم البلاغ السابق؟ إذا ما عندك قل لا، عادي.' : 'Do you have the previous ticket number? If not, just say no.')
        : (ar ? 'ذكرت إنك تواصلت مع الشركة قبل، متى كان هذا؟ وعندك رقم البلاغ؟' : 'You mentioned contacting the company before — when was that, and do you have the ticket number?');
  }
}

/** Short acknowledgement that mirrors what was understood — shows the assistant remembers. */
function ack(captured: string[], st: EngineState, ctx: EngineContext): string {
  const ar = ctx.lang === 'ar';
  const s = st.slots;
  const bits: string[] = [];
  const v = (k: Slot) => s[k] && s[k] !== UNKNOWN ? s[k] : undefined;
  if (captured.includes('start') && v('start')) bits.push(ar ? `بدأت المشكلة ${v('start')!.replace(/^منذ /, 'من ')}` : `it started ${v('start')}`);
  if (captured.includes('pattern') && v('pattern')) bits.push(ar ? `وتزيد ${v('pattern')}` : `${v('pattern')!.toLowerCase()}`);
  if (captured.includes('symptom') && v('symptom') && st.service !== 'billing') bits.push(ar ? ({ full_outage: 'الانقطاع كلي', degraded: 'الاتصال يصير بطيء', intermittent: 'الاتصال يقطع ويرجع' } as Record<string, string>)[v('symptom')!] ?? '' : ({ full_outage: 'it is a complete outage', degraded: 'the connection becomes slow', intermittent: 'it is intermittent' } as Record<string, string>)[v('symptom')!] ?? '');
  if (captured.includes('router')) bits.push(ar ? 'وتضطر تطفي الراوتر وتشغّله' : 'you have to restart the router');
  if (captured.includes('ref') && v('ref')) bits.push(ar ? `رقم البلاغ السابق ${v('ref')}` : `previous ticket ${v('ref')}`);
  if (captured.includes('contactWhen') && v('contactWhen')) bits.push(ar ? `وتواصلت مع الشركة ${v('contactWhen')}` : `you contacted them ${v('contactWhen')}`);
  const filtered = bits.filter(Boolean);
  if (!filtered.length) return '';
  return ar ? `تمام، ${filtered.join('، ')}. ` : `Understood: ${filtered.join(', ')}. `;
}

/* --------------------------------- driver --------------------------------- */
export function greeting(ctx: EngineContext) {
  return ctx.lang === 'ar'
    ? `ياهلا فيك ${ctx.customerName.split(' ')[0]}، معك مساعد وصل. وش المشكلة اللي تواجهك اليوم؟ تكلّم براحتك بدون أي مصطلحات تقنية.`
    : `Hello ${ctx.customerName.split(' ')[0]}, I’m the WASL assistant. What problem are you facing today? Describe it in your own words — no technical terms needed.`;
}

export function step(prev: EngineState, text: string, ctx: EngineContext): EngineReply {
  const st: EngineState = structuredClone(prev);
  st.turns += 1;
  const ar = ctx.lang === 'ar';
  if (!st.firstText) st.firstText = text.trim();

  if (st.done) {
    st.extra.push(text.trim());
    return { state: st, done: true, captured: ['extra'], reply: ar ? 'أضفت هذي المعلومة للملخص. تقدر تراجعه وتعتمده الحين.' : 'I added that to the summary. You can review and approve it now.' };
  }

  // answer to a profile-confirmation question
  if (st.lastAsked === 'provider') {
    const t = norm(text);
    const p = profileMatch(st, ctx);
    if (p && YES.test(t)) { st.slots.provider = p.providerId; if (!st.slots.region && p.region) st.slots.region = p.region; }
    else if (NO.test(t)) { /* ask for provider name next */ }
  }
  const captured = extractAll(st, text, ctx);
  if (st.lastAsked === 'service' && !st.service) st.service = 'other';
  if (st.lastAsked && !captured.length && !['provider'].includes(st.lastAsked)) markUnknown(st, st.lastAsked);
  if (st.lastAsked === 'timing' && st.slots.start && !st.slots.pattern) st.slots.pattern = UNKNOWN;

  const next = nextAsk(st, ctx);
  if (!next) {
    st.done = true;
    st.lastAsked = undefined;
    return {
      state: st, done: true, captured,
      reply: ack(captured, st, ctx) + (ar ? 'يعطيك العافية! بجمع هالتفاصيل في ملخص واضح، تراجعه وتعتمده قبل ما ننشئ الحالة.' : 'Thank you. I’ll put these details into a clear summary for you to review and approve before the case is created.'),
    };
  }
  st.asked.push(next);
  st.lastAsked = next;
  return { state: st, done: false, captured, reply: ack(captured, st, ctx) + question(next, st, ctx) };
}

/* ------------------------------ summary build ----------------------------- */
export function buildSummary(st: EngineState, ctx: EngineContext): CaseSummary {
  const ar = ctx.lang === 'ar';
  const s = st.slots;
  const NA = ar ? 'لم يحدده العميل' : 'Not specified by customer';
  const v = (k: Slot) => (s[k] && s[k] !== UNKNOWN ? s[k]! : undefined);
  const service = st.service ?? 'other';
  const symptom = (v('symptom') as CaseSummary['symptom']) ?? (service === 'billing' ? 'billing' : undefined);
  const recurring = v('recurring') === 'yes' || !!v('pattern');

  const titles: Record<ServiceType, string> = ar
    ? {
        home_internet: symptom === 'degraded' ? 'بطء في الإنترنت المنزلي' : recurring ? 'انقطاع متكرر في الإنترنت المنزلي' : 'انقطاع في الإنترنت المنزلي',
        mobile_network: symptom === 'full_outage' ? 'انعدام تغطية شبكة الجوال' : symptom === 'intermittent' ? 'انقطاع المكالمات على شبكة الجوال' : 'ضعف خدمة شبكة الجوال',
        billing: 'اعتراض على رسوم في الفاتورة',
        other: 'مشكلة في خدمة اتصالات',
        enterprise: 'عطل في اتصال مؤسسة أو جهة',
      }
    : {
        home_internet: symptom === 'degraded' ? 'Slow home internet' : recurring ? 'Recurring home internet outage' : 'Home internet outage',
        mobile_network: symptom === 'full_outage' ? 'No mobile coverage' : symptom === 'intermittent' ? 'Dropped calls on mobile network' : 'Degraded mobile service',
        billing: 'Disputed charge on bill',
        other: 'Telecom service issue',
        enterprise: 'Organization connectivity fault',
      };

  const symptomTxt = symptom && symptom !== 'billing'
    ? (ar ? { full_outage: 'انقطاع تام', degraded: 'بطء في الاتصال', intermittent: 'انقطاع متقطع', other: '' }[symptom] : { full_outage: 'complete outage', degraded: 'slow connection', intermittent: 'intermittent', other: '' }[symptom])
    : undefined;
  const impactParts = [symptomTxt, v('router') && (ar ? 'يضطر العميل لإعادة تشغيل الراوتر' : 'customer must restart the router'), v('location'), v('charge')].filter(Boolean);

  const contact = v('contact') === 'yes'
    ? (ar ? `تواصل مع مقدم الخدمة${v('contactWhen') ? ` ${v('contactWhen')}` : ''} دون حل` : `Contacted the provider${v('contactWhen') ? ` (${v('contactWhen')})` : ''} without resolution`)
    : v('contact') === 'no' ? (ar ? 'لم يسبق التواصل مع مقدم الخدمة' : 'Has not contacted the provider yet') : NA;

  const additional = [
    v('period') && (ar ? `الفاتورة: ${v('period')}` : `Bill: ${v('period')}`),
    v('details'),
    ...st.extra,
  ].filter(Boolean).join(' — ');

  return {
    title: titles[service],
    description: st.firstText ?? '',
    service,
    providerId: v('provider'),
    startTime: v('start') ?? NA,
    frequency: v('pattern') ? (recurring && ar ? `متكرر — ${v('pattern')}` : recurring ? `Recurring — ${v('pattern')}` : v('pattern')!) : recurring ? (ar ? 'متكرر' : 'Recurring') : NA,
    impact: impactParts.length ? impactParts.join(ar ? '، ' : ', ') : NA,
    symptom,
    previousContact: contact,
    previousRef: v('ref'),
    additional: additional || (ar ? 'لا توجد' : 'None'),
    region: v('region') as Region | undefined,
  };
}

/** progress stage for the 4-step indicator shown in the chat (presentation slide 6) */
export function stage(st: EngineState): 0 | 1 | 2 | 3 {
  if (st.done) return 3;
  if (st.turns === 0) return 0;
  if (st.asked.length <= 1) return 1;
  return 2;
}
