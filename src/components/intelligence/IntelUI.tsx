/**
 * Shared WASL Intelligence UI. Everything shown here comes from the engine result — these components
 * only format it. Rule points are never shown as percentages or probabilities.
 */
import { useState, type ReactNode } from 'react';
import { AlertTriangle, CloudOff, CloudSun, Database, FlaskConical, History, Info, Lock, Sparkles, Wifi } from 'lucide-react';
import { usePrefs } from '../../app/providers';
import { Badge, Button, Card, Tabs } from '../ui';
import { cn, fmtDateTime, fmtRelative } from '../../lib/utils';
import { GOV_SERVICES } from '../../lib/labels';
import { orgName } from '../../services/mock/caseOps';
import { hazardWindows, HAZARD_RULES, type Hazard, type HazardWindow } from '../../services/intelligence/weather';
import { LEVEL_NAME } from '../../services/intelligence/levels';
import { LEVEL_RANK } from '../../services/intelligence/stats';
import type { RiskAssessment, RiskKind, RiskLevel } from '../../services/intelligence/types';
import type { WeatherHour, WeatherSnapshot } from '../../services/intelligence/weatherData';
import type { AppState, GovEntity, GovSite, L } from '../../types';
import { useUrlParam } from '../../demo/useUrlParam';

/* ------------------------------------------------------------ levels */
const LEVEL_STYLE: Record<Exclude<RiskLevel, 'low'>, { tone: 'info' | 'high' | 'critical'; color: string }> = {
  watch: { tone: 'info', color: 'var(--color-info)' },
  elevated: { tone: 'high', color: 'var(--color-high)' },
  high: { tone: 'critical', color: 'var(--color-critical)' },
};
/** Display names come from the one shared list (services/intelligence/levels.ts). */
export const LEVEL = Object.fromEntries((Object.keys(LEVEL_STYLE) as (keyof typeof LEVEL_STYLE)[]).map((k) => [k, { ...LEVEL_NAME[k], ...LEVEL_STYLE[k] }])) as
  Record<Exclude<RiskLevel, 'low'>, { ar: string; en: string; tone: 'info' | 'high' | 'critical'; color: string }>;
export const KIND: Record<RiskKind, L> = {
  escalation: { ar: 'توسّع حادثة', en: 'Incident escalation' },
  sla: { ar: 'تجاوز مهلة', en: 'Deadline breach' },
  institutional: { ar: 'مخاطر تشغيلية', en: 'Operational risk' },
  weather: { ar: 'مخاطر طقس', en: 'Weather risk' },
};

export function LevelBadge({ level, className }: { level: RiskLevel; className?: string }) {
  const { t } = usePrefs();
  if (level === 'low') return <Badge tone="neutral" className={className}><span className="sr-only">{t('مستوى المخاطر: ', 'Risk level: ')}</span>{t(LEVEL_NAME.low.ar, LEVEL_NAME.low.en)}</Badge>;
  const x = LEVEL[level];
  return (
    <Badge tone={x.tone} className={className}>
      <span aria-hidden className="size-1.5 rounded-full" style={{ background: x.color }} />
      <span className="sr-only">{t('مستوى المخاطر: ', 'Risk level: ')}</span>{t(x.ar, x.en)}
    </Badge>
  );
}

/** Strongest first: level, then factor points. */
export const byStrength = (a: RiskAssessment, b: RiskAssessment) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level] || b.points - a.points;

/** A left-to-right fragment (IDs, numbers with units, ranges) isolated inside right-to-left text. */
export function Ltr({ children, className }: { children: ReactNode; className?: string }) {
  return <bdi dir="ltr" className={cn('num', className)}>{children}</bdi>;
}

/** Arabic counted nouns: 1 → "تقييم واحد", 2 → "تقييمان", 3–10 → "3 تقييمات", 11+ → "11 تقييمًا". */
export interface Counted { ar: { zero?: string; one: string; two: string; few: string; many: string }; en: [string, string] }
export const NOUNS = {
  assessment: { ar: { zero: 'لا توجد تقييمات', one: 'تقييم واحد', two: 'تقييمان', few: 'تقييمات', many: 'تقييمًا' }, en: ['assessment', 'assessments'] },
  site: { ar: { zero: 'لا توجد مواقع', one: 'موقع واحد', two: 'موقعان', few: 'مواقع', many: 'موقعًا' }, en: ['site', 'sites'] },
  openCase: { ar: { zero: 'لا توجد حالات مفتوحة', one: 'حالة مفتوحة واحدة', two: 'حالتان مفتوحتان', few: 'حالات مفتوحة', many: 'حالة مفتوحة' }, en: ['open case', 'open cases'] },
  hour: { ar: { zero: 'أقل من ساعة', one: 'ساعة واحدة', two: 'ساعتان', few: 'ساعات', many: 'ساعة' }, en: ['hour', 'hours'] },
  risk: { ar: { zero: 'لا توجد مخاطر', one: 'خطر واحد', two: 'خطران', few: 'مخاطر', many: 'خطرًا' }, en: ['risk', 'risks'] },
} satisfies Record<string, Counted>;
export function countText(n: number, w: Counted, lang: 'ar' | 'en') {
  if (lang === 'en') return `${n} ${n === 1 ? w.en[0] : w.en[1]}`;
  if (n === 0) return w.ar.zero ?? `0 ${w.ar.few}`;
  if (n === 1) return w.ar.one;
  if (n === 2) return w.ar.two;
  return `${n} ${n <= 10 ? w.ar.few : w.ar.many}`;
}

/** "7 of 11 factor points" — explicitly not a probability. */
export function Points({ f }: { f: Pick<RiskAssessment, 'points' | 'maxPoints'> }) {
  const { t } = usePrefs();
  return <span className="num text-xs text-ink-muted">{t(`${f.points} من ${f.maxPoints} نقاط عوامل`, `${f.points} of ${f.maxPoints} factor points`)}</span>;
}

/* ------------------------------------------------------ data indicators */
/** A copy the server re-used within its 30-min refresh is current data → neutral "last update". */
export const weatherIsFresh = (w?: WeatherSnapshot) => !!w && (w.source === 'live' || (w.source === 'cached' && w.reason === 'fresh_cache'));

export function WeatherIndicator({ weather, loading }: { weather?: WeatherSnapshot; loading?: boolean }) {
  const { t, prefs } = usePrefs();
  if (loading && !weather) return <Badge tone="neutral" icon={<CloudSun className="size-3.5" aria-hidden />}>{t('جارٍ تحميل الطقس…', 'Loading weather…')}</Badge>;
  const src = weather?.source ?? 'unavailable';
  const ago = weather?.fetchedAt ? fmtRelative(weather.fetchedAt, prefs.lang) : '';
  const m = src === 'live' ? { tone: 'success' as const, icon: <Wifi className="size-3.5" aria-hidden />, text: t(`طقس مباشر · Open-Meteo · ${ago}`, `Live weather · Open-Meteo · ${ago}`) }
    : src === 'cached' && weatherIsFresh(weather) ? { tone: 'neutral' as const, icon: <History className="size-3.5" aria-hidden />, text: t(`آخر تحديث للطقس ${ago} · Open-Meteo`, `Weather last updated ${ago} · Open-Meteo`) }
    : src === 'cached' ? { tone: 'high' as const, icon: <AlertTriangle className="size-3.5" aria-hidden />, text: t(`تعذّر تحديث الطقس — نسخة سابقة ${ago}`, `Weather could not refresh — earlier copy from ${ago}`) }
    : src === 'simulated' ? { tone: 'navy' as const, icon: <FlaskConical className="size-3.5" aria-hidden />, text: t('طقس محاكى للعرض — ليس توقعًا حقيقيًا', 'Simulated weather — not a real forecast') }
    : { tone: 'high' as const, icon: <CloudOff className="size-3.5" aria-hidden />, text: t('الطقس غير متاح حاليًا', 'Weather unavailable') };
  return <Badge tone={m.tone} icon={m.icon} className="max-w-full whitespace-normal">{m.text}</Badge>;
}

export function SyntheticTag({ children }: { children?: ReactNode }) {
  const { t } = usePrefs();
  return <Badge tone="neutral" className="border-dashed" icon={<Database className="size-3.5" aria-hidden />}>{children ?? t('بيانات بنية تحتية افتراضية', 'Fictional infrastructure data')}</Badge>;
}

/** Forecast vs detected: shown above every list of forecasts. */
export function ForecastNote({ className }: { className?: string }) {
  const { t } = usePrefs();
  return (
    <p className={cn('flex items-start gap-2 text-sm text-ink-muted', className)}>
      <Info className="mt-0.5 size-4 shrink-0 text-info" aria-hidden />
      {t('تقييمات تجريبية قاعدية قابلة للتفسير لما قد يحدث — ليست أعطالًا مكتشفة ولا تنبؤات مُتحقَّقًا منها، والمستوى مؤشر من نقاط عوامل وليس احتمالًا.',
        'Experimental, rule-based, explainable assessments of what may happen — not detected outages or validated predictions. Levels come from factor points, not probabilities.')}
    </p>
  );
}

export const SOURCE_LABEL: Record<string, L> = {
  demo_cases: { ar: 'حالات العرض', en: 'Demo cases' }, demo_signals: { ar: 'بلاغات العرض', en: 'Demo reports' },
  synthetic_history: { ar: 'سجل تاريخي افتراضي', en: 'Fictional history' }, synthetic_baselines: { ar: 'مدد مراحل افتراضية', en: 'Fictional stage durations' },
  provider_mapping: { ar: 'ربط مزودين مؤكد', en: 'Confirmed provider link' }, synthetic_exposure: { ar: 'بيانات بنية تحتية افتراضية', en: 'Fictional infrastructure data' },
  demo_contracts: { ar: 'عقود العرض', en: 'Demo contracts' }, cost_assumptions: { ar: 'افتراضات تكلفة توضيحية', en: 'Illustrative cost assumptions' },
  live_weather: { ar: 'طقس مباشر (Open-Meteo)', en: 'Live weather (Open-Meteo)' }, simulated_weather: { ar: 'طقس محاكى', en: 'Simulated weather' },
};

/* ------------------------------------------------------------ risk item */
export function windowText(w: { from: string; to: string }, lang: 'ar' | 'en') {
  return `${fmtDateTime(w.from, lang)} — ${fmtDateTime(w.to, lang)}`;
}

/** One forecast: level, title, window; expands to factors, scope, recommendations, sources, limitations. */
export function RiskItem({ f, s, audience = 'institution', footer, open, providerId }: { f: RiskAssessment; s: AppState; audience?: 'institution' | 'provider' | 'oversight'; footer?: ReactNode; open?: boolean; /** provider view: only this provider's own contracted services */ providerId?: string }) {
  const { t, l, prefs } = usePrefs();
  const entity = (s.gov ?? []).find((e) => f.affected.entityIds.includes(e.id));
  const svc = entity?.sites.flatMap((x) => x.services.map((v) => ({ v, site: x }))).filter((x) => f.affected.serviceIds.includes(x.v.id) && (!providerId || x.v.providerId === providerId)) ?? [];
  const actions = audience === 'provider' ? (f.providerActions ?? f.actions) : f.actions;
  return (
    <details className="group rounded-xl border border-line bg-surface open:shadow-sm" open={open}>
      <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 hover:bg-sky-50 [&::-webkit-details-marker]:hidden">
        <LevelBadge level={f.level} />
        <span className="min-w-0 flex-1 font-bold text-navy">{l(f.title)}</span>
        <span className="text-xs text-ink-muted">{l(KIND[f.kind])} · <span className="num">{windowText(f.window, prefs.lang)}</span></span>
      </summary>
      <div className="space-y-4 border-t border-line px-4 py-4 text-sm">
        <div>
          <p className="mb-1.5 flex flex-wrap items-center justify-between gap-2 font-bold text-navy">{t('لماذا هذا المستوى؟', 'Why this level?')}<Points f={f} /></p>
          <ul className="space-y-1">
            {f.factors.map((x) => (
              <li key={x.id} className="flex items-start gap-2">
                <span className={cn('num mt-0.5 w-8 shrink-0 rounded text-center text-xs font-bold', x.points > 0 ? 'bg-sky-50 text-navy' : x.points < 0 ? 'bg-success-bg text-success' : 'bg-canvas text-ink-muted')} dir="ltr">
                  {x.points > 0 ? `+${x.points}` : x.points}
                </span>
                <span>{l(x.label)} <span className="text-xs text-ink-muted">· {l(SOURCE_LABEL[x.source])}</span></span>
              </li>
            ))}
          </ul>
        </div>
        {(svc.length > 0 || f.affected.regions.length > 0 || f.affected.caseIds.length > 0) && (
          <div>
            <p className="mb-1.5 font-bold text-navy">{t('النطاق المحتمل التأثر', 'Potentially affected')}</p>
            {svc.length > 0 && (
              <ul className="space-y-1">
                {svc.map(({ v, site }) => (
                  <li key={v.id}>{l(site.name)} — {l(GOV_SERVICES[v.kind])} · {l(orgName(s, v.providerId))} · <span className="text-ink-muted">{t('العقد', 'Contract')} </span><span className="num" dir="ltr">{v.contractId}</span></li>
                ))}
              </ul>
            )}
            {!svc.length && f.affected.caseIds.length > 0 && <p>{t('الحالات: ', 'Cases: ')}<span className="num" dir="ltr">{f.affected.caseIds.join(', ')}</span></p>}
          </div>
        )}
        {actions.length > 0 && (
          <div>
            <p className="mb-1.5 font-bold text-navy">{t('توصيات وقائية', 'Preventive recommendations')}</p>
            <ul className="list-disc space-y-1 ps-5">{actions.map((a, i) => <li key={i}>{l(a)}</li>)}</ul>
          </div>
        )}
        <div className="rounded-lg bg-canvas px-3 py-2.5 text-xs text-ink-muted">
          <p><span className="font-semibold">{t('المصادر: ', 'Sources: ')}</span>{f.sources.map((x) => l(SOURCE_LABEL[x])).join(' · ')}</p>
          <ul className="mt-1 list-disc space-y-0.5 ps-4">{f.limitations.map((x, i) => <li key={i}>{l(x)}</li>)}</ul>
        </div>
        {footer}
      </div>
    </details>
  );
}

/* ------------------------------------------------------ plan / preview */
const FEATURE_TEXT: L[] = [
  { ar: 'توقع توسّع الحوادث المشتركة قبل حدوثه', en: 'Forecast shared-incident escalation before it happens' },
  { ar: 'توقع تجاوز المهل حسب مرحلة كل حالة', en: 'Forecast deadline breaches from each case’s current stage' },
  { ar: 'مخاطر الطقس على المواقع والخدمات المتعاقد عليها', en: 'Weather risk to sites and contracted services' },
  { ar: 'مخاطر تشغيلية لكل موقع وجاهزية الاحتياطي', en: 'Site operational risk and backup readiness' },
  { ar: 'سيناريوهات الأثر الاقتصادي بافتراضات قابلة للتعديل', en: 'Economic impact scenarios with editable assumptions' },
  { ar: 'توصيات وقائية وطلبات تحقق مع المزودين', en: 'Preventive recommendations and verification requests with providers' },
];

export function SimulatedPlanNote() {
  const { t } = usePrefs();
  return (
    <p className="flex items-start gap-2 rounded-lg border border-dashed border-line-strong bg-canvas px-3 py-2 text-xs text-ink-muted">
      <FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden />
      {t('تفعيل الاشتراك هنا محاكاة للعرض فقط: لا دفع ولا فوترة ولا أسعار نهائية.', 'Subscription activation here is a demo simulation only: no payment, billing or final pricing.')}
    </p>
  );
}

/** Non-subscribed organizations: a preview of what Intelligence adds, and the simulated activation. */
export function PremiumPreview({ onActivate, canActivate, busy }: { onActivate: () => void; canActivate: boolean; busy?: boolean }) {
  const { t, l } = usePrefs();
  return (
    <Card className="overflow-hidden">
      <div className="grid gap-6 p-5 md:grid-cols-[3fr_2fr] md:p-6">
        <div>
          <p className="eyebrow mb-1 flex items-center gap-1.5"><Sparkles className="size-4" aria-hidden />{t('ميزة اشتراك', 'Subscription feature')}</p>
          <h2 className="text-xl font-bold text-navy">{t('وصل إنتليجنس — الرصد الاستباقي', 'WASL Intelligence — proactive monitoring')}</h2>
          <p className="mt-1.5 text-ink-muted">{t('تقييمات قابلة للتفسير لما قد يحدث خلال الساعات القادمة، مع توصيات وقائية — مبنية على بياناتك الحالية في وصل.', 'Explainable assessments of what may happen in the coming hours, with preventive recommendations — built on your existing WASL data.')}</p>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {FEATURE_TEXT.map((x, i) => (
              <li key={i} className="flex items-start gap-2 text-sm"><Lock className="mt-0.5 size-4 shrink-0 text-teal-600" aria-hidden />{l(x)}</li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col justify-between gap-4 rounded-xl bg-sky-50 p-4">
          <div className="space-y-2 text-sm">
            <p className="font-bold text-navy">{t('وصل الأساسي مجاني ويبقى متاحًا', 'WASL Core is free and stays available')}</p>
            <p className="text-ink-muted">{t('إدارة الحالات والمساعد الذكي وجواز الحالة والتوجيه والتعاون ومتابعة المهل والأعطال المكتشفة وتنبيهات السلامة — دون أي قيود.', 'Case management, the smart assistant, Case Passport, routing, collaboration, deadline monitoring, detected incidents and safety alerts — with no restrictions.')}</p>
          </div>
          <div className="space-y-2">
            {canActivate
              ? <Button variant="secondary" className="w-full" onClick={onActivate} loading={busy} icon={<Sparkles className="size-5" aria-hidden />}>{t('تفعيل اشتراك تجريبي', 'Activate demo subscription')}</Button>
              : <p className="text-sm text-ink-muted">{t('يفعّل الاشتراك حساب الجهة.', 'The organization’s account activates the subscription.')}</p>}
            <SimulatedPlanNote />
          </div>
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------- weather timeline */
const HOUR = 3_600_000;
const locFor = (w: WeatherSnapshot | undefined, site: GovSite) => w?.locations.find((x) => Math.abs(x.lat - site.geo.lat) < 0.01 && Math.abs(x.lng - site.geo.lng) < 0.01);
const SEV: Record<HazardWindow['severity'], L> = { moderate: { ar: 'متوسطة', en: 'Moderate' }, severe: { ar: 'شديدة', en: 'Severe' } };
/** Weather severity uses the amber "warning" token in two strengths — never the red used for outages. */
const SEV_STYLE: Record<HazardWindow['severity'], React.CSSProperties> = {
  moderate: { background: 'var(--color-high-bg)', borderColor: 'var(--color-high)', color: 'var(--color-high)' },
  severe: { background: 'var(--color-high)', borderColor: 'var(--color-high)', color: '#fff' },
};

/** Severity of every hour inside a hazard window (bridged one-hour gaps are null). Display only — same rule as the engine. */
function hourSeverity(hours: WeatherHour[], w: HazardWindow) {
  const a = new Date(w.from).getTime(), b = new Date(w.to).getTime();
  return hours.filter((h) => { const tm = new Date(h.t).getTime(); return tm >= a && tm < b; })
    .map((h) => HAZARD_RULES[w.hazard].test(h)?.sev ?? null);
}

/** One hard-stop gradient (runs of equal severity merged) — no seams between hours. Runs from the timeline start (right in Arabic). */
function severityGradient(sev: (HazardWindow['severity'] | null)[], rtl: boolean) {
  if (!sev.length) return 'var(--color-high-bg)';
  const col = (x: HazardWindow['severity'] | null) => (x ? String(SEV_STYLE[x].background) : 'var(--color-surface)');
  const stops: string[] = [];
  let i = 0;
  while (i < sev.length) {
    let j = i; while (j + 1 < sev.length && sev[j + 1] === sev[i]) j++;
    stops.push(`${col(sev[i])} ${(i / sev.length) * 100}% ${((j + 1) / sev.length) * 100}%`);
    i = j + 1;
  }
  return `linear-gradient(${rtl ? 'to left' : 'to right'}, ${stops.join(', ')})`;
}

/**
 * Weather hazard windows per site, from the engine's hazard detector, over 24 / 48 / 72 h of the same
 * forecast. Each hazard gets its own lane and every window can be opened for its details. Bars show
 * WEATHER severity; the telecom risk level for the site is shown separately, from the engine.
 */
export function HazardTimeline({ entity, weather, now, risks }: { entity: GovEntity; weather?: WeatherSnapshot; now: number; /** weather assessments, for the per-site risk level */ risks: RiskAssessment[] }) {
  const { t, l, prefs } = usePrefs();
  const [range, setRange] = useUrlParam('range', ['24', '48', '72'] as const, '72'); // deep-linkable: ?range=24
  const [sel, setSel] = useState<{ siteId: string; i: number } | null>(null);
  if (!weather || weather.source === 'unavailable') return <p className="text-sm text-ink-muted">{t('لا تتوفر بيانات طقس لعرض الجدول الزمني.', 'No weather data available for the timeline.')}</p>;
  const hrs = Number(range), span = hrs * HOUR, start = Math.floor(now / HOUR) * HOUR;
  const rows = entity.sites.map((site) => {
    const loc = locFor(weather, site);
    const windows = loc ? hazardWindows(loc.hours, now, hrs) : [];
    const lanes = [...new Set(windows.map((w) => w.hazard))];
    const risk = risks.filter((f) => f.kind === 'weather' && f.affected.siteIds.includes(site.id) && new Date(f.window.from).getTime() < start + span).sort(byStrength)[0];
    return { site, windows, lanes, risk, hasData: !!loc?.hours.length, hours: loc?.hours ?? [] };
  });
  const pos = (iso: string) => Math.min(100, Math.max(0, ((new Date(iso).getTime() - start) / span) * 100));
  const ticks = Array.from({ length: hrs / (hrs === 24 ? 6 : 12) + 1 }, (_, k) => k * (hrs === 24 ? 6 : 12));
  const cur = sel ? rows.find((r) => r.site.id === sel.siteId)?.windows[sel.i] : undefined;
  const curSite = sel ? rows.find((r) => r.site.id === sel.siteId) : undefined;
  const any = rows.some((r) => r.windows.length);
  const when = (w: HazardWindow) => `${fmtDateTime(w.from, prefs.lang)} – ${fmtDateTime(w.to, prefs.lang)}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-muted">{t('اختر فترة لعرض تفاصيلها.', 'Choose a period to see its details.')}</p>
        <Tabs label={t('مدى العرض', 'Time range')} value={range} onChange={(v) => { setRange(v); setSel(null); }}
          items={(['24', '48', '72'] as const).map((h) => ({ id: h, label: <span className="num">{t(`${h} ساعة`, `${h} h`)}</span> }))} />
      </div>
      <div className="grid grid-cols-[6.5rem_1fr] gap-x-3 sm:grid-cols-[9.5rem_1fr]">
        <span aria-hidden />
        <div className="relative mb-1 h-4 text-[11px] text-ink-muted" aria-hidden>
          {ticks.map((h, k) => (
            <span key={h} className={cn('num absolute', k % 2 === 1 && 'hidden sm:inline', h === 0 ? '' : h === hrs ? '-translate-x-full rtl:translate-x-full' : '-translate-x-1/2 rtl:translate-x-1/2')} style={{ insetInlineStart: `${(h / hrs) * 100}%` }}>
              {h === 0 ? t('الآن', 'now') : `+${h}${t('س', 'h')}`}
            </span>
          ))}
        </div>
        {rows.map(({ site, windows, lanes, risk, hasData, hours }) => (
          <div key={site.id} className="contents">
            <div className="border-t border-line py-2">
              <p className="truncate text-sm font-semibold text-navy">{l(site.name)}</p>
              <p className="mt-0.5 text-[11px] text-ink-muted">{t('خطر الاتصال:', 'Telecom risk:')}</p>
              {risk ? <LevelBadge level={risk.level} className="mt-0.5" /> : <span className="text-xs text-ink-muted">{t('لا تقييم', 'none')}</span>}
            </div>
            <div className="relative border-t border-line py-2">
              <div className="relative rounded-md bg-canvas" style={{ height: Math.max(1, lanes.length) * 24 + 8 }}>
                {ticks.slice(1, -1).map((h) => <span key={h} aria-hidden className="absolute inset-y-0 w-px bg-line" style={{ insetInlineStart: `${(h / hrs) * 100}%` }} />)}
                {!windows.length && <span className="absolute inset-0 grid place-items-center text-xs text-ink-muted">{hasData ? t('لا مخاطر طقس', 'No weather hazards') : t('لا بيانات', 'No data')}</span>}
                {windows.map((w, i) => {
                  const lane = lanes.indexOf(w.hazard), width = Math.max(1.5, pos(w.to) - pos(w.from));
                  const on = sel?.siteId === site.id && sel.i === i;
                  return (
                    <button key={i} type="button" onClick={() => setSel(on ? null : { siteId: site.id, i })} aria-pressed={on}
                      aria-label={`${l(site.name)} — ${l(HAZARD_RULES[w.hazard].label)} (${l(SEV[w.severity])}) ${when(w)}`}
                      className={cn('absolute flex h-5 items-stretch overflow-hidden rounded border border-high focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-teal', on && 'ring-2 ring-navy ring-offset-1')}
                      style={{ top: 4 + lane * 24, insetInlineStart: `${pos(w.from)}%`, width: `${width}%` }}>
                      {/* each hour at its own severity, so a long window with a few severe hours is not drawn as all severe */}
                      <span aria-hidden className="flex-1" style={{ background: severityGradient(hourSeverity(hours, w), prefs.lang === 'ar') }} />
                      {width > 14 && <span className="absolute inset-y-0 start-1 my-auto h-fit rounded bg-surface/90 px-1 text-[11px] leading-4 font-semibold whitespace-nowrap text-navy">{l(HAZARD_RULES[w.hazard].label)}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ))}
      </div>
      {cur && curSite && (
        <div className="rounded-xl border border-line bg-canvas p-3 text-sm" role="region" aria-label={t('تفاصيل فترة الطقس', 'Weather period details')}>
          <p className="flex flex-wrap items-center gap-2 font-bold text-navy">
            {l(HAZARD_RULES[cur.hazard].label)} — {l(curSite.site.name)}
            <span className="rounded border px-1.5 text-xs" style={SEV_STYLE[cur.severity]}>{t('شدة الطقس: ', 'Weather severity: ')}{l(SEV[cur.severity])}</span>
          </p>
          <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            <div><dt className="inline text-ink-muted">{t('الفترة: ', 'Period: ')}</dt><dd className="inline"><Ltr>{when(cur)}</Ltr></dd></div>
            <div><dt className="inline text-ink-muted">{t('المدة: ', 'Duration: ')}</dt><dd className="inline">{countText(cur.hours, NOUNS.hour, prefs.lang)}</dd></div>
            <div><dt className="inline text-ink-muted">{t('الذروة: ', 'Peak: ')}</dt><dd className="inline"><Ltr>{`${cur.peak} ${HAZARD_RULES[cur.hazard].unit}`}</Ltr></dd></div>
            <div><dt className="inline text-ink-muted">{t('العتبات الأولية: ', 'Prototype thresholds: ')}</dt><dd className="inline">{l(HAZARD_RULES[cur.hazard].thresholds)}</dd></div>
          </dl>
          <p className="mt-2 text-xs text-ink-muted">{t('شدة الطقس لا تعني انقطاعًا؛ خطر الاتصال للموقع يحدده تقييم وصل من نقاط الضعف المطابقة.', 'Weather severity does not mean an outage; the site’s telecom risk comes from WASL’s assessment of matching weak points.')}
            {curSite.risk && <> {t('خطر الاتصال المقيَّم لهذا الموقع: ', 'Assessed telecom risk at this site: ')}<strong>{t(LEVEL_NAME[curSite.risk.level].ar, LEVEL_NAME[curSite.risk.level].en)}</strong>.</>}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
        <span className="font-semibold">{t('شدة الطقس (وليست خطر انقطاع):', 'Weather severity (not outage risk):')}</span>
        {(['moderate', 'severe'] as const).map((k) => <span key={k} className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-5 rounded-sm border" style={SEV_STYLE[k]} />{l(SEV[k])}</span>)}
        {!any && <span>{t(`لا توجد فترات خطر طقس خلال ${hrs} ساعة.`, `No weather hazard periods in the next ${hrs} h.`)}</span>}
      </div>
    </div>
  );
}

/** Next-72 h weather extremes (display of the raw forecast, no risk logic). */
function extremes(weather: WeatherSnapshot, site: GovSite, now: number) {
  const from = Math.floor(now / HOUR) * HOUR, to = from + 72 * HOUR;
  const h = (locFor(weather, site)?.hours ?? []).filter((x) => { const tm = new Date(x.t).getTime(); return tm >= from && tm < to; });
  const ext = (xs: (number | null)[], f: (...n: number[]) => number) => { const v = xs.filter((x): x is number => x != null); return v.length ? f(...v) : null; };
  return {
    hours: h.length,
    tMin: ext(h.map((x) => x.tempC), Math.min), tMax: ext(h.map((x) => x.tempC), Math.max),
    rain: ext(h.map((x) => x.precipMm), Math.max), gust: ext(h.map((x) => x.gustKmh), Math.max),
    dust: weather.dustSupported ? ext(h.map((x) => x.dustUgm3), Math.max) : null,
  };
}
const fmt = (n: number | null, d = 0) => (n == null ? '—' : n.toFixed(d));

/** Compact glance (all sites together) + the per-site table, with every value in its own column. */
export function WeatherSummary({ entity, weather, now }: { entity: GovEntity; weather?: WeatherSnapshot; now: number }) {
  const { t, l } = usePrefs();
  if (!weather || weather.source === 'unavailable') return <p className="text-sm text-ink-muted">{t('لا تتوفر بيانات طقس.', 'No weather data available.')}</p>;
  const rows = entity.sites.map((site) => ({ site, x: extremes(weather, site, now) }));
  const all = (k: 'tMin' | 'tMax' | 'rain' | 'gust' | 'dust', f: (...n: number[]) => number) => { const v = rows.map((r) => r.x[k]).filter((x): x is number => x != null); return v.length ? f(...v) : null; };
  const tiles: { label: string; value: string; unit: string }[] = [
    { label: t('الحرارة', 'Temperature'), value: `${fmt(all('tMin', Math.min))} – ${fmt(all('tMax', Math.max))}`, unit: '°C' },
    { label: t('أعلى هطول', 'Max precipitation'), value: fmt(all('rain', Math.max), 1), unit: t('مم/س', 'mm/h') },
    { label: t('أعلى هبّة رياح', 'Max wind gust'), value: fmt(all('gust', Math.max)), unit: t('كم/س', 'km/h') },
    { label: t('أعلى تركيز غبار', 'Max dust'), value: weather.dustSupported ? fmt(all('dust', Math.max)) : '—', unit: 'µg/m³' },
  ];
  const sameDust = weather.dustSupported && new Set(rows.map((r) => r.x.dust)).size === 1 && rows.length > 1;
  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {tiles.map((x) => (
          <div key={x.label} className="rounded-xl border border-line bg-surface px-3 py-2">
            <dt className="text-xs text-ink-muted">{x.label}</dt>
            <dd className="mt-0.5 text-lg font-bold text-navy">{/[؀-ۿ]/.test(x.unit)
              ? <><Ltr>{x.value}</Ltr> <span className="text-xs font-normal text-ink-muted">{x.unit}</span></>
              : <Ltr>{x.value} <span className="text-xs font-normal text-ink-muted">{x.unit}</span></Ltr>}</dd>
          </div>
        ))}
      </dl>
      <details className="rounded-xl border border-line">
        <summary className="flex min-h-11 cursor-pointer list-none items-center px-3 text-sm font-semibold text-navy hover:bg-sky-50 [&::-webkit-details-marker]:hidden">{t('القيم حسب الموقع (72 ساعة)', 'Values by site (72 h)')}</summary>
        <div className="relative overflow-x-auto border-t border-line">
          <table className="w-full min-w-[36rem] text-sm">
            <caption className="sr-only">{t('ملخص الطقس للمواقع خلال 72 ساعة', 'Weather summary for the sites over 72 h')}</caption>
            <thead><tr className="border-b border-line text-xs text-ink-muted">
              <th scope="col" className="px-3 py-2 text-start font-semibold">{t('الموقع', 'Site')}</th>
              <th scope="col" className="px-3 py-2 text-start font-semibold">{t('الحرارة (°م)', 'Temp (°C)')}</th>
              <th scope="col" className="px-3 py-2 text-start font-semibold">{t('أعلى هطول (مم/س)', 'Max rain (mm/h)')}</th>
              <th scope="col" className="px-3 py-2 text-start font-semibold">{t('أعلى هبّة (كم/س)', 'Max gust (km/h)')}</th>
              <th scope="col" className="px-3 py-2 text-start font-semibold">{t('أعلى غبار (µg/m³)', 'Max dust (µg/m³)')}</th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map(({ site, x }) => (
                <tr key={site.id}>
                  <th scope="row" className="px-3 py-2 text-start font-semibold text-navy">{l(site.name)}</th>
                  <td className="px-3 py-2 text-start"><Ltr>{`${fmt(x.tMin)} – ${fmt(x.tMax)}`}</Ltr></td>
                  <td className="px-3 py-2 text-start"><Ltr>{fmt(x.rain, 1)}</Ltr></td>
                  <td className="px-3 py-2 text-start"><Ltr>{fmt(x.gust)}</Ltr></td>
                  <td className="px-3 py-2 text-start"><Ltr>{fmt(x.dust)}</Ltr></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      {sameDust && weather.source !== 'simulated' && (
        <p className="text-xs text-ink-muted">{t('قيم الغبار من نموذج CAMS العالمي بدقة تقارب 40 كم، لذلك تتطابق للمواقع المتقاربة داخل المدينة. هي قيم المصدر كما وردت.', 'Dust values come from the global CAMS model at roughly 40 km resolution, so nearby sites in the same city share them. They are the source values as received.')}</p>
      )}
    </div>
  );
}

export function Attribution({ weather }: { weather?: WeatherSnapshot }) {
  const { t } = usePrefs();
  if (!weather || weather.source === 'unavailable') return null;
  if (weather.source === 'simulated') return <p className="text-xs text-ink-muted">{t('سيناريو طقس محاكى للعرض — ليس توقعًا حقيقيًا ولا صادرًا عن جهة أرصاد.', 'Simulated weather scenario for demonstration — not a real forecast or an official weather service.')}</p>;
  return (
    <p className="text-xs text-ink-muted">
      {t('بيانات الطقس من ', 'Weather data by ')}<a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">Open-Meteo.com</a> (CC BY 4.0)
      {weather.dustSupported && <>{t('؛ الغبار من خدمة كوبرنيكوس لرصد الغلاف الجوي (CAMS)', '; dust from the Copernicus Atmosphere Monitoring Service (CAMS)')}</>}.
      {' '}{t('عتبات الخطر أولية وليست معايير إنذار رسمية.', 'Hazard thresholds are prototype values, not official warning criteria.')}
    </p>
  );
}

export const hazardLabel = (h: Hazard, l: (x: L) => string) => l(HAZARD_RULES[h].label);
