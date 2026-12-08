import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, AlarmClock, BarChart3, CheckCircle2, Download, FilePlus2, FileText, MapPin, Network, Scale, Timer, Trophy, Users, XCircle } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { Alert, Badge, Card, CardHeader, EmptyState, LinkButton, PageHeader, PriorityBadge, Stat, StatusBadge } from '../../components/ui';
import { HBars } from '../../components/charts/Charts';
import { exportPdf } from '../../lib/exportPdf';
import { EntityLogo } from '../../components/brand/EntityLogo';
import { entityProviders, govCasesOf, govEntity, govWarnings, providerStats, siteStatus, slaProgress, type SiteStatus } from '../../services/mock/govOps';
import { orgName } from '../../services/mock/caseOps';
import { GOV_SERVICES, REGIONS, arHours } from '../../lib/labels';
import { useNow } from '../../hooks/useNow';
import { cn } from '../../lib/utils';
import type { AppState, CaseRecord, GovEntity, GovSite } from '../../types';

/** The signed-in government user's entity and its cases. */
export function useGov() {
  const { user } = useAuth();
  const s = useAppState();
  const entity = govEntity(s, user?.orgId);
  const cases = useMemo(() => govCasesOf(s, user?.orgId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [s, user?.orgId]);
  return { s, user, entity, cases };
}

/* ------------------------------------------------------------ status badge */
const STATUS: Record<SiteStatus, { ar: string; en: string; tone: 'success' | 'high' | 'critical'; Icon: typeof CheckCircle2; fill: string }> = {
  up: { ar: 'يعمل', en: 'Operating', tone: 'success', Icon: CheckCircle2, fill: 'var(--color-success)' },
  degraded: { ar: 'متأثر', en: 'Affected', tone: 'high', Icon: AlertTriangle, fill: 'var(--color-high)' },
  down: { ar: 'متوقف', en: 'Down', tone: 'critical', Icon: XCircle, fill: 'var(--color-critical)' },
};

export function SiteBadge({ status }: { status: SiteStatus }) {
  const { t } = usePrefs();
  const x = STATUS[status];
  return <Badge tone={x.tone} icon={<x.Icon className="size-3.5" aria-hidden />}>{t(x.ar, x.en)}</Badge>;
}

function NoEntity() {
  const { t } = usePrefs();
  return <Card><EmptyState icon={<MapPin className="size-6" />} title={t('لا توجد جهة مرتبطة بهذا الحساب', 'No entity is linked to this account')} /></Card>;
}

const hours = (ms: number) => ms / 3600_000;
const fmtH = (h: number, ar: boolean) => (ar ? `${h.toFixed(1)} ساعة` : `${h.toFixed(1)} h`);

/** SLA compliance over resolved cases (met / resolved). */
function compliance(cs: CaseRecord[]) {
  const done = cs.filter((c) => c.resolution);
  const met = done.filter((c) => slaProgress(c)?.met).length;
  return { done: done.length, met, pct: done.length ? Math.round((met / done.length) * 100) : 100 };
}

/** "كل المزودين / شبكة الأفق / …" — a filter shown wherever services or cases are listed. */
export function ProviderFilter({ providers, value, onChange }: { providers: string[]; value: string; onChange: (v: string) => void }) {
  const { t, l } = usePrefs();
  const s = useAppState();
  const items = [{ id: '', label: t('كل المزودين', 'All providers') }, ...providers.map((p) => ({ id: p, label: l(orgName(s, p)) }))];
  return (
    <div role="group" aria-label={t('تصفية حسب المزود', 'Filter by provider')} className="flex flex-wrap gap-2">
      {items.map((x) => (
        <button key={x.id || 'all'} type="button" aria-pressed={value === x.id} onClick={() => onChange(x.id)}
          className={cn('inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors',
            value === x.id ? 'border-navy bg-navy text-white' : 'border-line bg-surface text-navy hover:bg-sky-50')}>
          {x.id && <EntityLogo id={x.id} size="xs" className={value === x.id ? 'ring-1 ring-white' : ''} />}{x.label}
        </button>
      ))}
    </div>
  );
}

const MONTH_MS = 30 * 24 * 3600_000;

/* ------------------------------------------------------------------ home */
/** "أداء المزودين هذا الشهر": quick ranking by contract-SLA compliance over the last 30 days. */
function ProviderRanking({ entity, cases, now }: { entity: GovEntity; cases: CaseRecord[]; now: number }) {
  const { t, l } = usePrefs();
  const s = useAppState();
  const rows = entityProviders(entity).map((p) => ({ p, st: providerStats(cases, p, now - MONTH_MS) }))
    .sort((a, b) => (b.st.compliance ?? -1) - (a.st.compliance ?? -1) || (a.st.avgResolveH ?? 1e9) - (b.st.avgResolveH ?? 1e9));
  return (
    <Card>
      <CardHeader title={t('أداء المزودين هذا الشهر', 'Provider performance this month')} icon={<Trophy className="size-5" aria-hidden />}
        sub={t('ترتيب حسب الالتزام بمهل العقود — آخر 30 يومًا', 'Ranked by contract-SLA compliance — last 30 days')}
        action={<Link to="/government/providers" className="text-sm font-semibold text-teal-600 underline-offset-4 hover:underline">{t('المقارنة الكاملة', 'Full comparison')}</Link>} />
      <ol className="space-y-2 px-5 pb-5">
        {rows.map(({ p, st }, i) => (
          <li key={p} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5">
            <span className={cn('grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold num', i === 0 ? 'bg-teal text-white' : 'bg-sky-50 text-navy')}>
              <span className="sr-only">{t('المرتبة ', 'Rank ')}</span>{i + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-navy">{l(orgName(s, p))}</span>
              <span className="text-xs text-ink-muted">{t(`${st.met} من ${st.resolved} حالات ضمن المهلة`, `${st.met} of ${st.resolved} cases within SLA`)}</span>
            </span>
            <span className={cn('num text-lg font-bold', (st.compliance ?? 0) >= 90 ? 'text-success' : (st.compliance ?? 0) >= 70 ? 'text-high' : 'text-critical')}>
              {st.compliance === null ? '—' : `${st.compliance}%`}
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

export function GovHome() {
  const { t, l, prefs } = usePrefs();
  const { s, user, entity, cases } = useGov();
  const now = useNow(30_000);
  if (!entity) return <NoEntity />;
  const open = cases.filter((c) => c.status !== 'resolved');
  const affectedSites = entity.sites.filter((x) => siteStatus(s, entity.id, x).status !== 'up');
  const near = open.filter((c) => slaProgress(c, now)?.alert);
  const comp = compliance(cases);
  const warnings = govWarnings(s, entity.id);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t('بوابة المؤسسات والجهات الحكومية', 'Enterprise & Government Portal')} title={l(entity.name)}
        sub={t(`مرحبًا ${user?.name ?? ''} — متابعة اتصال مواقع الجهة وحالاتها مع مزودي الخدمة.`, `Welcome ${user?.name ?? ''} — follow your sites’ connectivity and cases with the providers.`)}
        actions={<LinkButton to="/government/new" icon={<FilePlus2 className="size-5" aria-hidden />}>{t('رفع حالة', 'Raise a case')}</LinkButton>} />

      {warnings.map((w) => (
        <Alert key={w.providerId} tone="critical" title={t('إنذار مبكر', 'Early warning')}>
          {t(`رصد انقطاع في ${w.sites} مواقع لدى ${l(orgName(s, w.providerId))} — تم تجميعها في حادثة واحدة وإبلاغ المزود`,
            `Outage detected at ${w.sites} sites with ${l(orgName(s, w.providerId))} — grouped into one incident and the provider notified`)}
          {w.incidentId && <span className="ltr-text num ms-1 font-bold" dir="ltr">({w.incidentId})</span>}
        </Alert>
      ))}

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <li><Stat label={t('الحالات المفتوحة', 'Open cases')} value={<span className="num">{open.length}</span>} icon={<FileText className="size-5" aria-hidden />} /></li>
        <li><Stat label={t('مواقع متأثرة', 'Affected sites')} value={<span className="num">{t(`${affectedSites.length} من ${entity.sites.length}`, `${affectedSites.length} of ${entity.sites.length}`)}</span>} icon={<MapPin className="size-5" aria-hidden />} tone={affectedSites.length ? 'high' : 'success'} /></li>
        <li><Stat label={t('حالات قريبة من تجاوز المهلة', 'Cases near the SLA limit')} value={<span className="num">{near.length}</span>} icon={<AlarmClock className="size-5" aria-hidden />} tone={near.length ? 'critical' : 'default'}
          note={t('استُهلك 75% أو أكثر من مهلة العقد', '75% or more of the contract SLA used')} /></li>
        <li><Stat label={t('نسبة التزام المزودين بالمهل', 'Provider SLA compliance')} value={<span className="num">{comp.pct}%</span>} icon={<CheckCircle2 className="size-5" aria-hidden />} tone={comp.pct >= 90 ? 'success' : 'high'}
          note={t(`${comp.met} من ${comp.done} حالات محلولة`, `${comp.met} of ${comp.done} resolved cases`)} /></li>
      </ul>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="space-y-6">
        <Card>
          <CardHeader title={t('الحالات المفتوحة', 'Open cases')} icon={<FileText className="size-5" aria-hidden />}
            action={<Link to="/government/cases" className="text-sm font-semibold text-teal-600 underline-offset-4 hover:underline">{t('كل الحالات', 'All cases')}</Link>} />
          {open.length ? (
            <ul className="divide-y divide-line px-5 pb-3">
              {open.map((c) => {
                const p = slaProgress(c, now)!;
                const site = entity.sites.find((x) => x.id === c.gov!.siteId);
                return (
                  <li key={c.id}>
                    <Link to={`/government/cases/${c.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 py-3 hover:bg-sky-50">
                      <span className="ltr-text num text-sm font-bold text-teal-600" dir="ltr">{c.id}</span>
                      <span className="min-w-0 flex-1 truncate font-bold text-navy">{site ? l(site.name) : c.summary.title}<span className="ms-2 text-sm font-normal text-ink-muted">· {l(orgName(s, c.summary.providerId!))}</span></span>
                      <PriorityBadge level={c.priority.level} />
                      <span className={cn('num text-sm font-semibold', p.breached ? 'text-critical' : p.alert ? 'text-high' : 'text-ink-muted')}>
                        {t(`${Math.min(999, Math.round(p.used * 100))}% من المهلة`, `${Math.min(999, Math.round(p.used * 100))}% of SLA`)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : <EmptyState icon={<CheckCircle2 className="size-6" />} title={t('لا توجد حالات مفتوحة', 'No open cases')} />}
        </Card>
        <ProviderRanking entity={entity} cases={cases} now={now} />
        </div>
        <Card>
          <CardHeader title={t('حالة المواقع', 'Site status')} icon={<MapPin className="size-5" aria-hidden />}
            action={<Link to="/government/sites" className="text-sm font-semibold text-teal-600 underline-offset-4 hover:underline">{t('مواقع الجهة', 'Entity sites')}</Link>} />
          <ul className="space-y-2 px-5">
            {entity.sites.map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2.5">
                <span><span className="block font-bold text-navy">{l(x.name)}</span><span className="text-sm text-ink-muted">{l(REGIONS[x.region])}</span></span>
                <SiteBadge status={siteStatus(s, entity.id, x).status} />
              </li>
            ))}
          </ul>
          <p className="px-5 pt-3 pb-5 text-xs text-ink-muted">{t(`آخر تحديث ${new Date(now).toLocaleTimeString(prefs.lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit' })}`, `Updated ${new Date(now).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`)}</p>
        </Card>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- sites */
/** Real street map (Leaflet), loaded only on this page. */
const SitesMap = lazy(() => import('./SitesMap'));

function SiteCard({ site, entity, s, provider }: { site: GovSite; entity: GovEntity; s: AppState; provider: string }) {
  const { t, l } = usePrefs();
  const st = siteStatus(s, entity.id, site);
  const services = provider ? site.services.filter((v) => v.providerId === provider) : site.services;
  return (
    <Card as="article" className="min-w-0 p-5" aria-labelledby={`site-${site.id}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id={`site-${site.id}`} className="text-lg font-bold text-navy">{l(site.name)}</h2>
          <p className="flex flex-wrap items-center gap-x-3 text-sm text-ink-muted">
            <span className="inline-flex items-center gap-1"><MapPin className="size-4" aria-hidden />{l(site.district)} · {l(REGIONS[site.region])}</span>
            <span className="inline-flex items-center gap-1"><Users className="size-4" aria-hidden /><span className="num">{site.users.toLocaleString('en')}</span> {t('مستخدم', 'users')}</span>
          </p>
        </div>
        <SiteBadge status={st.status} />
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[26rem] text-sm">
          <caption className="sr-only">{t(`خدمات ${l(site.name)}`, `Services of ${l(site.name)}`)}</caption>
          <thead><tr className="border-b border-line text-start text-ink-muted">
            <th scope="col" className="py-2 text-start font-semibold">{t('الخدمة', 'Service')}</th>
            <th scope="col" className="py-2 text-start font-semibold">{t('المزود', 'Provider')}</th>
            <th scope="col" className="py-2 text-start font-semibold">{t('العقد', 'Contract')}</th>
            <th scope="col" className="py-2 text-start font-semibold">{t('الحالة', 'Status')}</th>
          </tr></thead>
          <tbody className="divide-y divide-line">
            {services.map((v) => {
              const ct = entity.contracts.find((c) => c.id === v.contractId);
              return (
                <tr key={v.id}>
                  <th scope="row" className="py-2.5 text-start font-bold text-navy">{l(GOV_SERVICES[v.kind])}</th>
                  <td className="py-2.5">{l(orgName(s, v.providerId))}</td>
                  <td className="py-2.5"><span className="ltr-text num" dir="ltr">{v.contractId}</span>{ct && <span className="block text-xs text-ink-muted">{t(`إصلاح خلال ${arHours(ct.slaHours)}`, `Repair within ${ct.slaHours} h`)}</span>}</td>
                  <td className="py-2.5"><SiteBadge status={st.byService[v.id]} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export function GovSites() {
  const { t, l } = usePrefs();
  const { s, entity } = useGov();
  const [provider, setProvider] = useState('');
  if (!entity) return <NoEntity />;
  const sites = provider ? entity.sites.filter((x) => x.services.some((v) => v.providerId === provider)) : entity.sites;
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={l(entity.name)} title={t('مواقع الجهة', 'Entity sites')}
        sub={t('الخدمات المتعاقد عليها في كل موقع ومزودها وحالتها الآن.', 'The contracted services at each site, their provider and current status.')} />
      <ProviderFilter providers={entityProviders(entity)} value={provider} onChange={setProvider} />
      <p className="sr-only" aria-live="polite">{t(`${sites.length} مواقع معروضة`, `${sites.length} sites shown`)}</p>
      <Card>
        <CardHeader title={t('الخريطة', 'Map')} icon={<MapPin className="size-5" aria-hidden />}
          sub={t('اضغط على أي موقع لعرض خدماته وحالته. انقر على الخريطة لتفعيل التكبير بعجلة الفأرة.', 'Select a site to see its services and status. Click the map to enable scroll-wheel zoom.')} />
        <div className="px-5 pb-5">
          <Suspense fallback={<div className="grid h-[320px] place-items-center rounded-2xl border border-line bg-canvas text-sm text-ink-muted md:h-[420px]" role="status">{t('جارٍ تحميل الخريطة…', 'Loading map…')}</div>}>
            <SitesMap entity={entity} s={s} provider={provider} />
          </Suspense>
        </div>
      </Card>
      <div className="grid gap-4 xl:grid-cols-2">{sites.map((x) => <SiteCard key={x.id} site={x} entity={entity} s={s} provider={provider} />)}</div>
    </div>
  );
}

/* --------------------------------------------------------------- reports */
export function GovReports() {
  const { t, l, prefs, announce } = usePrefs();
  const { s, entity, cases } = useGov();
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  if (!entity) return <NoEntity />;
  const ar = prefs.lang === 'ar';
  const resolved = cases.filter((c) => c.resolution);
  const avg = resolved.length ? resolved.reduce((n, c) => n + hours(new Date(c.resolution!.at).getTime() - new Date(c.createdAt).getTime()), 0) / resolved.length : 0;
  const comp = compliance(cases);
  const perSite = entity.sites.map((x) => ({ label: l(x.name), value: cases.filter((c) => c.gov!.siteId === x.id).length, tone: 'navy' as const }));
  const types = new Map<string, number>();
  for (const c of cases) {
    const k = `${l(GOV_SERVICES[c.gov!.serviceKind])} — ${c.gov!.outage === 'full' ? t('انقطاع كامل', 'full outage') : t('انقطاع جزئي', 'partial outage')}`;
    types.set(k, (types.get(k) ?? 0) + 1);
  }
  const perType = [...types.entries()].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value, tone: 'teal' as const }));
  const providers = [...new Set(cases.map((c) => c.summary.providerId!))].map((p) => {
    const cp = compliance(cases.filter((c) => c.summary.providerId === p));
    return { label: l(orgName(s, p)), value: cp.pct, tone: cp.pct >= 90 ? 'teal' as const : 'high' as const, note: t(`${cp.met} من ${cp.done} ضمن المهلة`, `${cp.met} of ${cp.done} within SLA`) };
  });

  const onExport = async () => {
    if (!ref.current) return;
    setBusy(true); setMsg('');
    try {
      await exportPdf(ref.current, `${entity.code}-connectivity-report.pdf`);
      announce(t('تم تجهيز ملف التقرير', 'The report file is ready'));
    } catch { setMsg(t('تعذّر إنشاء الملف. حاول مرة أخرى.', 'Could not create the file. Please try again.')); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={l(entity.name)} title={t('التقارير', 'Reports')} sub={t('أداء مزودي الخدمة مع مواقع الجهة وفق العقود.', 'Provider performance at the entity’s sites against the contracts.')}
        actions={<button type="button" onClick={onExport} disabled={busy} aria-busy={busy} className="pp-action"><Download aria-hidden />{busy ? t('جارٍ التجهيز…', 'Preparing…') : t('تصدير PDF', 'Export PDF')}</button>} />
      {msg && <p role="alert" className="text-sm font-semibold text-critical">{msg}</p>}
      <div ref={ref} className="space-y-6 bg-canvas p-1">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <li><Stat label={t('متوسط زمن الحل', 'Average resolution time')} value={<span className="num">{fmtH(avg, ar)}</span>} icon={<AlarmClock className="size-5" aria-hidden />} note={t(`من ${resolved.length} حالات محلولة`, `Across ${resolved.length} resolved cases`)} /></li>
          <li><Stat label={t('نسبة الالتزام بمهل العقود', 'Contract SLA compliance')} value={<span className="num">{comp.pct}%</span>} icon={<CheckCircle2 className="size-5" aria-hidden />} tone={comp.pct >= 90 ? 'success' : 'high'} /></li>
          <li><Stat label={t('إجمالي الحالات', 'Total cases')} value={<span className="num">{cases.length}</span>} icon={<FileText className="size-5" aria-hidden />} /></li>
          <li><Stat label={t('حوادث مجمّعة', 'Grouped incidents')} value={<span className="num">{new Set(cases.map((c) => c.incidentId).filter(Boolean)).size}</span>} icon={<Network className="size-5" aria-hidden />} /></li>
        </ul>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card><CardHeader title={t('الحالات حسب الموقع', 'Cases per site')} icon={<MapPin className="size-5" aria-hidden />} /><div className="px-5 pb-5"><HBars items={perSite} label={t('الحالات حسب الموقع', 'Cases per site')} /></div></Card>
          <Card><CardHeader title={t('أكثر أنواع الأعطال تكرارًا', 'Most frequent issue types')} icon={<BarChart3 className="size-5" aria-hidden />} /><div className="px-5 pb-5"><HBars items={perType} label={t('أنواع الأعطال', 'Issue types')} /></div></Card>
          <Card className="lg:col-span-2"><CardHeader title={t('التزام كل مزود بمهلة العقد', 'Each provider’s SLA compliance')} icon={<CheckCircle2 className="size-5" aria-hidden />} />
            <div className="px-5 pb-5"><HBars items={providers} max={100} format={(v) => `${v}%`} label={t('التزام المزودين', 'Provider compliance')} /></div></Card>
        </div>
        <Card>
          <CardHeader title={t('سجل الحالات', 'Case log')} icon={<FileText className="size-5" aria-hidden />} />
          <div className="overflow-x-auto px-5 pb-5">
            <table className="w-full min-w-[36rem] text-sm">
              <thead><tr className="border-b border-line text-ink-muted">
                <th scope="col" className="py-2 text-start font-semibold">{t('رقم الحالة', 'Case No.')}</th>
                <th scope="col" className="py-2 text-start font-semibold">{t('الموقع', 'Site')}</th>
                <th scope="col" className="py-2 text-start font-semibold">{t('المزود', 'Provider')}</th>
                <th scope="col" className="py-2 text-start font-semibold">{t('الحالة', 'Status')}</th>
                <th scope="col" className="py-2 text-start font-semibold">{t('المهلة', 'SLA')}</th>
              </tr></thead>
              <tbody className="divide-y divide-line">
                {cases.map((c) => {
                  const p = slaProgress(c)!;
                  return (
                    <tr key={c.id}>
                      <th scope="row" className="py-2 text-start"><Link to={`/government/cases/${c.id}`} className="ltr-text num font-bold text-teal-600 underline-offset-4 hover:underline" dir="ltr">{c.id}</Link></th>
                      <td className="py-2">{l(entity.sites.find((x) => x.id === c.gov!.siteId)?.name ?? { ar: '—', en: '—' })}</td>
                      <td className="py-2">{l(orgName(s, c.summary.providerId!))}</td>
                      <td className="py-2"><StatusBadge status={c.status} /></td>
                      <td className="py-2 num">{c.resolution ? (p.met ? t('ضمن المهلة', 'Within SLA') : t('متجاوزة', 'Exceeded')) : `${Math.round(p.used * 100)}%`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}

/* ------------------------------------------------------- provider comparison */
type MetricKey = 'avgResolveH' | 'compliance' | 'total' | 'critResponseH' | 'resolved' | 'open';
type Metric = { key: MetricKey; ar: string; en: string; better: 'low' | 'high' | null; Icon: typeof Timer; fmt: (v: number, ar: boolean) => string; chart: boolean };
const METRICS: Metric[] = [
  { key: 'avgResolveH', ar: 'متوسط زمن الحل', en: 'Average resolution time', better: 'low', Icon: AlarmClock, fmt: (v, ar) => fmtH(v, ar), chart: true },
  { key: 'compliance', ar: 'نسبة الالتزام بمهل العقد', en: 'SLA compliance', better: 'high', Icon: CheckCircle2, fmt: (v) => `${v}%`, chart: true },
  { key: 'total', ar: 'عدد الحوادث', en: 'Number of incidents', better: 'low', Icon: AlertTriangle, fmt: (v) => String(v), chart: true },
  { key: 'critResponseH', ar: 'زمن الاستجابة للحالات الحرجة', en: 'Critical-case response time', better: 'low', Icon: Timer, fmt: (v, ar) => fmtH(v, ar), chart: true },
  { key: 'resolved', ar: 'الحالات المحلولة', en: 'Resolved cases', better: null, Icon: CheckCircle2, fmt: (v) => String(v), chart: false },
  { key: 'open', ar: 'الحالات المفتوحة', en: 'Open cases', better: null, Icon: AlertTriangle, fmt: (v) => String(v), chart: false },
];
const QUARTER_MS = 90 * 24 * 3600_000;
/** Overall rating from contract-SLA compliance (same thresholds as the regulator's performance levels). */
type Rating = 'excellent' | 'good' | 'below';
const RATING = (pct: number | null): Rating | null => (pct === null ? null : pct >= 85 ? 'excellent' : pct >= 75 ? 'good' : 'below');
const RATING_UI = {
  excellent: { ar: 'متميز', en: 'Excellent', tone: 'success' as const },
  good: { ar: 'جيد', en: 'Good', tone: 'teal' as const },
  below: { ar: 'دون المستهدف', en: 'Below target', tone: 'critical' as const },
};

/**
 * مقارنة المزودين — a neutral, side-by-side view of every provider serving this entity, measured only
 * against the entity's own cases and contract SLAs (last 90 days). Table, charts and mobile cards all read
 * the same rounded values, so the "best" provider is always the same everywhere.
 */
export function GovProviders() {
  const { t, l, prefs, announce } = usePrefs();
  const { s, entity, cases } = useGov();
  const now = useNow(60_000);
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  if (!entity) return <NoEntity />;
  const ar = prefs.lang === 'ar';
  const from = now - QUARTER_MS;
  const round = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);
  const rows = entityProviders(entity).map((p) => {
    const st = providerStats(cases, p, from);
    const vals: Record<MetricKey, number | null> = {
      avgResolveH: round(st.avgResolveH), compliance: st.compliance, total: st.total, critResponseH: round(st.critResponseH), resolved: st.resolved, open: st.open,
    };
    return { p, name: l(orgName(s, p)), contract: entity.contracts.find((c) => c.providerId === p)!, vals, rating: RATING(st.compliance) };
  });
  const bestOf = (m: Metric) => {
    if (!m.better || rows.length < 2) return null;
    const vs = rows.map((r) => r.vals[m.key]).filter((v): v is number => v !== null);
    return vs.length ? (m.better === 'low' ? Math.min(...vs) : Math.max(...vs)) : null;
  };
  const isBest = (m: Metric, v: number | null) => v !== null && v === bestOf(m);
  const period = `${new Date(from).toLocaleDateString('en-GB')} – ${new Date(now).toLocaleDateString('en-GB')}`;
  const bestBadge = <Badge tone="teal">{t('الأفضل', 'Best')}</Badge>;
  const cell = (m: Metric, v: number | null) => (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className={cn('num text-base', isBest(m, v) ? 'font-bold text-teal-700' : 'font-semibold text-navy')}>{v === null ? '—' : m.fmt(v, ar)}</span>
      {isBest(m, v) && bestBadge}
    </span>
  );
  const rating = (r: (typeof rows)[number]) => r.rating ? <Badge tone={RATING_UI[r.rating].tone}>{t(RATING_UI[r.rating].ar, RATING_UI[r.rating].en)}</Badge> : <span className="text-ink-muted">—</span>;

  const onExport = async () => {
    if (!ref.current) return;
    setBusy(true); setMsg('');
    try {
      await exportPdf(ref.current, `${entity.code}-provider-performance-contract-renewal.pdf`);
      announce(t('تم تجهيز تقرير الأداء', 'The performance report is ready'));
    } catch { setMsg(t('تعذّر إنشاء الملف. حاول مرة أخرى.', 'Could not create the file. Please try again.')); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={l(entity.name)} title={t('مقارنة المزودين', 'Provider comparison')}
        sub={t('مقارنة محايدة بين كل المزودين الذين يخدمون الجهة، من حالات الجهة نفسها ووفق مهل العقود.', 'A neutral comparison of every provider serving the entity, from the entity’s own cases and contract SLAs.')}
        actions={<button type="button" onClick={onExport} disabled={busy} aria-busy={busy} className="pp-action"><Download aria-hidden />{busy ? t('جارٍ التجهيز…', 'Preparing…') : t('تصدير تقرير الأداء لتجديد العقد (PDF)', 'Export performance report for contract renewal (PDF)')}</button>} />
      {msg && <p role="alert" className="text-sm font-semibold text-critical">{msg}</p>}

      <div ref={ref} className="space-y-6 bg-canvas p-1">
        <Alert tone="info" title={t('تقرير محايد يُستخدم عند تجديد العقود وطرح المنافسات', 'A neutral report for contract renewals and tenders')}>
          {t(`الفترة: آخر 90 يومًا (${period}). تُحسب كل المؤشرات من حالات الجهة ومهل عقودها فقط، ولا يتأثر الترتيب بأي اعتبار تجاري.`,
            `Period: last 90 days (${period}). Every figure comes only from the entity’s cases and contract SLAs; no commercial factor affects it.`)}
        </Alert>

        <Card aria-labelledby="cmp-title">
          <div className="px-5 pt-5 pb-3">
            <h2 id="cmp-title" className="flex items-center gap-2 text-lg font-bold text-navy"><Scale className="size-5 text-teal-600" aria-hidden />{t('مقارنة المزودين · آخر 90 يوم', 'Provider comparison · last 90 days')}</h2>
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-ink-muted">
              <span className="font-semibold">{t('العقود:', 'Contracts:')}</span>
              {rows.map((r) => (
                <span key={r.p} className="whitespace-nowrap">{r.name}: <span className="num" dir="ltr">{r.contract.id}</span> · {t(`إصلاح خلال ${arHours(r.contract.slaHours)}`, `repair within ${r.contract.slaHours} h`)}</span>
              ))}
            </p>
          </div>

          {/* ≥481px: one table, all providers as columns */}
          <div className="hidden overflow-x-auto px-5 pb-5 min-[481px]:block">
            <table className="w-full min-w-[34rem] text-sm">
              <caption className="sr-only">{t('مقارنة المزودين حسب المؤشرات', 'Providers compared by metric')}</caption>
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="py-2.5 text-start font-semibold text-ink-muted">{t('المؤشر', 'Metric')}</th>
                  {rows.map((r) => (
                    <th key={r.p} scope="col" className="py-2.5 text-start">
                      <span className="inline-flex items-center gap-2 font-bold text-navy"><EntityLogo id={r.p} />{r.name}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {METRICS.map((m) => (
                  <tr key={m.key}>
                    <th scope="row" className="py-3 text-start font-semibold text-ink">{t(m.ar, m.en)}
                      {m.better && <span className="block text-xs font-normal text-ink-muted">{m.better === 'low' ? t('الأقل أفضل', 'Lower is better') : t('الأعلى أفضل', 'Higher is better')}</span>}
                    </th>
                    {rows.map((r) => <td key={r.p} className="py-3">{cell(m, r.vals[m.key])}</td>)}
                  </tr>
                ))}
                <tr className="bg-canvas/60">
                  <th scope="row" className="py-3 text-start font-bold text-navy">{t('التقييم العام', 'Overall rating')}</th>
                  {rows.map((r) => <td key={r.p} className="py-3">{rating(r)}</td>)}
                </tr>
              </tbody>
            </table>
          </div>

          {/* ≤480px: one card per provider, stacked */}
          <ul className="space-y-3 px-4 pb-4 min-[481px]:hidden">
            {rows.map((r) => (
              <li key={r.p} className="rounded-xl border border-line p-4">
                <h3 className="flex items-center gap-2 font-bold text-navy"><EntityLogo id={r.p} size="md" />{r.name}</h3>
                <dl className="mt-3 divide-y divide-line">
                  {METRICS.map((m) => (
                    <div key={m.key} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
                      <dt className="text-sm text-ink-muted">{t(m.ar, m.en)}</dt>
                      <dd>{cell(m, r.vals[m.key])}</dd>
                    </div>
                  ))}
                  <div className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-sm font-bold text-navy">{t('التقييم العام', 'Overall rating')}</dt>
                    <dd>{rating(r)}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
          <p className="border-t border-line px-5 py-3 text-xs text-ink-muted">{t('التقييم العام من نسبة الالتزام بمهل العقد: متميز 85% فأعلى، جيد 75–84%، دون المستهدف أقل من 75%.', 'Overall rating from SLA compliance: Excellent 85%+, Good 75–84%, Below target under 75%.')}</p>
        </Card>

        {/* one simple bar chart per metric — same rounded values and the same "best" as the table */}
        <div className="grid gap-6 lg:grid-cols-2">
          {METRICS.filter((m) => m.chart).map((m) => (
            <Card key={m.key}>
              <CardHeader title={t(m.ar, m.en)} icon={<m.Icon className="size-5" aria-hidden />} sub={m.better === 'low' ? t('الأقل أفضل', 'Lower is better') : t('الأعلى أفضل', 'Higher is better')} />
              <div className="px-5 pb-5">
                <HBars label={t(m.ar, m.en)} max={m.key === 'compliance' ? 100 : undefined} format={(v) => m.fmt(v, ar)}
                  items={rows.map((r) => {
                    const v = r.vals[m.key];
                    return { label: r.name, value: v ?? 0, tone: isBest(m, v) ? 'teal' as const : 'navy' as const,
                      note: v === null ? t('لا توجد بيانات كافية', 'Not enough data') : isBest(m, v) ? t('الأفضل في هذا المؤشر', 'Best on this metric') : undefined };
                  })} />
              </div>
            </Card>
          ))}
        </div>
        <p className="text-xs text-ink-muted">{t('زمن الاستجابة = من رفع الحالة حتى استلامها من المزود، للحالات المصنفة خدمة حرجة. نموذج أولي — المزودون والعقود خيالية.', 'Response time = from raising the case to the provider accepting it, for critical-service cases. Prototype — providers and contracts are fictional.')}</p>
      </div>
    </div>
  );
}
