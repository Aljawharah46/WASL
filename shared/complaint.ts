/**
 * Shared complaint model — ONE definition used by the browser (written + voice channels)
 * and by the server-side Gemini endpoint. The channel never changes these rules.
 *
 * The LLM proposes field values; this module validates them and the APPLICATION
 * decides whether enough information has been collected (`missingFields`).
 * Field names map 1:1 onto the existing `CaseSummary` (src/types) via `toCaseSummary`.
 */
import type { CaseSummary, Region, ServiceType } from '../src/types/index.js';

export type Lang = 'ar' | 'en';
export const UNKNOWN = 'unknown';
export const NONE = 'none';

export const SERVICE_IDS = ['home_internet', 'mobile_network', 'billing', 'other'] as const;
export const SYMPTOM_IDS = ['full_outage', 'intermittent', 'degraded', 'billing', 'other'] as const;
export const REGION_IDS = ['riyadh', 'jeddah', 'dammam', 'makkah', 'madinah', 'other'] as const;
export type Symptom = (typeof SYMPTOM_IDS)[number];

/** Customer-facing providers in the (fictional) WASL organization directory — mirrors src/data/orgs.ts. */
export const PROVIDER_DIRECTORY = [
  { id: 'sahab', ar: 'سحاب للاتصالات', en: 'Sahab Telecom', aliases: ['سحاب', 'sahab'] },
  { id: 'ofoq', ar: 'ضياء موبايل', en: 'Diyaa Mobile', aliases: ['ضياء', 'ضيا', 'diyaa', 'diya'] },
  { id: 'madar', ar: 'سُرى نت', en: 'Sura Net', aliases: ['سُرى نت', 'سرى نت', 'sura'] },
] as const;
export const PROVIDER_IDS = PROVIDER_DIRECTORY.map((p) => p.id);
export type ProviderId = (typeof PROVIDER_DIRECTORY)[number]['id'];

/** Structured complaint collected during the conversation. `null` = not yet answered; 'unknown' = customer doesn't know. */
export interface AiComplaint {
  title: string | null;
  service: ServiceType | null;
  symptom: Symptom | typeof UNKNOWN | null;
  providerId: ProviderId | typeof UNKNOWN | null;
  /** provider name the customer said that is NOT in the directory (never mapped to an org) */
  providerMention: string | null;
  region: Region | typeof UNKNOWN | null;
  startTime: string | null;
  frequency: string | null;
  impact: string | null;
  previousContact: 'yes' | 'no' | typeof UNKNOWN | null;
  previousContactWhen: string | null;
  /** previous complaint/ticket number, 'none' or 'unknown' */
  previousRef: string | null;
  details: string | null;
}

export const emptyComplaint = (): AiComplaint => ({
  title: null, service: null, symptom: null, providerId: null, providerMention: null, region: null,
  startTime: null, frequency: null, impact: null, previousContact: null, previousContactWhen: null, previousRef: null, details: null,
});

export type RequiredField = 'service' | 'symptom' | 'impact' | 'details' | 'startTime' | 'providerId' | 'region' | 'previousContact' | 'previousRef';

/**
 * The application's completion criteria (identical for text and voice).
 * A field is satisfied when answered OR explicitly unknown — the customer is never forced to invent.
 */
export function missingFields(c: AiComplaint): RequiredField[] {
  const m: RequiredField[] = [];
  if (!c.service) return ['service'];
  if ((c.service === 'home_internet' || c.service === 'mobile_network') && !c.symptom) m.push('symptom');
  if (c.service === 'billing' && !c.impact && !c.details) m.push('impact');
  if (c.service === 'other' && !c.details) m.push('details');
  if (!c.startTime) m.push('startTime');
  if (!c.providerId) m.push('providerId');
  if (!c.region && c.service !== 'billing') m.push('region');
  if (!c.previousContact) m.push('previousContact');
  if (c.previousContact === 'yes' && !c.previousRef) m.push('previousRef');
  return m;
}

/* ------------------------------------------------------------- validation */
const str = (v: unknown, max = 200): string | null => {
  if (typeof v !== 'string') return null;
  const s = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return s ? s.slice(0, max) : null;
};
const oneOf = <T extends string>(v: unknown, allowed: readonly T[]): T | null => (typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : null);
const digitsOf = (s: string) => s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[^0-9a-z]/gi, '').toLowerCase();

/**
 * Validate a model-proposed complaint against the previous one.
 * Invalid enum values are ignored (previous value kept). A previous-complaint number is accepted
 * only if it actually appears in something the customer wrote/said — the model can't invent one.
 */
export function sanitizeComplaint(raw: unknown, prev: AiComplaint, customerTexts: string[]): AiComplaint {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const keep = <K extends keyof AiComplaint>(k: K, v: AiComplaint[K] | null | undefined): AiComplaint[K] => (v === undefined || v === null ? prev[k] : v);
  const out: AiComplaint = {
    title: keep('title', str(r.title, 90)),
    service: keep('service', oneOf(r.service, SERVICE_IDS)),
    symptom: keep('symptom', oneOf(r.symptom, [...SYMPTOM_IDS, UNKNOWN] as const)),
    providerId: keep('providerId', oneOf(r.providerId, [...PROVIDER_IDS, UNKNOWN] as const)),
    providerMention: keep('providerMention', str(r.providerMention, 60)),
    region: keep('region', oneOf(r.region, [...REGION_IDS, UNKNOWN] as const)),
    startTime: keep('startTime', str(r.startTime, 80)),
    frequency: keep('frequency', str(r.frequency, 120)),
    impact: keep('impact', str(r.impact, 160)),
    previousContact: keep('previousContact', oneOf(r.previousContact, ['yes', 'no', UNKNOWN] as const)),
    previousContactWhen: keep('previousContactWhen', str(r.previousContactWhen, 80)),
    previousRef: prev.previousRef,
    details: keep('details', str(r.details, 400)),
  };
  const ref = str(r.previousRef, 40);
  if (ref === NONE || ref === UNKNOWN) out.previousRef = ref;
  else if (ref) {
    const d = digitsOf(ref);
    if (d.length >= 3 && customerTexts.some((t) => digitsOf(t).includes(d))) out.previousRef = ref;
  }
  if (out.previousContact === 'no') { out.previousRef = out.previousRef && out.previousRef !== NONE && out.previousRef !== UNKNOWN ? out.previousRef : NONE; }
  if (out.providerId && out.providerId !== UNKNOWN) out.providerMention = null;
  return out;
}

/* --------------------------------------------- deterministic follow-ups */
/** Used when the model's reply doesn't contain a question but information is still missing (and in tests). */
export function questionFor(f: RequiredField, lang: Lang): string {
  const Q: Record<RequiredField, [string, string]> = {
    service: ['المشكلة في إنترنت البيت، ولا في شبكة الجوال، ولا في الفاتورة والرسوم؟', 'Is this about home internet, the mobile network, or a bill/charge?'],
    symptom: ['الخدمة تنقطع كليًا، ولا تقطع وترجع، ولا تصير بطيئة؟', 'Does the service cut out completely, come and go, or become slow?'],
    impact: ['وش المبلغ أو الرسوم اللي معترض عليها؟', 'Which charge or amount are you disputing?'],
    details: ['وضّح لي وش اللي يصير معك بالضبط؟', 'Could you describe exactly what happens?'],
    startTime: ['من متى بدأت المشكلة؟', 'When did the problem start?'],
    providerId: ['من هو مقدم الخدمة عندك؟', 'Who is your service provider?'],
    region: ['في أي مدينة تواجه المشكلة؟', 'In which city are you facing the problem?'],
    previousContact: ['سبق تواصلت مع مقدم الخدمة بخصوصها؟', 'Have you already contacted the provider about it?'],
    previousRef: ['هل عندك رقم البلاغ السابق؟ إذا ما عندك قل لا، عادي.', 'Do you have the previous complaint number? If not, just say no.'],
  };
  return Q[f][lang === 'ar' ? 0 : 1];
}

/* ------------------------------------------------------ CaseSummary build */
const TITLES: Record<ServiceType, Record<Lang, string>> = {
  home_internet: { ar: 'مشكلة في الإنترنت المنزلي', en: 'Home internet problem' },
  mobile_network: { ar: 'مشكلة في شبكة الجوال', en: 'Mobile network problem' },
  billing: { ar: 'اعتراض على رسوم في الفاتورة', en: 'Disputed charge on bill' },
  other: { ar: 'مشكلة في خدمة اتصالات', en: 'Telecom service issue' },
  enterprise: { ar: 'عطل في اتصال مؤسسة أو جهة', en: 'Organization connectivity fault' },
};

/** Same structured output for both channels: AiComplaint → existing CaseSummary. */
export function toCaseSummary(c: AiComplaint, firstText: string, lang: Lang, extra: string[] = []): CaseSummary {
  const ar = lang === 'ar';
  const NA = ar ? 'لم يحدده العميل' : 'Not specified by customer';
  const known = (v: string | null) => (v && v !== UNKNOWN && v !== NONE ? v : undefined);
  const service: ServiceType = c.service ?? 'other';
  const contact = c.previousContact === 'yes'
    ? (ar ? `تواصل مع مقدم الخدمة${known(c.previousContactWhen) ? ` (${c.previousContactWhen})` : ''} دون حل` : `Contacted the provider${known(c.previousContactWhen) ? ` (${c.previousContactWhen})` : ''} without resolution`)
    : c.previousContact === 'no' ? (ar ? 'لم يسبق التواصل مع مقدم الخدمة' : 'Has not contacted the provider yet') : NA;
  const additional = [
    known(c.details),
    c.providerMention && (ar ? `ذكر العميل مقدم خدمة غير مدرج في الدليل: «${c.providerMention}»` : `Customer mentioned a provider not in the directory: “${c.providerMention}”`),
    ...extra,
  ].filter(Boolean).join(' — ');
  return {
    title: known(c.title) ?? TITLES[service][lang],
    description: firstText,
    service,
    providerId: c.providerId && c.providerId !== UNKNOWN ? c.providerId : undefined,
    startTime: known(c.startTime) ?? NA,
    frequency: known(c.frequency) ?? NA,
    impact: known(c.impact) ?? NA,
    symptom: c.symptom && c.symptom !== UNKNOWN ? c.symptom : service === 'billing' ? 'billing' : undefined,
    previousContact: contact,
    previousRef: known(c.previousRef),
    additional: additional || (ar ? 'لا توجد' : 'None'),
    region: c.region && c.region !== UNKNOWN ? c.region : undefined,
  };
}

/* ------------------------------------------------------- wire contract */
export interface AssistantTurnRequest {
  lang: Lang;
  /** recent conversation, oldest first (customer + assistant) */
  history: { role: 'customer' | 'assistant'; text: string }[];
  complaint: AiComplaint;
  /** services on the customer's (fictional) profile — no name or identity data */
  profile: { service: ServiceType; providerId: string }[];
}
export interface AssistantTurnResponse { reply: string; complaint: AiComplaint; offTopic: boolean }

export const LIMITS = {
  maxHistory: 24,
  maxMessageChars: 600,
  maxRequestBytes: 32_000,
  maxAudioBytes: 2_000_000,
  maxRecordMs: 30_000,
  maxTtsChars: 600,
  maxCustomerTurns: 14,
} as const;
