import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { Circle, MapContainer, Marker, Polyline, Popup, ScaleControl, TileLayer, ZoomControl, useMap, useMapEvents } from 'react-leaflet';
import { usePrefs } from '../../app/providers';
import { orgName } from '../../services/mock/caseOps';
import { siteStatus, type SiteStatus } from '../../services/mock/govOps';
import { GOV_SERVICES } from '../../lib/labels';
import { Badge } from '../../components/ui';
import { cn } from '../../lib/utils';
import { LEVEL_NAME } from '../../services/intelligence/levels';
import type { AppState, CaseRecord, GovEntity, GovSite } from '../../types';

/**
 * مواقع الجهة — real street map (Leaflet + OpenStreetMap standard tiles, © OpenStreetMap contributors).
 * CARTO basemaps now return an "API KEY REQUIRED" placeholder (HTTP 200), so they were replaced. The OSM tile
 * server is free under the OSMF Tile Usage Policy (attribution, light use, no SLA) — fine for this prototype; a
 * production deployment needs its own or a commercial tile service.
 * Sites are fictional, placed in real Riyadh districts. If the tiles cannot load (offline), the same view is
 * drawn locally with the same markers and statuses (no map tiles are stored in the app).
 */
const PIN: Record<SiteStatus, string> = { down: '#A3262A', degraded: '#C2611F', up: '#1F7A5A' };
const STATUS_TEXT: Record<SiteStatus, { ar: string; en: string; tone: 'critical' | 'high' | 'success' }> = {
  down: { ar: 'متوقف', en: 'Down', tone: 'critical' },
  degraded: { ar: 'متأثر', en: 'Affected', tone: 'high' },
  up: { ar: 'يعمل', en: 'Operating', tone: 'success' },
};
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const BUILDING = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/></svg>';
const esc = (x: string) => x.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

interface SiteView { site: GovSite; status: SiteStatus; dim: boolean; side: 'left' | 'right'; openCase?: CaseRecord; byService: Record<string, SiteStatus> }
interface Incident { providerId: string; sites: GovSite[]; dim: boolean }

function useSiteViews(entity: GovEntity, s: AppState, provider: string) {
  return useMemo(() => {
    const lngs = entity.sites.map((x) => x.geo.lng);
    const mid = (Math.min(...lngs) + Math.max(...lngs)) / 2;
    const open = s.cases.filter((c) => c.gov?.entityId === entity.id && c.status !== 'resolved').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const views: SiteView[] = entity.sites.map((site) => {
      const st = siteStatus(s, entity.id, site);
      return { site, status: st.status, byService: st.byService, dim: !!provider && !site.services.some((v) => v.providerId === provider),
        side: site.geo.lng < mid ? 'right' : 'left' /* name card points inward, never off the map edge */, openCase: open.find((c) => c.gov!.siteId === site.id) };
    });
    // one provider outage hitting several sites = one incident
    const byProvider = new Map<string, Set<string>>();
    for (const c of open) if (c.summary.providerId) byProvider.set(c.summary.providerId, (byProvider.get(c.summary.providerId) ?? new Set()).add(c.gov!.siteId));
    const incidents: Incident[] = [...byProvider].filter(([, ids]) => ids.size > 1).map(([providerId, ids]) => ({
      providerId, dim: !!provider && provider !== providerId,
      sites: entity.sites.filter((x) => ids.has(x.id)).sort((a, b) => a.geo.lng - b.geo.lng),
    }));
    return { views, incidents };
  }, [entity, s, provider]);
}

function backupText(v: SiteView, t: (ar: string, en: string) => string) {
  const b = v.site.services.find((x) => x.kind === 'backup');
  if (!b) return t('لا يوجد اتصال احتياطي', 'No backup connection');
  if (v.byService[b.id] !== 'up') return t('الاتصال الاحتياطي متأثر', 'Backup connection affected');
  if (v.openCase?.gov?.backup === 'yes') return t('الاحتياطي يعمل ويغطي الموقع', 'Backup is running and covering the site');
  if (v.openCase?.gov?.backup === 'no') return t('الاحتياطي لم يعمل', 'Backup did not take over');
  return t('جاهز', 'Ready');
}

/** Popup / fallback card content. */
function SiteCardBody({ v, s }: { v: SiteView; s: AppState }) {
  const { t, l, prefs } = usePrefs();
  const st = STATUS_TEXT[v.status];
  return (
    <div dir={prefs.lang === 'ar' ? 'rtl' : 'ltr'} className="w-60 text-start font-[inherit] text-ink">
      <p className="text-base font-bold text-navy">{l(v.site.name)}</p>
      <p className="text-xs text-ink-muted">{l(v.site.district)} · {t('الرياض', 'Riyadh')}</p>
      <div className="mt-2"><Badge tone={st.tone}>{t(st.ar, st.en)}</Badge></div>
      <ul className="mt-2.5 space-y-1 text-sm">
        {v.site.services.map((x) => (
          <li key={x.id} className="flex items-center justify-between gap-2">
            <span><span className="font-semibold">{l(GOV_SERVICES[x.kind])}:</span> {l(orgName(s, x.providerId))}</span>
            <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: PIN[v.byService[x.id]] }} />
            <span className="sr-only">{t(STATUS_TEXT[v.byService[x.id]].ar, STATUS_TEXT[v.byService[x.id]].en)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm"><span className="text-ink-muted">{t('جاهزية الاحتياطي: ', 'Backup readiness: ')}</span>{backupText(v, t)}</p>
      {v.openCase ? (
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5">
          <span className="text-sm"><span className="text-ink-muted">{t('الحالة المفتوحة: ', 'Open case: ')}</span><span className="num font-bold" dir="ltr">{v.openCase.id}</span></span>
          <Link to={`/government/cases/${v.openCase.id}`} className="rounded-md bg-navy px-3 py-1.5 text-xs font-semibold text-white! hover:bg-navy-700">{t('عرض الحالة', 'View case')}</Link>
        </div>
      ) : <p className="mt-3 border-t border-line pt-2.5 text-sm text-ink-muted">{t('لا توجد حالة مفتوحة', 'No open case')}</p>}
    </div>
  );
}

function pinHtml(v: SiteView, name: string, selected = false) {
  const pulse = v.status !== 'up';
  return `<span class="site-pin${pulse ? ' site-pin--pulse' : ''}${v.dim ? ' site-pin--dim' : ''}${selected ? ' site-pin--selected' : ''}" style="--pin:${PIN[v.status]}">`
    + `<span class="site-pin__dot">${BUILDING}</span><span class="site-pin__label site-pin__label--${v.side}">${esc(name)}</span></span>`;
}

/** Label position: middle of the longest segment, so it never sits on a site marker. */
function labelAt(i: Incident): [number, number] {
  let best: [number, number] = [i.sites[0].geo.lat, i.sites[0].geo.lng], len = -1;
  for (let k = 1; k < i.sites.length; k++) {
    const a = i.sites[k - 1].geo, b = i.sites[k].geo;
    const d = Math.hypot(a.lat - b.lat, a.lng - b.lng);
    if (d > len) { len = d; best = [(a.lat + b.lat) / 2, (a.lng + b.lng) / 2]; }
  }
  return best;
}

function FitAll({ sites }: { sites: GovSite[] }) {
  const map = useMap();
  useEffect(() => {
    const fit = () => map.fitBounds(L.latLngBounds(sites.map((x) => [x.geo.lat, x.geo.lng])), { padding: [48, 48] });
    fit();
    // keep all sites in view when the container changes size (rotation, window resize)
    let w = map.getContainer().clientWidth;
    const ro = new ResizeObserver(() => { const nw = map.getContainer().clientWidth; if (Math.abs(nw - w) > 40) { w = nw; map.invalidateSize(); fit(); } });
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map, sites]);
  return null;
}
/** Scroll-wheel zoom stays off until the user clicks the map (no accidental zoom while scrolling the page). */
function WheelOnClick() {
  const map = useMapEvents({ click: () => map.scrollWheelZoom.enable(), mouseout: () => map.scrollWheelZoom.disable() });
  return null;
}

/** Optional WASL Intelligence overlay: forecast risk level per site (drawn as a ring, never as a status). */
export type RiskOverlay = Record<string, { level: 'watch' | 'elevated' | 'high'; label: string }>;
const RISK_RING = { watch: '#0d4566', elevated: '#a64a07', high: '#b42318' } as const;
const RING_M = { watch: 450, elevated: 650, high: 850 } as const;
const RING_PX = { watch: 44, elevated: 58, high: 72 } as const;

/** `?map=offline` forces the offline view (for demos and testing without network). */
const forcedOffline = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('map') === 'offline';

export default function SitesMap({ entity, s, provider, risks, selected, onSelect }: {
  entity: GovEntity; s: AppState; provider: string; risks?: RiskOverlay;
  /** highlighted site (e.g. the one whose details are open) */ selected?: string;
  /** called when the user picks a site on the map */ onSelect?: (siteId: string) => void;
}) {
  const { t, l } = usePrefs();
  const { views, incidents } = useSiteViews(entity, s, provider);
  const [failed, setFailed] = useState(() => forcedOffline() || (typeof navigator !== 'undefined' && navigator.onLine === false));
  const loaded = useRef(0), errors = useRef(0);
  useEffect(() => {
    // no tile within 10 s → treat the basemap as unavailable
    const id = window.setTimeout(() => { if (!loaded.current) setFailed(true); }, 10_000);
    return () => window.clearTimeout(id);
  }, []);
  const incidentLabel = (i: Incident) => t(`حادثة مشتركة · ${l(orgName(s, i.providerId))}`, `Shared incident · ${l(orgName(s, i.providerId))}`);
  // isolate: Leaflet panes use z-index 400+; keep them inside the map so they never cover the sticky header
  const box = 'relative isolate h-[320px] overflow-hidden rounded-2xl border border-line md:h-[420px]';
  const levelName = (k: keyof typeof RISK_RING) => t(LEVEL_NAME[k].ar, LEVEL_NAME[k].en);

  return (
    <figure>
      {failed ? <FallbackMap views={views} incidents={incidents} s={s} label={incidentLabel} className={box} risks={risks} selected={selected} onSelect={onSelect} /> : (
        <div className={box} dir="ltr">
          <MapContainer center={[24.7, 46.72]} zoom={12} zoomSnap={0.25} zoomControl={false} scrollWheelZoom={false} className="h-full w-full" attributionControl>
            <TileLayer url={TILES} attribution={ATTRIBUTION} maxZoom={19} className="basemap-soft"
              eventHandlers={{ tileload: () => { loaded.current++; }, tileerror: () => { errors.current++; if (errors.current >= 4 && !loaded.current) setFailed(true); } }} />
            <ZoomControl position="topleft" zoomInTitle={t('تكبير', 'Zoom in')} zoomOutTitle={t('تصغير', 'Zoom out')} />
            <ScaleControl position="bottomleft" imperial={false} />
            <FitAll sites={entity.sites} />
            <WheelOnClick />
            {incidents.map((i) => (
              <Polyline key={i.providerId} positions={i.sites.map((x) => [x.geo.lat, x.geo.lng] as [number, number])}
                pathOptions={{ color: PIN.down, weight: 2, dashArray: '6 6', opacity: i.dim ? 0.25 : 0.8 }} />
            ))}
            {incidents.map((i) => (
              <Marker key={`lbl-${i.providerId}`} position={labelAt(i)} interactive={false} keyboard={false} opacity={i.dim ? 0.4 : 1} zIndexOffset={-200}
                icon={L.divIcon({ className: 'incident-label-icon', html: `<span class="incident-label">${esc(incidentLabel(i))}</span>`, iconSize: [0, 0] })} />
            ))}
            {risks && entity.sites.filter((x) => risks[x.id]).map((x) => (
              <Circle key={`risk-${x.id}`} center={[x.geo.lat, x.geo.lng]} radius={RING_M[risks[x.id].level]} interactive={false}
                pathOptions={{ color: RISK_RING[risks[x.id].level], weight: 2, dashArray: '2 6', fillColor: RISK_RING[risks[x.id].level], fillOpacity: 0.08 }} />
            ))}
            {views.map((v) => (
              <Marker key={v.site.id} position={[v.site.geo.lat, v.site.geo.lng]} title={`${l(v.site.name)} — ${t(STATUS_TEXT[v.status].ar, STATUS_TEXT[v.status].en)}`}
                alt={l(v.site.name)} riseOnHover zIndexOffset={v.site.id === selected ? 300 : v.dim ? -100 : v.status === 'up' ? 0 : 100}
                eventHandlers={onSelect ? { click: () => onSelect(v.site.id) } : undefined}
                icon={L.divIcon({ className: 'site-pin-icon', html: pinHtml(v, l(v.site.name), v.site.id === selected), iconSize: [32, 32], iconAnchor: [16, 16], popupAnchor: [0, -18] })}>
                <Popup minWidth={240} maxWidth={280}><SiteCardBody v={v} s={s} /></Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      )}
      <figcaption className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <p className="mb-1 text-xs font-semibold text-ink-muted">{t('لون الدبوس — الحالة الفعلية الآن', 'Pin colour — actual status now')}</p>
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            {(['down', 'degraded', 'up'] as SiteStatus[]).map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-full border-2 border-white shadow" style={{ background: PIN[k] }} />{t(STATUS_TEXT[k].ar, STATUS_TEXT[k].en)}</span>
            ))}
          </p>
        </div>
        {risks && (
          <div>
            <p className="mb-1 text-xs font-semibold text-ink-muted">{t('الحلقة المتقطعة — الخطر المتوقع (تقييم وليس حالة)', 'Dashed ring — forecast risk (an assessment, not a status)')}</p>
            <p className="flex flex-wrap gap-x-4 gap-y-1">
              {(['watch', 'elevated', 'high'] as const).map((k) => (
                <span key={k} className="inline-flex items-center gap-1.5"><span aria-hidden className="size-3.5 rounded-full border-2 border-dashed" style={{ borderColor: RISK_RING[k] }} />{levelName(k)}</span>
              ))}
            </p>
          </div>
        )}
        {incidents.length > 0 && (
          <p className="flex items-start gap-1.5 text-xs text-ink-muted sm:col-span-2">
            <span aria-hidden className="mt-1.5 w-6 shrink-0 border-t-2 border-dashed" style={{ borderColor: PIN.down }} />
            {t('الخط المتقطع يربط مواقع متأثرة بحادثة واحدة لدى المزود نفسه — وليس مسار كابل فعليًا.', 'A dashed line links sites hit by one incident at the same provider — it is not a physical cable route.')}
          </p>
        )}
        <p className="text-xs text-ink-muted sm:col-span-2">{t('المواقع افتراضية في أحياء حقيقية بالرياض.', 'The sites are fictional, placed in real Riyadh districts.')}{onSelect && t(' اختر دبوسًا لعرض تفاصيل الموقع.', ' Choose a pin to see the site’s details.')}</p>
      </figcaption>
    </figure>
  );
}

/** Offline view: same sites, statuses, risk rings, incident links and selection, drawn on a plain panel (no map tiles). */
function FallbackMap({ views, incidents, s, label, className, risks, selected, onSelect }: {
  views: SiteView[]; incidents: Incident[]; s: AppState; label: (i: Incident) => string; className: string;
  risks?: RiskOverlay; selected?: string; onSelect?: (id: string) => void;
}) {
  const { t, l } = usePrefs();
  const [sel, setSel] = useState<string | null>(null);
  const lats = views.map((v) => v.site.geo.lat), lngs = views.map((v) => v.site.geo.lng);
  const [la0, la1, lo0, lo1] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const pos = (g: { lat: number; lng: number }) => ({ x: 15 + ((g.lng - lo0) / (lo1 - lo0 || 1)) * 70, y: 82 - ((g.lat - la0) / (la1 - la0 || 1)) * 64 });
  // scale bar: the 70 % of the width spans (lo1 - lo0) degrees of longitude
  const kmAcross = (lo1 - lo0) * 111.32 * Math.cos(((la0 + la1) / 2) * Math.PI / 180);
  const barKm = kmAcross > 8 ? 2 : 1;
  const barPct = kmAcross ? (barKm / kmAcross) * 70 : 0;
  const cur = views.find((v) => v.site.id === sel);
  return (
    <div className={cn(className, 'bg-canvas')} dir="ltr"
      style={{ backgroundImage: 'linear-gradient(var(--color-line) 1px, transparent 1px), linear-gradient(90deg, var(--color-line) 1px, transparent 1px)', backgroundSize: '48px 48px' }}>
      <p className="absolute inset-x-3 top-3 z-10 rounded-lg bg-surface/95 px-3 py-2 text-xs text-ink-muted shadow-sm" dir={t('rtl', 'ltr')}>
        {t('خريطة الشوارع غير متاحة — عرض مبسّط بالمواقع والحالات والمخاطر نفسها، والمواقع بحسب إحداثياتها النسبية في الرياض.', 'Street map unavailable — simplified view with the same sites, statuses and risks, placed by their relative coordinates in Riyadh.')}
      </p>
      <span aria-hidden className="absolute end-3 top-14 z-10 grid size-8 place-items-center rounded-full border border-line bg-surface text-xs font-bold text-navy">{t('ش', 'N')}</span>
      {barPct > 0 && (
        <span aria-hidden className="absolute bottom-3 end-3 z-10 text-center text-[11px] text-ink-muted" style={{ width: `${barPct}%` }}>
          <span className="block h-1.5 border-x-2 border-b-2 border-ink-muted" />{t(`${barKm} كم تقريبًا`, `≈ ${barKm} km`)}
        </span>
      )}
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {incidents.map((i) => (
          <polyline key={i.providerId} fill="none" stroke={PIN.down} strokeWidth={0.4} strokeDasharray="1.2 1.2" opacity={i.dim ? 0.25 : 0.8}
            points={i.sites.map((x) => { const p = pos(x.geo); return `${p.x},${p.y}`; }).join(' ')} />
        ))}
      </svg>
      {risks && views.filter((v) => risks[v.site.id]).map((v) => {
        const p = pos(v.site.geo); const r = risks[v.site.id];
        return <span key={`ring-${v.site.id}`} aria-hidden className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed"
          style={{ left: `${p.x}%`, top: `${p.y}%`, width: RING_PX[r.level], height: RING_PX[r.level], borderColor: RISK_RING[r.level], background: `color-mix(in srgb, ${RISK_RING[r.level]} 8%, transparent)` }} />;
      })}
      {incidents.map((i) => {
        const [lat, lng] = labelAt(i); const m = pos({ lat, lng });
        return <span key={i.providerId} className="incident-label absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${m.x}%`, top: `${m.y}%`, opacity: i.dim ? 0.4 : 1 }} dir={t('rtl', 'ltr')}>{label(i)}</span>;
      })}
      {views.map((v) => {
        const p = pos(v.site.geo);
        const r = risks?.[v.site.id];
        return (
          <button key={v.site.id} type="button" onClick={() => { setSel(v.site.id === sel ? null : v.site.id); onSelect?.(v.site.id); }} aria-expanded={sel === v.site.id}
            aria-label={`${l(v.site.name)} — ${l(v.site.district)} — ${t(STATUS_TEXT[v.status].ar, STATUS_TEXT[v.status].en)}${r ? ` — ${t('الخطر المتوقع', 'forecast risk')}: ${t(LEVEL_NAME[r.level].ar, LEVEL_NAME[r.level].en)}` : ''}`}
            className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${p.x}%`, top: `${p.y}%` }}
            dangerouslySetInnerHTML={{ __html: pinHtml(v, `${l(v.site.name)} · ${l(v.site.district)}`, v.site.id === selected) }} />
        );
      })}
      {cur && (
        <div className="absolute bottom-3 start-3 z-10 rounded-xl border border-line bg-surface p-3 shadow-[var(--shadow-raised)]">
          <SiteCardBody v={cur} s={s} />
        </div>
      )}
    </div>
  );
}
