/**
 * Enterprise & Government Portal — "WASL Intelligence — الرصد الاستباقي واستمرارية الأعمال".
 * Everything on this page is read from useIntelligence() (the shared engine); nothing is calculated here
 * except choosing what to show first (the strongest time-bound assessment).
 *
 * Order: executive overview → economic summary → map → weather timeline → selected site →
 * detailed economics → preventive coordination → subscription (demo) → method notes.
 */
import { lazy, Suspense, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, CalendarClock, ChevronDown, Coins, FlaskConical, ListChecks, MapPin, Radar, Send, ShieldAlert, Sparkles, Wrench } from 'lucide-react';
import { usePrefs } from '../../app/providers';
import { useIntelligence } from '../../hooks/useIntelligence';
import { services } from '../../services';
import { Alert, Badge, Button, Card, CardHeader, EmptyState, PageHeader } from '../../components/ui';
import { Toggle } from '../../layouts/Layouts';
import {
  Attribution, byStrength, countText, ForecastNote, HazardTimeline, KIND, LevelBadge, Ltr, NOUNS, PremiumPreview, RiskItem,
  SimulatedPlanNote, SyntheticTag, WeatherIndicator, WeatherSummary, weatherIsFresh, windowText,
} from '../../components/intelligence/IntelUI';
import { ImpactDetails, ImpactSummary, useScenarioHours } from '../../components/intelligence/ImpactPanel';
import { CoordinationDialog, CoordinationList } from '../../components/intelligence/Coordination';
import { SiteBadge } from './GovPages';
import { coordinationFor } from '../../services/mock/intelligenceOps';
import { govEntity, siteStatus } from '../../services/mock/govOps';
import { orgName } from '../../services/mock/caseOps';
import { GOV_SERVICES } from '../../lib/labels';
import { cn } from '../../lib/utils';
import type { RiskAssessment } from '../../services/intelligence/types';
import type { AppState, GovEntity, GovSite } from '../../types';
import type { RiskOverlay } from './SitesMap';
import { useUrlFlag, useUrlParam } from '../../demo/useUrlParam';

const SitesMap = lazy(() => import('./SitesMap'));

/** The upcoming risk to act on first: strongest time-bound assessment, earliest window on ties; else the strongest standing one. */
function priorityOf(fs: RiskAssessment[]) {
  const timeBound = fs.filter((f) => f.kind !== 'institutional').sort((a, b) => byStrength(a, b) || a.window.from.localeCompare(b.window.from));
  return timeBound[0] ?? [...fs].sort(byStrength)[0];
}
/** Request a check from a provider only for risks a provider can act on before the window. */
const askable = (f?: RiskAssessment) => !!f && f.kind !== 'sla';

export function GovIntelligence() {
  const { t, l, prefs, announce } = usePrefs();
  const intel = useIntelligence();
  const { s, user, visible, weather, sim, now } = intel;
  const entity = govEntity(s, user?.orgId);
  // deep links: ?site=<site id> selects a site, ?ask=1 opens the preventive request for the top risk,
  // #economics / #weather / #coordination / #subscription open and scroll to a section
  const siteIds = entity?.sites.map((x) => x.id) ?? [];
  const [siteId, setSiteId] = useUrlParam('site', siteIds, siteIds[0] ?? '');
  const [askFlag, setAskFlag] = useUrlFlag('ask');
  const [asking, setAsking] = useState<{ risk: RiskAssessment; site: GovSite } | null>(null);
  const [busy, setBusy] = useState(false);
  const scen = useScenarioHours(visible.impact);

  const bySite = useMemo(() => {
    const m = new Map<string, RiskAssessment[]>();
    for (const f of visible.forecasts) for (const id of f.affected.siteIds) m.set(id, [...(m.get(id) ?? []), f]);
    for (const v of m.values()) v.sort(byStrength);
    return m;
  }, [visible.forecasts]);

  if (!entity || !user) return <Card><EmptyState icon={<MapPin className="size-6" />} title={t('لا توجد جهة مرتبطة بهذا الحساب', 'No entity is linked to this account')} /></Card>;
  const actor = { id: user.id, name: user.name, role: user.role, orgId: user.orgId };
  const header = (
    <PageHeader eyebrow={t('وصل إنتليجنس', 'WASL Intelligence')} title={t('الرصد الاستباقي واستمرارية الأعمال', 'Proactive monitoring & business continuity')}
      sub={t('ما قد يؤثر على اتصال مواقع الجهة خلال 72 ساعة، ولماذا، وما يمكن فعله قبل وقوعه.', 'What may affect your sites’ connectivity in the next 72 hours, why, and what can be done before it happens.')} />
  );

  if (!intel.entitled) {
    return (
      <div className="space-y-6">
        {header}
        <PremiumPreview canActivate busy={busy} onActivate={() => { setBusy(true); services.intelligence.setDemoPlan(actor, 'intelligence'); setBusy(false); announce(t('فُعّل الاشتراك التجريبي', 'Demo subscription activated')); }} />
        <Alert tone="info">{t('الأعطال الحالية وتنبيهات المهل والسلامة تبقى متاحة في الصفحة الرئيسية وصفحة حالاتي دون اشتراك.', 'Current outages, deadline and safety alerts remain available on the home page and My cases without a subscription.')}{' '}
          <Link to="/government" className="font-semibold underline">{t('الرئيسية', 'Home')}</Link></Alert>
      </div>
    );
  }

  const site = entity.sites.find((x) => x.id === siteId) ?? entity.sites[0];
  const overlay: RiskOverlay = Object.fromEntries(entity.sites.flatMap((x) => {
    const f = (bySite.get(x.id) ?? []).filter((r) => r.kind === 'institutional' || r.kind === 'weather')[0];
    return f && f.level !== 'low' ? [[x.id, { level: f.level, label: l(f.title) }]] : [];
  }));
  const requests = coordinationFor(s, entity.id);
  const priority = priorityOf(visible.forecasts);
  const ask = (risk: RiskAssessment, siteHint?: GovSite) => {
    const target = siteHint ?? entity.sites.find((x) => risk.affected.siteIds.includes(x.id)) ?? site;
    setAsking({ risk, site: target });
  };
  const askTarget = askFlag && priority && askable(priority) ? entity.sites.find((x) => priority.affected.siteIds.includes(x.id)) : undefined;
  const shownAsking = asking ?? (askTarget && priority ? { risk: priority, site: askTarget } : null);
  const openSite = (id: string) => { setSiteId(id); requestAnimationFrame(() => document.getElementById('site-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); };

  return (
    <div className="space-y-6">
      {header}

      <div className="flex flex-wrap items-center gap-2">
        <WeatherIndicator weather={weather} loading={intel.weatherLoading} />
        {weather && !sim && !weatherIsFresh(weather) && <Button size="sm" variant="ghost" onClick={intel.reloadWeather}>{t('إعادة المحاولة', 'Retry')}</Button>}
        <SyntheticTag />
        <Badge tone="neutral" className="border-dashed" icon={<Coins className="size-3.5" aria-hidden />}>{t('افتراضات تكلفة توضيحية', 'Illustrative cost assumptions')}</Badge>
        <Badge tone="neutral" className="border-dashed" icon={<FlaskConical className="size-3.5" aria-hidden />}>{t('تقييمات تجريبية غير مُتحقَّق منها', 'Experimental, unvalidated assessments')}</Badge>
      </div>
      {sim && <Alert tone="warning" title={t('محاكاة الطقس مفعّلة', 'Weather simulation is on')}>{t('مخاطر الطقس المعروضة مبنية على سيناريو محاكى للعرض وليست توقعًا حقيقيًا. يمكن إيقافها من قسم الطقس.', 'The weather risks shown come from a simulated demo scenario, not a real forecast. Turn it off in the weather section.')}</Alert>}

      {/* 1 — executive overview */}
      <section aria-labelledby="exec" className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card className="p-5">
          <p id="exec" className="eyebrow mb-2 flex items-center gap-1.5"><ShieldAlert className="size-4" aria-hidden />{t('أهم خطر قادم يستدعي إجراءً', 'Top upcoming risk to act on')}</p>
          {priority ? <PriorityAlert f={priority} entity={entity} s={s} onAsk={() => ask(priority)} onOpen={openSite} /> : <p className="text-sm text-ink-muted">{t('لا توجد مخاطر متوقعة على مواقع الجهة خلال 72 ساعة.', 'No forecast risks for your sites in the next 72 hours.')}</p>}
        </Card>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <NowCard s={s} entity={entity} />
          <ForecastCard forecasts={visible.forecasts} />
        </div>
      </section>
      <ForecastNote />

      {/* 2 — economic summary */}
      {visible.impact && (
        <Card>
          <CardHeader title={t('ملخص الأثر الاقتصادي', 'Economic impact summary')} icon={<Coins className="size-5" aria-hidden />}
            sub={t('تقديرات سيناريوهات من افتراضات توضيحية قابلة للتعديل — ليست خسائر أو وفورات مضمونة.', 'Scenario estimates from editable illustrative assumptions — not guaranteed losses or savings.')} />
          <div className="px-5 pb-5"><ImpactSummary impact={visible.impact} {...scen} /></div>
        </Card>
      )}

      {/* 3 — map + site list */}
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <Card>
          <CardHeader title={t('خريطة المخاطر', 'Risk map')} icon={<MapPin className="size-5" aria-hidden />} />
          <div className="px-5 pb-5">
            <Suspense fallback={<div className="grid h-[320px] place-items-center rounded-2xl border border-line bg-canvas text-sm text-ink-muted" role="status">{t('جارٍ تحميل الخريطة…', 'Loading map…')}</div>}>
              <SitesMap entity={entity} s={s} provider="" risks={overlay} selected={site.id} onSelect={setSiteId} />
            </Suspense>
          </div>
        </Card>
        <Card>
          <CardHeader title={t('مخاطر المواقع', 'Site risk')} icon={<ShieldAlert className="size-5" aria-hidden />} sub={t('اختر موقعًا لعرض تفاصيله.', 'Choose a site to see its details.')} />
          <ul className="space-y-2 px-5 pb-5" aria-label={t('مواقع الجهة', 'Your sites')}>
            {entity.sites.map((x) => {
              const rs = bySite.get(x.id) ?? [];
              const inst = rs.find((f) => f.kind === 'institutional');
              return (
                <li key={x.id}>
                  <button type="button" onClick={() => openSite(x.id)} aria-pressed={x.id === site.id}
                    className={cn('flex w-full flex-wrap items-center gap-2 rounded-xl border px-3 py-2.5 text-start transition-colors', x.id === site.id ? 'border-teal-600 bg-teal-50' : 'border-line hover:bg-sky-50')}>
                    <span className="min-w-0 flex-1"><span className="block font-bold text-navy">{l(x.name)}</span><span className="text-xs text-ink-muted">{countText(rs.length, NOUNS.assessment, prefs.lang)}</span></span>
                    <SiteBadge status={siteStatus(s, entity.id, x).status} />
                    <LevelBadge level={inst?.level ?? 'low'} />
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      {/* 4 — weather + timeline */}
      <Card id="weather" className="scroll-mt-24">
        <CardHeader title={t('الطقس ونوافذ الخطر', 'Weather and hazard windows')} icon={<CalendarClock className="size-5" aria-hidden />}
          sub={t('شدة الطقس المتوقعة لكل موقع، منفصلة عن خطر الاتصال الذي يقيّمه وصل.', 'Expected weather severity per site, kept apart from the telecom risk WASL assesses.')} />
        <div className="space-y-4 px-5 pb-5">
          <WeatherSummary entity={entity} weather={weather} now={now} />
          <HazardTimeline entity={entity} weather={weather} now={now} risks={visible.forecasts} />
          <Attribution weather={weather} />
          <div className="rounded-xl border border-dashed border-line-strong bg-canvas px-4 py-2">
            <p className="flex items-center gap-1.5 pt-1 text-xs font-semibold text-ink-muted"><Wrench className="size-3.5" aria-hidden />{t('أداة عرض', 'Demo tool')}</p>
            <Toggle label={t('محاكاة طقس شديد', 'Severe-weather simulation')}
              hint={t('سيناريو ثابت: غبار ثم عاصفة رعدية خلال 15 ساعة. يظهر موسومًا بـ"محاكاة" في كل البوابات، ولا يغيّر أي حالة.', 'Fixed scenario: dust then a thunderstorm within 15 h. Labelled "simulated" in every portal; it changes no case.')}
              checked={!!sim} onChange={(on) => { services.intelligence.setWeatherSimulation(actor, on); announce(on ? t('شُغّلت محاكاة الطقس', 'Weather simulation on') : t('أُوقفت المحاكاة — عودة للطقس المباشر', 'Simulation off — back to live weather')); }} />
          </div>
        </div>
      </Card>

      {/* 5 — selected site */}
      <SiteDetail site={site} entity={entity} s={s} risks={bySite.get(site.id) ?? []} onAsk={(r) => ask(r, site)} />

      {/* 6 — detailed economics */}
      {visible.impact && (
        <Card id="economics" className="scroll-mt-24">
          <details className="group">
            <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center gap-2 px-5 py-3 hover:bg-sky-50 [&::-webkit-details-marker]:hidden">
              <Coins className="size-5 text-teal-600" aria-hidden />
              <span className="font-bold text-navy">{t('السيناريوهات الاقتصادية التفصيلية والافتراضات', 'Detailed economic scenarios and assumptions')}</span>
              <span className="text-xs text-ink-muted">{t('حسب الموقع · الأعطال الحالية · تعديل الافتراضات', 'by site · current outages · edit assumptions')}</span>
              <ChevronDown className="ms-auto size-5 text-ink-muted transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <div className="border-t border-line px-5 py-5">
              <ImpactDetails impact={visible.impact} entity={entity} onSave={intel.saveAssumptions} onReset={intel.resetAssumptions} {...scen} />
            </div>
          </details>
        </Card>
      )}

      {/* 7 — preventive coordination */}
      <Card id="coordination" className="scroll-mt-24">
        <CardHeader title={t('طلبات التحقق الوقائي', 'Preventive verification requests')} icon={<Send className="size-5" aria-hidden />} sub={t('طلبات للمزودين المتعاقد معهم قبل نوافذ الخطر — منفصلة عن بلاغات الأعطال.', 'Requests to your contracted providers before risk windows — separate from outage reports.')} />
        <div className="px-5 pb-5"><CoordinationList items={requests} side="institution" user={user} s={s} /></div>
      </Card>

      {/* subscription management (demo) — kept apart from the demo weather tool */}
      <Card id="subscription" className="scroll-mt-24 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 font-bold text-navy"><Sparkles className="size-5 text-teal-600" aria-hidden />{t('الاشتراك', 'Subscription')}<Badge tone="teal">{t('وصل إنتليجنس (تجريبي)', 'WASL Intelligence (demo)')}</Badge></p>
          <Button size="sm" variant="ghost" onClick={() => { services.intelligence.setDemoPlan(actor, 'core'); announce(t('أُلغي الاشتراك التجريبي', 'Demo subscription cancelled')); }}>{t('إلغاء الاشتراك التجريبي', 'Cancel demo subscription')}</Button>
        </div>
        <SimulatedPlanNote />
      </Card>

      <section className="space-y-2 text-xs text-ink-muted" aria-label={t('ملاحظات المنهجية', 'Method notes')}>
        <ul className="list-disc space-y-0.5 ps-5">{visible.notes.map((n, i) => <li key={i}>{l(n)}</li>)}</ul>
        <p className="flex items-center gap-1.5"><FlaskConical className="size-3.5" aria-hidden />{t(`حُسب ${new Date(visible.generatedAt).toLocaleTimeString(prefs.lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit' })}`, `Calculated ${new Date(visible.generatedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`)}</p>
      </section>

      {shownAsking && <CoordinationDialog open onClose={() => { setAsking(null); if (askFlag) setAskFlag(false); }} risk={shownAsking.risk} site={shownAsking.site} user={user} s={s} />}
    </div>
  );
}

/* ------------------------------------------------------------ overview parts */
function servicesOf(f: RiskAssessment, entity: GovEntity, s: AppState, l: (x: { ar: string; en: string }) => string) {
  const out = new Set<string>();
  for (const x of entity.sites) for (const v of x.services) if (f.affected.serviceIds.includes(v.id)) out.add(`${l(GOV_SERVICES[v.kind])} · ${l(orgName(s, v.providerId))}`);
  return [...out];
}

function PriorityAlert({ f, entity, s, onAsk, onOpen }: { f: RiskAssessment; entity: GovEntity; s: AppState; onAsk: () => void; onOpen: (siteId: string) => void }) {
  const { t, l, prefs } = usePrefs();
  const sites = entity.sites.filter((x) => f.affected.siteIds.includes(x.id));
  const svcs = servicesOf(f, entity, s, l);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <LevelBadge level={f.level} />
        <Badge tone="info">{t('تقييم مستقبلي', 'Forward-looking assessment')}</Badge>
        <span className="text-xs text-ink-muted">{l(KIND[f.kind])}</span>
      </div>
      <h2 className="text-lg font-bold text-navy">{l(f.title)}</h2>
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <div><dt className="text-xs text-ink-muted">{t('الفترة المتوقعة', 'Expected window')}</dt><dd className="font-semibold"><bdi>{windowText(f.window, prefs.lang)}</bdi></dd></div>
        <div><dt className="text-xs text-ink-muted">{t('المواقع المحتمل تأثرها', 'Sites that may be affected')}</dt><dd className="font-semibold">{sites.map((x) => l(x.name)).join(t('، ', ', ')) || '—'}</dd></div>
        <div className="sm:col-span-2"><dt className="text-xs text-ink-muted">{t('الخدمات المحتمل تأثرها', 'Services that may be affected')}</dt><dd>{svcs.join(t('، ', ', ')) || '—'}</dd></div>
      </dl>
      {f.actions[0] && (
        <p className="flex items-start gap-2 rounded-lg bg-teal-50 px-3 py-2 text-sm"><ListChecks className="mt-0.5 size-4 shrink-0 text-teal-600" aria-hidden />
          <span><span className="font-semibold">{t('الإجراء الوقائي المقترح: ', 'Recommended preventive action: ')}</span>{l(f.actions[0])}</span></p>
      )}
      <div className="flex flex-wrap gap-2">
        {askable(f) && <Button variant="secondary" icon={<Send className="size-4" aria-hidden />} onClick={onAsk}>{t('طلب تحقق وقائي من المزود', 'Ask the provider for a preventive check')}</Button>}
        {sites[0] && <Button variant="outline" onClick={() => onOpen(sites[0].id)}>{t('عرض تفاصيل الموقع', 'View site details')}</Button>}
      </div>
    </div>
  );
}

function NowCard({ s, entity }: { s: AppState; entity: GovEntity }) {
  const { t, prefs } = usePrefs();
  const open = s.cases.filter((c) => c.gov?.entityId === entity.id && c.status !== 'resolved');
  const affected = entity.sites.filter((x) => siteStatus(s, entity.id, x).status !== 'up').length;
  return (
    <Card className="p-4">
      <p className="flex items-center gap-2 text-sm font-bold text-navy"><Activity className="size-4 text-critical" aria-hidden />{t('الأعطال الحالية', 'Current outages')}<Badge tone="critical" className="ms-auto">{t('واقع', 'Fact')}</Badge></p>
      <p className="mt-2 text-sm font-semibold text-critical">{countText(open.length, NOUNS.openCase, prefs.lang)}</p>
      <p className="text-xs text-ink-muted">{t(`${countText(affected, NOUNS.site, 'ar')} متأثرة من ${entity.sites.length}`, `${countText(affected, NOUNS.site, 'en')} affected of ${entity.sites.length}`)}</p>
      <Link to="/government/cases" className="mt-1 inline-block text-sm font-semibold text-teal-600 hover:underline">{t('متابعة الحالات', 'Follow the cases')}</Link>
    </Card>
  );
}

function ForecastCard({ forecasts }: { forecasts: RiskAssessment[] }) {
  const { t } = usePrefs();
  const count = (lv: string) => forecasts.filter((f) => f.level === lv).length;
  return (
    <Card className="p-4">
      <p className="flex items-center gap-2 text-sm font-bold text-navy"><Radar className="size-4 text-teal-600" aria-hidden />{t('المخاطر المتوقعة خلال 72 ساعة', 'Forecast risks — next 72 hours')}<Badge tone="info" className="ms-auto">{t('تقييم', 'Assessment')}</Badge></p>
      <ul className="mt-2 space-y-1 text-sm">
        {(['high', 'elevated', 'watch'] as const).map((lv) => (
          <li key={lv} className="flex items-center justify-between gap-2"><LevelBadge level={lv} /><span className="num font-bold">{count(lv)}</span></li>
        ))}
      </ul>
    </Card>
  );
}

/* ------------------------------------------------------------ selected site */
function SiteDetail({ site, entity, s, risks, onAsk }: { site: GovSite; entity: GovEntity; s: AppState; risks: RiskAssessment[]; onAsk: (r: RiskAssessment) => void }) {
  const { t, l, prefs } = usePrefs();
  // the three strongest factors a team can act on (meta factors that only point at other assessments are left out)
  const seen = new Set<string>();
  const top = risks.flatMap((f) => f.factors).filter((x) => x.points > 0 && !x.id.startsWith('existing_') && x.id !== 'active_disruption')
    .sort((a, b) => b.points - a.points).filter((x) => { const k = l(x.label); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 3);
  const lead = priorityOf(risks);
  const askRisk = risks.find(askable);
  const status = siteStatus(s, entity.id, site).status;
  return (
    <Card aria-labelledby="site-detail-title" id="site-detail" className="scroll-mt-24">
      <CardHeader id="site-detail-title" title={l(site.name)} icon={<ShieldAlert className="size-5" aria-hidden />}
        action={<span className="flex flex-wrap items-center gap-2"><SiteBadge status={status} />{risks[0] && <LevelBadge level={risks[0].level} />}</span>}
        sub={t(`${l(site.district)} · ${countText(risks.length, NOUNS.assessment, 'ar')}`, `${l(site.district)} · ${countText(risks.length, NOUNS.assessment, 'en')}`)} />
      <div className="space-y-4 px-5 pb-5">
        {risks.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="mb-2 text-sm font-bold text-navy">{t('أهم العوامل', 'Main factors')}</h3>
              <ol className="space-y-1.5 text-sm">
                {top.map((x, i) => (
                  <li key={x.id + i} className="flex items-start gap-2"><span aria-hidden className="num mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-sky-50 text-xs font-bold text-navy">{i + 1}</span>{l(x.label)}</li>
                ))}
              </ol>
            </div>
            <div className="rounded-xl border border-teal-600/30 bg-teal-50 p-3">
              <h3 className="mb-1 flex items-center gap-1.5 text-sm font-bold text-navy"><ListChecks className="size-4 text-teal-600" aria-hidden />{t('الإجراء الوقائي ذو الأولوية', 'Priority preventive action')}</h3>
              <p className="text-sm">{lead?.actions[0] ? l(lead.actions[0]) : t('لا يوجد إجراء مقترح.', 'No action suggested.')}</p>
              {lead && <p className="mt-1 text-xs text-ink-muted">{t('من: ', 'From: ')}{l(lead.title)} · <bdi>{windowText(lead.window, prefs.lang)}</bdi></p>}
              {askRisk && <Button className="mt-3 w-full sm:w-auto" variant="secondary" icon={<Send className="size-4" aria-hidden />} onClick={() => onAsk(askRisk)}>{t('طلب تحقق وقائي من المزود', 'Ask the provider for a preventive check')}</Button>}
            </div>
          </div>
        ) : <p className="text-sm text-ink-muted">{t('لا توجد تقييمات لهذا الموقع حاليًا.', 'No assessments for this site right now.')}</p>}

        {risks.length > 0 && (
          <details className="rounded-xl border border-line">
            <summary className="flex min-h-11 cursor-pointer list-none items-center px-3 text-sm font-semibold text-navy hover:bg-sky-50 [&::-webkit-details-marker]:hidden">
              {t(`كل التقييمات والعوامل والمصادر (${risks.length})`, `All assessments, factors and sources (${risks.length})`)}
            </summary>
            <ul className="space-y-2 border-t border-line p-3">
              {risks.map((f) => (
                <li key={f.id}>
                  <RiskItem f={f} s={s} footer={askable(f) && (
                    <Button size="sm" variant="outline" icon={<Send className="size-4" aria-hidden />} onClick={() => onAsk(f)}>{t('طلب تحقق وقائي من المزود', 'Ask the provider for a preventive check')}</Button>
                  )} />
                </li>
              ))}
            </ul>
          </details>
        )}

        <details className="rounded-xl border border-line">
          <summary className="flex min-h-11 cursor-pointer list-none items-center px-3 text-sm font-semibold text-navy hover:bg-sky-50 [&::-webkit-details-marker]:hidden">
            {t(`الخدمات والعقود في الموقع (${site.services.length})`, `Services and contracts at the site (${site.services.length})`)}
          </summary>
          <div className="relative overflow-x-auto border-t border-line">
            <table className="w-full min-w-[34rem] text-sm">
              <caption className="sr-only">{t('الخدمات والعقود في الموقع', 'Services and contracts at the site')}</caption>
              <thead><tr className="border-b border-line text-xs text-ink-muted">
                <th scope="col" className="px-3 py-2 text-start font-semibold">{t('الخدمة', 'Service')}</th>
                <th scope="col" className="px-3 py-2 text-start font-semibold">{t('المزود', 'Provider')}</th>
                <th scope="col" className="px-3 py-2 text-start font-semibold">{t('العقد', 'Contract')}</th>
                <th scope="col" className="px-3 py-2 text-start font-semibold">{t('مهلة العقد', 'Contract SLA')}</th>
                <th scope="col" className="px-3 py-2 text-start font-semibold">{t('أعلى خطر على الخدمة', 'Highest risk to the service')}</th>
              </tr></thead>
              <tbody className="divide-y divide-line">
                {site.services.map((v) => {
                  const c = entity.contracts.find((x) => x.id === v.contractId);
                  const hit = risks.filter((f) => f.affected.serviceIds.includes(v.id) && f.kind !== 'institutional');
                  return (
                    <tr key={v.id}>
                      <th scope="row" className="px-3 py-2 text-start font-semibold">{l(GOV_SERVICES[v.kind])}</th>
                      <td className="px-3 py-2 text-start">{l(orgName(s, v.providerId))}</td>
                      <td className="px-3 py-2 text-start"><Ltr>{v.contractId}</Ltr></td>
                      <td className="px-3 py-2 text-start">{c ? countText(c.slaHours, NOUNS.hour, prefs.lang) : '—'}</td>
                      <td className="px-3 py-2 text-start">{hit.length ? <LevelBadge level={hit[0].level} /> : <span className="text-ink-muted">—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </Card>
  );
}
