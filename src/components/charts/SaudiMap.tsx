import { useEffect, useMemo, useRef, useState } from 'react';
import { geoMercator, geoPath } from 'd3-geo';
import type { Feature, FeatureCollection, MultiPolygon } from 'geojson';
import { usePrefs } from '../../app/providers';
import { cn, fmtNumber } from '../../lib/utils';
import { DENSITY_COLORS, regionByIso } from '../../data/regulator';
import type { L } from '../../types';

/**
 * Saudi Arabia, 13 administrative regions (ADM1), drawn with d3-geo (Mercator) as plain SVG.
 * Boundaries: geoBoundaries SAU ADM1 simplified (wmgeolab), CC BY 4.0 — served from /geo/sau-adm1.json.
 */
type RegionFeature = Feature<MultiPolygon, { iso: string; name: string }>;
let geoCache: Promise<FeatureCollection<MultiPolygon, { iso: string; name: string }>> | null = null;
const loadGeo = () => (geoCache ??= fetch(`${import.meta.env.BASE_URL}geo/sau-adm1.json`).then((r) => {
  if (!r.ok) throw new Error(`geo ${r.status}`);
  return r.json();
}));

export interface MapRegionValue { level: number; active: number; topIssue: L }
export interface MapHotspot { id: string; at: [number, number]; count: number; level: 'critical' | 'high'; label: L }

const W = 800, H = 640;
const DARK_LEVEL = 3; // white labels from this density level up

export function SaudiMap({ values, hotspots, label, className }: { values: Record<string, MapRegionValue>; hotspots: MapHotspot[]; label: string; className?: string }) {
  const { t, l, prefs } = usePrefs();
  const [geo, setGeo] = useState<FeatureCollection<MultiPolygon, { iso: string; name: string }> | null>(null);
  const [failed, setFailed] = useState(false);
  const [hover, setHover] = useState<{ iso: string; x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    loadGeo().then((g) => live && setGeo(g)).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, []);

  const shapes = useMemo(() => {
    if (!geo) return null;
    const projection = geoMercator().fitExtent([[12, 12], [W - 12, H - 12]], geo);
    const path = geoPath(projection);
    return {
      projection,
      regions: (geo.features as RegionFeature[]).map((f) => {
        const meta = regionByIso(f.properties.iso);
        const anchor = meta?.label ? projection(meta.label) : null;
        const [cx, cy] = anchor ?? path.centroid(f);
        return { iso: f.properties.iso, d: path(f) ?? '', cx, cy, name: meta?.name ?? { ar: f.properties.name, en: f.properties.name } };
      }),
    };
  }, [geo]);

  const point = (e: { clientX: number; clientY: number }) => {
    const r = box.current?.getBoundingClientRect();
    return r ? { x: e.clientX - r.left, y: e.clientY - r.top } : { x: 0, y: 0 };
  };
  const focusAt = (cx: number, cy: number) => {
    const r = box.current?.getBoundingClientRect();
    return r ? { x: (cx / W) * r.width, y: (cy / H) * r.height } : { x: 0, y: 0 };
  };
  const hv = hover && shapes?.regions.find((r) => r.iso === hover.iso);
  const hvVal = hover ? values[hover.iso] : undefined;

  if (failed) return <p className="px-5 py-10 text-center text-sm text-ink-muted">{t('تعذّر تحميل حدود المناطق.', 'Could not load region boundaries.')}</p>;

  return (
    <div ref={box} className={cn('relative', className)} onMouseLeave={() => setHover(null)}>
      {!shapes ? (
        <div className="grid aspect-[5/4] place-items-center text-sm text-ink-muted" role="status">{t('جارٍ تحميل الخريطة…', 'Loading map…')}</div>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block h-auto w-full" style={{ direction: 'ltr' }}>
          <g>
            {shapes.regions.map((r) => {
              const v = values[r.iso];
              const lvl = v?.level ?? 0;
              return (
                <path key={r.iso} d={r.d} fill={DENSITY_COLORS[lvl]} stroke="var(--color-line-strong)" strokeWidth={0.8} strokeLinejoin="round"
                  className={cn('outline-none transition-[filter] duration-150', hover?.iso === r.iso && 'brightness-95')}
                  tabIndex={0} role="button"
                  aria-label={`${l(r.name)}: ${t('حالات نشطة', 'active cases')} ${fmtNumber(v?.active ?? 0, prefs.lang)} · ${t('أكثر نوع', 'top issue')} ${v ? l(v.topIssue) : '—'}`}
                  onMouseMove={(e) => setHover({ iso: r.iso, ...point(e) })}
                  onFocus={() => setHover({ iso: r.iso, ...focusAt(r.cx, r.cy) })}
                  onBlur={() => setHover(null)}
                  style={{ stroke: hover?.iso === r.iso ? 'var(--color-brand-navy)' : undefined, strokeWidth: hover?.iso === r.iso ? 1.6 : undefined }} />
              );
            })}
          </g>
          <g aria-hidden pointerEvents="none">
            {shapes.regions.map((r) => {
              const lvl = values[r.iso]?.level ?? 0;
              return (
                <text key={r.iso} x={r.cx} y={r.cy} textAnchor="middle" dominantBaseline="middle" fontSize={r.iso === 'SA-11' || r.iso === 'SA-09' ? 11 : 13}
                  fontWeight={600} fill={lvl >= DARK_LEVEL ? '#ffffff' : 'var(--color-brand-navy)'} style={{ fontFamily: 'inherit' }}>
                  {l(r.name)}
                </text>
              );
            })}
          </g>
          <g aria-hidden pointerEvents="none">
            {hotspots.map((h) => {
              const p = shapes.projection(h.at); if (!p) return null;
              const [x, y] = p;
              const color = h.level === 'critical' ? 'var(--color-critical)' : 'var(--color-high)';
              const rad = 9 + Math.sqrt(h.count) / 2.2;
              const txt = fmtNumber(h.count, prefs.lang);
              const bw = 14 + txt.length * 8;
              return (
                <g key={h.id}>
                  <circle cx={x} cy={y} r={rad} fill={color} fillOpacity={0.18} stroke={color} strokeWidth={1.5} />
                  <circle cx={x} cy={y} r={4} fill={color} />
                  <rect x={x - bw / 2} y={y - rad - 24} width={bw} height={20} rx={4} fill={color} />
                  <text x={x} y={y - rad - 14} textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={700} fill="#ffffff" style={{ fontFamily: 'inherit' }}>{txt}</text>
                </g>
              );
            })}
          </g>
        </svg>
      )}
      {hv && hover && (
        <div role="tooltip" className="pointer-events-none absolute z-10 w-56 rounded-lg border border-line bg-surface p-3 text-sm shadow-[var(--shadow-raised)]"
          style={{ left: Math.min(Math.max(hover.x - 112, 4), (box.current?.clientWidth ?? 300) - 228), top: Math.max(hover.y - 112, 4) }}>
          <p className="font-bold text-brand-navy">{l(hv.name)}</p>
          <dl className="mt-1.5 space-y-1">
            <div className="flex justify-between gap-2"><dt className="text-ink-muted">{t('حالات نشطة', 'Active cases')}</dt><dd className="num font-bold text-ink">{fmtNumber(hvVal?.active ?? 0, prefs.lang)}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-ink-muted">{t('أكثر نوع مشكلة', 'Top issue type')}</dt><dd className="text-end font-semibold text-ink">{hvVal ? l(hvVal.topIssue) : '—'}</dd></div>
          </dl>
        </div>
      )}
    </div>
  );
}

/** Density scale + concentration markers + boundary attribution. */
export function SaudiMapLegend({ className }: { className?: string }) {
  const { t } = usePrefs();
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-x-6 gap-y-3 text-xs text-ink-muted', className)}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-ink">{t('كثافة البلاغات لكل 100 ألف اشتراك', 'Reports per 100k subscriptions')}</span>
        <span>{t('منخفضة', 'Low')}</span>
        <span className="flex" aria-hidden>{DENSITY_COLORS.map((c) => <span key={c} className="h-3 w-7 border border-line" style={{ background: c }} />)}</span>
        <span>{t('مرتفعة', 'High')}</span>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-full border-2 border-critical bg-critical-bg" />{t('تركّز حرج', 'Critical concentration')}</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-3 rounded-full border-2 border-high bg-high-bg" />{t('تركّز مرتفع', 'High concentration')}</span>
      </div>
      <p className="w-full text-[11px]">{t('حدود المناطق: geoBoundaries (wmgeolab) · ترخيص CC BY 4.0', 'Region boundaries: geoBoundaries (wmgeolab) · CC BY 4.0')}</p>
    </div>
  );
}
