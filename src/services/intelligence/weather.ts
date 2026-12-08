/**
 * WASL Intelligence — WEATHER-DRIVEN RISK (rule-based, explainable).
 *
 * 1. Hazards: hourly weather at each institutional site is compared with PROTOTYPE thresholds
 *    (not official warning criteria) for heavy rain, thunderstorms, wind gusts, extreme heat/cold
 *    and dust. Consecutive hazard hours form a hazard window.
 * 2. Exposure: each hazard is matched only against the site vulnerabilities it can plausibly hit
 *    (e.g. rain → low-lying site / street cabinets; gusts → aerial fiber / rooftop equipment),
 *    taken from the SYNTHETIC site profiles. Resilience (two routes + automatic failover) lowers points.
 * 3. Weather alone is never treated as evidence of an outage: without a matching vulnerability the
 *    level is capped at "watch", and every weather forecast says so.
 */
import type { AppState, GovServiceKind, GovSite, L } from '../../types';
import { SITE_PROFILES, type SiteProfile } from '../../data/intelligence/siteProfiles';
import { levelFor } from './stats';
import type { DataSource, RiskAssessment, RiskFactor } from './types';
import type { WeatherHour, WeatherSnapshot } from './weatherData';

const HOUR = 3_600_000;
export const WEATHER_THRESHOLDS = { watch: 2, elevated: 4, high: 6 } as const;
export const WEATHER_MAX_POINTS = 10;

export type Hazard = 'heavy_rain' | 'thunderstorm' | 'wind' | 'heat' | 'cold' | 'dust';
export type Severity = 'moderate' | 'severe';

/** Prototype thresholds (approximate, for demonstration — not National Center for Meteorology criteria). */
export const HAZARD_RULES: Record<Hazard, { label: L; unit: string; /** display only: the prototype thresholds below, in words */ thresholds: L; test: (h: WeatherHour) => { sev: Severity; value: number } | null }> = {
  heavy_rain: { label: { ar: 'أمطار غزيرة', en: 'Heavy rain' }, unit: 'mm/h', thresholds: { ar: 'متوسطة من 4 مم/س، شديدة من 10 مم/س', en: 'moderate from 4 mm/h, severe from 10 mm/h' }, test: (h) => h.precipMm == null ? null : h.precipMm >= 10 ? { sev: 'severe', value: h.precipMm } : h.precipMm >= 4 ? { sev: 'moderate', value: h.precipMm } : null },
  thunderstorm: { label: { ar: 'عواصف رعدية', en: 'Thunderstorm' }, unit: 'WMO', thresholds: { ar: 'رمز WMO 95 متوسطة، 96 و99 (مع برد) شديدة', en: 'WMO code 95 moderate, 96/99 (with hail) severe' }, test: (h) => h.code == null ? null : h.code === 96 || h.code === 99 ? { sev: 'severe', value: h.code } : h.code === 95 ? { sev: 'moderate', value: h.code } : null },
  wind: { label: { ar: 'رياح شديدة (هبّات)', en: 'Strong wind gusts' }, unit: 'km/h', thresholds: { ar: 'هبّات متوسطة من 60 كم/س، شديدة من 80 كم/س', en: 'gusts moderate from 60 km/h, severe from 80 km/h' }, test: (h) => h.gustKmh == null ? null : h.gustKmh >= 80 ? { sev: 'severe', value: h.gustKmh } : h.gustKmh >= 60 ? { sev: 'moderate', value: h.gustKmh } : null },
  heat: { label: { ar: 'حرارة شديدة', en: 'Extreme heat' }, unit: '°C', thresholds: { ar: 'متوسطة من 46°م، شديدة من 49°م', en: 'moderate from 46 °C, severe from 49 °C' }, test: (h) => h.tempC == null ? null : h.tempC >= 49 ? { sev: 'severe', value: h.tempC } : h.tempC >= 46 ? { sev: 'moderate', value: h.tempC } : null },
  cold: { label: { ar: 'برودة شديدة', en: 'Extreme cold' }, unit: '°C', thresholds: { ar: 'متوسطة من 1°م فأقل، شديدة من −2°م فأقل', en: 'moderate at 1 °C or below, severe at −2 °C or below' }, test: (h) => h.tempC == null ? null : h.tempC <= -2 ? { sev: 'severe', value: h.tempC } : h.tempC <= 1 ? { sev: 'moderate', value: h.tempC } : null },
  dust: { label: { ar: 'غبار كثيف', en: 'Heavy dust' }, unit: 'µg/m³', thresholds: { ar: 'متوسطة من 500 ميكروغرام/م³، شديدة من 1500 ميكروغرام/م³', en: 'moderate from 500 µg/m³, severe from 1500 µg/m³' }, test: (h) => h.dustUgm3 == null ? null : h.dustUgm3 >= 1500 ? { sev: 'severe', value: h.dustUgm3 } : h.dustUgm3 >= 500 ? { sev: 'moderate', value: h.dustUgm3 } : null },
};

export interface HazardWindow { hazard: Hazard; severity: Severity; from: string; to: string; peak: number; hours: number }

/** Hazard windows at one location within [now, now + horizon). Gaps of one hour are bridged. */
export function hazardWindows(hours: WeatherHour[], now: number, horizonH = 72): HazardWindow[] {
  const out: HazardWindow[] = [];
  const from = Math.floor(now / HOUR) * HOUR, to = now + horizonH * HOUR;
  const hs = hours.filter((h) => { const t = new Date(h.t).getTime(); return t >= from && t < to; });
  for (const hazard of Object.keys(HAZARD_RULES) as Hazard[]) {
    let cur: HazardWindow | null = null; let lastT = -Infinity;
    for (const h of hs) {
      const r = HAZARD_RULES[hazard].test(h);
      const t = new Date(h.t).getTime();
      if (!r) continue;
      if (cur && t - lastT <= 2 * HOUR) {
        cur.to = new Date(t + HOUR).toISOString(); cur.hours++;
        if (hazard === 'cold' ? r.value < cur.peak : r.value > cur.peak) cur.peak = r.value;
        if (r.sev === 'severe') cur.severity = 'severe';
      } else {
        if (cur) out.push(cur);
        cur = { hazard, severity: r.sev, from: h.t, to: new Date(t + HOUR).toISOString(), peak: r.value, hours: 1 };
      }
      lastT = t;
    }
    if (cur) out.push(cur);
  }
  return out.sort((a, b) => a.from.localeCompare(b.from) || a.hazard.localeCompare(b.hazard));
}

/** Group hazard windows that overlap or are ≤ 3 h apart into one weather episode. */
export function episodes(ws: HazardWindow[]): HazardWindow[][] {
  const sorted = [...ws].sort((a, b) => a.from.localeCompare(b.from));
  const groups: HazardWindow[][] = [];
  let end = -Infinity;
  for (const w of sorted) {
    const f = new Date(w.from).getTime(), t = new Date(w.to).getTime();
    if (groups.length && f - end <= 3 * HOUR) { groups[groups.length - 1].push(w); end = Math.max(end, t); }
    else { groups.push([w]); end = t; }
  }
  return groups;
}

interface Vuln { id: string; points: number; label: L; services: GovServiceKind[]; action: L }

/** Which site vulnerabilities a hazard can plausibly hit (synthetic profile → rule). */
function vulnerabilities(h: Hazard, p: SiteProfile, hasBackup: boolean): Vuln[] {
  const v: Vuln[] = [];
  const wet = h === 'heavy_rain' || h === 'thunderstorm';
  const windy = h === 'wind' || h === 'thunderstorm';
  if (wet && p.floodProne !== 'low') v.push({ id: 'flood_prone', points: p.floodProne === 'high' ? 2 : 1, services: ['fiber'],
    label: { ar: `الموقع في منطقة ${p.floodProne === 'high' ? 'شديدة' : 'متوسطة'} التعرض لتجمع المياه`, en: `The site is in a ${p.floodProne}-risk area for standing water` },
    action: { ar: 'فحص غرف التفتيش والكبائن القريبة وتجهيز مضخات سحب المياه قبل بداية النافذة', en: 'Inspect nearby handholes and cabinets and stage water pumps before the window starts' } });
  if ((wet || h === 'dust') && p.outdoorCabinets >= 3) v.push({ id: 'cabinets', points: 1, services: ['fiber'],
    label: { ar: `${p.outdoorCabinets} كبائن خارجية على المسار الرئيسي`, en: `${p.outdoorCabinets} street cabinets on the primary route` },
    action: { ar: 'طلب فحص إحكام الكبائن الخارجية وفلاترها من مقدم الخدمة', en: 'Ask the provider to check the street cabinets’ seals and filters' } });
  if (windy && p.fiberRoute !== 'underground') v.push({ id: 'aerial_route', points: p.fiberRoute === 'aerial' ? 2 : 1, services: ['fiber'],
    label: { ar: p.fiberRoute === 'aerial' ? 'مسار الألياف هوائي' : 'جزء من مسار الألياف هوائي', en: p.fiberRoute === 'aerial' ? 'The fiber route is aerial' : 'Part of the fiber route is aerial' },
    action: { ar: 'التنسيق مع مقدم الخدمة لتجهيز فريق ميداني قريب خلال النافذة', en: 'Coordinate with the provider to have a field team on standby during the window' } });
  if ((windy || h === 'dust') && p.rooftopEquipment) v.push({ id: 'rooftop', points: 1, services: hasBackup ? ['backup'] : [],
    label: { ar: 'معدات اتصال على السطح', en: 'Rooftop communications equipment' },
    action: { ar: 'تثبيت معدات السطح وفحص الهوائيات بعد انتهاء النافذة', en: 'Secure rooftop equipment and check antennas after the window' } });
  if ((h === 'heat' || h === 'thunderstorm') && p.powerBackupHours < 4) v.push({ id: 'power', points: 1, services: ['lan', 'fiber'],
    label: { ar: `احتياطي الطاقة لمعدات الشبكة ${p.powerBackupHours} ساعة فقط`, en: `Only ${p.powerBackupHours} h of backup power for network equipment` },
    action: { ar: 'التحقق من وقود المولد وحالة بطاريات UPS', en: 'Check generator fuel and UPS batteries' } });
  if (h === 'heat' && p.coolingMargin === 'limited') v.push({ id: 'cooling', points: 1, services: ['lan'],
    label: { ar: 'هامش التبريد في غرفة الاتصالات محدود', en: 'Limited cooling margin in the communications room' },
    action: { ar: 'مراقبة حرارة غرفة الاتصالات وتجهيز تبريد مؤقت', en: 'Monitor communications-room temperature and prepare temporary cooling' } });
  return v;
}

const fmtT = (iso: string) => iso.slice(0, 16).replace('T', ' ') + ' UTC';

export function weatherForecasts(s: AppState, snap: WeatherSnapshot, now: number, profiles: Record<string, SiteProfile> = SITE_PROFILES): RiskAssessment[] {
  if (snap.source === 'unavailable' || !snap.locations.length) return [];
  const src: DataSource = snap.source === 'simulated' ? 'simulated_weather' : 'live_weather';
  const out: RiskAssessment[] = [];
  for (const e of s.gov ?? []) {
    for (const site of e.sites as GovSite[]) {
      const p = profiles[site.id];
      const loc = snap.locations.find((l) => Math.abs(l.lat - site.geo.lat) < 0.01 && Math.abs(l.lng - site.geo.lng) < 0.01);
      if (!p || !loc) continue;
      const hasBackup = site.services.some((v) => v.kind === 'backup');
      for (const ep of episodes(hazardWindows(loc.hours, now))) {
        const factors: RiskFactor[] = [];
        // one factor per hazard type (worst severity, extreme peak, total hours); most severe first.
        // hazard points: moderate 1, severe 2, at most 3 in total for the episode.
        const byHazard = new Map<Hazard, HazardWindow>();
        for (const w of ep) {
          const cur = byHazard.get(w.hazard);
          if (!cur) { byHazard.set(w.hazard, { ...w }); continue; }
          cur.hours += w.hours; if (w.severity === 'severe') cur.severity = 'severe';
          if (w.hazard === 'cold' ? w.peak < cur.peak : w.peak > cur.peak) cur.peak = w.peak;
          if (w.from < cur.from) cur.from = w.from; if (w.to > cur.to) cur.to = w.to;
        }
        const hazards = [...byHazard.values()].sort((a, b) => (b.severity === 'severe' ? 1 : 0) - (a.severity === 'severe' ? 1 : 0) || a.from.localeCompare(b.from));
        let hz = 0;
        for (const w of hazards) {
          const pts = Math.min(w.severity === 'severe' ? 2 : 1, 3 - hz);
          hz += pts;
          const capNote = pts === 0 ? { ar: ' — ضمن الحد الأعلى لنقاط الطقس (3)', en: ' — within the 3-point weather cap' } : { ar: '', en: '' };
          factors.push({ id: `hazard_${w.hazard}`, points: pts, source: src, label: {
            ar: `${HAZARD_RULES[w.hazard].label.ar} (${w.severity === 'severe' ? 'شديدة' : 'متوسطة'}، الذروة ${w.peak} ${HAZARD_RULES[w.hazard].unit}، ${w.hours} ساعة)${capNote.ar}`,
            en: `${HAZARD_RULES[w.hazard].label.en} (${w.severity}, peak ${w.peak} ${HAZARD_RULES[w.hazard].unit}, ${w.hours} h)${capNote.en}`,
          } });
        }
        // exposure: each vulnerability counted once per episode
        const vulns = new Map<string, Vuln>();
        for (const w of ep) for (const v of vulnerabilities(w.hazard, p, hasBackup)) if (!vulns.has(v.id)) vulns.set(v.id, v);
        let exposure = 0;
        for (const v of vulns.values()) { exposure += v.points; factors.push({ id: `exposure_${v.id}`, points: v.points, source: 'synthetic_exposure', label: v.label }); }
        if (exposure > 0 && p.fiberEntries === 2 && p.autoFailover) factors.push({ id: 'resilience', points: -1, source: 'synthetic_exposure', label: {
          ar: 'عامل مخفف: مساران مستقلان للألياف وتحويل تلقائي إلى الخط الاحتياطي', en: 'Mitigating: two separate fiber routes and automatic failover',
        } });
        const points = factors.reduce((a, f) => a + f.points, 0);
        // weather alone (no matching vulnerability) can never go above "watch"
        const weatherOnly = exposure === 0;
        const level = weatherOnly ? (hz >= WEATHER_THRESHOLDS.watch ? 'watch' : 'low') : levelFor(points, WEATHER_THRESHOLDS);
        if (level === 'low') continue;

        const kinds = new Set<GovServiceKind>([...vulns.values()].flatMap((v) => v.services));
        const from = ep.reduce((a, w) => (w.from < a ? w.from : a), ep[0].from);
        const to = ep.reduce((a, w) => (w.to > a ? w.to : a), ep[0].to);
        const actions: L[] = [...vulns.values()].map((v) => v.action);
        if (hasBackup && !p.autoFailover) actions.push({ ar: 'اختبار الخط الاحتياطي والتحويل اليدوي قبل بداية النافذة', en: 'Test the backup link and the manual switch-over before the window starts' });
        if (!hasBackup) actions.push({ ar: 'ترتيب اتصال احتياطي مؤقت (مثل جهاز اتصال خلوي) للموقع', en: 'Arrange a temporary backup connection (e.g. a cellular router) for the site' });
        actions.push({ ar: 'مشاركة التنبيه مع مقدمي الخدمة المعنيين عبر أدوات التعاون في وصل — دون إنشاء بلاغ', en: 'Share the alert with the relevant providers through WASL collaboration — without raising a complaint' });

        out.push({
          id: `wx:${site.id}:${from.slice(0, 13)}`,
          kind: 'weather', status: 'forecast', level, points, maxPoints: WEATHER_MAX_POINTS,
          title: { ar: `مخاطر طقس على ${site.name.ar}`, en: `Weather risk at ${site.name.en}` },
          factors,
          window: { from: new Date(Math.max(new Date(from).getTime(), now)).toISOString(), to },
          affected: {
            providerIds: [...new Set(site.services.filter((v) => kinds.has(v.kind)).map((v) => v.providerId))],
            services: ['enterprise'], regions: [site.region], orgIds: [e.id],
            entityIds: [e.id], siteIds: [site.id],
            serviceIds: site.services.filter((v) => kinds.has(v.kind)).map((v) => v.id),
            caseIds: [],
          },
          actions,
          providerActions: [...vulns.values()].map((v) => v.action),
          sources: [...new Set<DataSource>([src, 'synthetic_exposure'])],
          limitations: [
            { ar: 'الطقس عامل خطر وليس دليلًا على انقطاع قادم؛ دون نقطة ضعف مطابقة لا يتجاوز المستوى "تحت المراقبة".', en: 'Weather is a hazard, not evidence of an upcoming outage; without a matching vulnerability the level stays at "watch".' },
            { ar: 'عتبات المخاطر أولية للنموذج وليست معايير الإنذار الرسمية.', en: 'Hazard thresholds are prototype values, not official warning criteria.' },
            { ar: 'بيانات تعرّض البنية التحتية افتراضية.', en: 'Infrastructure exposure data is synthetic.' },
            snap.source === 'simulated'
              ? { ar: 'سيناريو طقس محاكى للعرض وليس توقعًا حقيقيًا.', en: 'Simulated weather scenario for demonstration — not a real forecast.' }
              : { ar: 'توقعات الطقس من نموذج عددي وقد تتغير؛ تُحدَّث كل 30 دقيقة.', en: 'Weather forecasts come from a numerical model and can change; refreshed every 30 minutes.' },
            { ar: 'النقاط مؤشر وليست احتمالًا معايَرًا.', en: 'Points are an indicator, not a calibrated probability.' },
          ],
          metrics: {
            weatherSource: snap.source, fetchedAt: snap.fetchedAt, hazards: ep.map((w) => w.hazard).join(','),
            hazardPoints: hz, exposurePoints: exposure, weatherOnly: weatherOnly ? 'yes' : 'no',
            windowLocal: `${fmtT(from)} → ${fmtT(to)}`, attribution: snap.attribution,
          },
        });
      }
    }
  }
  return out;
}
