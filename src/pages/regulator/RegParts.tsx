import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { usePrefs } from '../../app/providers';
import { Badge, Button, Modal, Select, TextArea } from '../../components/ui';
import type { MapHotspot, MapRegionValue } from '../../components/charts/SaudiMap';
import { cn, fmtNumber } from '../../lib/utils';
import {
  ACTION_TYPES, ALERT_KIND, ENTITY_SHARE, HOTSPOTS, ISSUES, MAP_PERIODS, REG_ENTITIES, REG_REGIONS, SEED_ACTIONS, densityLevel, entityName, regionByIso,
  type IssueId, type MapPeriod, type OversightAlert, type RegAction,
} from '../../data/regulator';
import type { L } from '../../types';
import { appKey, appStorage } from '../../demo/demoMode';

/** 2026-12-07 → 07/12/2026 */
export const dmy = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

export function useAgo() {
  const { t, prefs } = usePrefs();
  return (min: number) => {
    if (min < 60) return t(`قبل ${min} د`, `${min} min ago`);
    const h = Math.round(min / 60);
    if (prefs.lang === 'en') return `${h} h ago`;
    return h === 1 ? 'قبل ساعة' : h === 2 ? 'قبل ساعتين' : h <= 10 ? `قبل ${h} ساعات` : `قبل ${h} ساعة`;
  };
}

/** Signed number, always rendered left-to-right (e.g. "+3", "−1.1%"). */
export function Signed({ v, suffix = '', good = 'up', className }: { v: number; suffix?: string; good?: 'up' | 'down'; className?: string }) {
  const tone = v === 0 ? 'text-ink-muted' : (v > 0) === (good === 'up') ? 'text-success' : 'text-critical';
  return <span dir="ltr" className={cn('num inline-block font-bold', tone, className)}>{v > 0 ? '+' : v < 0 ? '−' : ''}{Math.abs(v)}{suffix}</span>;
}

export function KpiCard({ label, value, tone = 'default', note }: { label: ReactNode; value: ReactNode; tone?: 'default' | 'critical'; note?: ReactNode }) {
  return (
    <div className="card p-5">
      <p className="text-sm font-semibold text-ink-muted">{label}</p>
      <p className={cn('num mt-2 text-3xl font-bold', tone === 'critical' ? 'text-critical' : 'text-brand-navy')}>{value}</p>
      {note && <p className="mt-1.5 text-xs text-ink-muted">{note}</p>}
    </div>
  );
}

/** Card section title used across the dashboard (flat, formal). */
export function SectionHead({ title, sub, action, id }: { title: ReactNode; sub?: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
      <div className="min-w-0">
        <h2 id={id} className="text-base font-bold text-brand-navy">{title}</h2>
        {sub && <p className="mt-0.5 text-xs text-ink-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ alerts */
export function AlertRows({ alerts, onAct, acted }: { alerts: OversightAlert[]; onAct?: (a: OversightAlert) => void; acted?: Set<string> }) {
  const { t, l } = usePrefs();
  const ago = useAgo();
  return (
    <ul className="divide-y divide-line">
      {alerts.map((a) => {
        const k = ALERT_KIND[a.kind];
        return (
          <li key={a.id} className="flex flex-wrap items-start gap-3 px-5 py-3.5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={k.tone}>{l(k.label)}</Badge>
                <span className="text-xs text-ink-muted">{ago(a.minutesAgo)}</span>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-ink">{l(a.text)}</p>
            </div>
            {onAct && (acted?.has(a.id)
              ? <Badge tone="success" className="mt-1">{t('تم اتخاذ إجراء', 'Action taken')}</Badge>
              : <Button size="sm" variant="outline" onClick={() => onAct(a)} aria-label={t(`اتخاذ إجراء: ${l(a.text)}`, `Take action: ${l(a.text)}`)}>{t('اتخاذ إجراء', 'Take action')}</Button>)}
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------ actions taken (stored locally, prototype only) */
const ACTIONS_KEY = appKey('wasl.regulator.actions');
const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function readStored(): RegAction[] {
  try { const v = JSON.parse(appStorage?.getItem(ACTIONS_KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
export function useRegActions() {
  const [stored, setStored] = useState<RegAction[]>(readStored);
  const add = useCallback((a: Omit<RegAction, 'id' | 'date'>) => {
    const next = [{ ...a, id: `ACT-${Date.now().toString(36)}`, date: localDate() }, ...readStored()];
    try { appStorage?.setItem(ACTIONS_KEY, JSON.stringify(next)); } catch { /* storage full or blocked: keep in memory */ }
    setStored(next);
  }, []);
  const all = useMemo(() => [...stored, ...SEED_ACTIONS].sort((a, b) => b.date.localeCompare(a.date)), [stored]);
  return { actions: all, acted: useMemo(() => new Set(stored.map((a) => a.alertId).filter(Boolean) as string[]), [stored]), add };
}

export function ActionModal({ alert, onClose, onSave }: { alert: OversightAlert | null; onClose: () => void; onSave: (a: Omit<RegAction, 'id' | 'date'>) => void }) {
  const { t, l } = usePrefs();
  const [type, setType] = useState(0);
  const [entity, setEntity] = useState('');
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const target = alert?.entityId ?? entity;
  const close = () => { setType(0); setEntity(''); setNote(''); setTried(false); onClose(); };
  const save = () => {
    setTried(true);
    if (!alert || !target) return;
    const base = ACTION_TYPES[type];
    const action: L = note.trim() ? { ar: `${base.ar} — ${note.trim()}`, en: `${base.en} — ${note.trim()}` } : base;
    onSave({ entityId: target, action, alertId: alert.id });
    close();
  };
  return (
    <Modal open={!!alert} onClose={close} title={t('اتخاذ إجراء رقابي', 'Take an oversight action')}
      footer={<><Button variant="outline" onClick={close}>{t('إلغاء', 'Cancel')}</Button><Button onClick={save}>{t('تسجيل الإجراء', 'Record action')}</Button></>}>
      {alert && <p className="rounded-lg bg-canvas p-3 text-sm text-ink">{l(alert.text)}</p>}
      {alert && !alert.entityId && (
        <Select label={t('الجهة المعنية', 'Entity concerned')} value={entity} onChange={(e) => setEntity(e.target.value)}
          error={tried && !entity ? t('اختر الجهة', 'Choose the entity') : undefined}>
          <option value="">{t('اختر الجهة', 'Choose the entity')}</option>
          {REG_ENTITIES.map((e) => <option key={e.id} value={e.id}>{l(e.name)}</option>)}
        </Select>
      )}
      {alert?.entityId && <p className="text-sm"><span className="text-ink-muted">{t('الجهة: ', 'Entity: ')}</span><b>{l(entityName(alert.entityId))}</b></p>}
      <Select label={t('نوع الإجراء', 'Action type')} value={type} onChange={(e) => setType(Number(e.target.value))}>
        {ACTION_TYPES.map((a, i) => <option key={i} value={i}>{l(a)}</option>)}
      </Select>
      <TextArea label={t('ملاحظة (اختياري)', 'Note (optional)')} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      <p className="text-xs text-ink-muted">{t('نموذج أولي: يُحفظ الإجراء في هذا المتصفح فقط ويظهر في جدول «الإجراءات المتخذة خلال الفترة».', 'Prototype: the action is saved in this browser only and appears in “Actions taken during the period”.')}</p>
    </Modal>
  );
}

/* ------------------------------------------------------------------ map data */
export function mapData(issue: IssueId | '', entity: string, period: MapPeriod) {
  const avg = issue ? REG_REGIONS.reduce((a, r) => a + r.shares[issue], 0) / REG_REGIONS.length : 1;
  const ent = entity ? ENTITY_SHARE[entity] ?? 1 : 1;
  const pf = MAP_PERIODS[period].factor;
  const values: Record<string, MapRegionValue> = {};
  for (const r of REG_REGIONS) {
    const share = issue ? r.shares[issue] : 1;
    values[r.iso] = { active: Math.round(r.active * share * ent * pf), level: densityLevel(r.per100k * (issue ? share / avg : 1)), topIssue: ISSUES[issue || r.topIssue] };
  }
  const hotspots: MapHotspot[] = HOTSPOTS.filter((h) => !issue || h.issue === issue)
    .map((h) => ({ id: h.id, at: h.at, level: h.level, label: h.city, count: Math.round(h.count * ent * pf) }));
  return { values, hotspots };
}
export const regionLabel = (iso: string): L => regionByIso(iso)?.name ?? { ar: iso, en: iso };

/* ------------------------------------------------------------------ 12-week line chart */
export function WeeksLine({ data, label }: { data: number[]; label: string }) {
  const { t, prefs } = usePrefs();
  const W = 560, H = 230, pl = 44, pr = 12, pt = 12, pb = 30;
  const max = Math.round(Math.max(...data) * 1.2);
  const ticks = [0, 1, 2, 3, 4].map((i) => Math.round((max * i) / 4));
  const x = (i: number) => pl + (i * (W - pl - pr)) / (data.length - 1);
  const y = (v: number) => pt + (1 - v / max) * (H - pt - pb);
  const line = data.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const area = `${line}L${x(data.length - 1)},${y(0)}L${x(0)},${y(0)}Z`;
  const wk = (i: number) => t(`أسبوع ${i + 1}`, `Week ${i + 1}`);
  return (
    <figure aria-label={label}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" style={{ direction: 'ltr' }} aria-hidden>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} stroke="var(--color-line)" strokeWidth={1} />
            <text x={pl - 8} y={y(v)} textAnchor="end" dominantBaseline="middle" fontSize={11} fill="var(--color-ink-muted)">{fmtNumber(v, prefs.lang)}</text>
          </g>
        ))}
        <path d={area} fill="var(--color-brand-teal)" fillOpacity={0.12} />
        <path d={line} fill="none" stroke="var(--color-brand-teal)" strokeWidth={2.5} strokeLinejoin="round" />
        {data.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={3} fill="#ffffff" stroke="var(--color-brand-teal)" strokeWidth={2} />)}
        {data.map((_, i) => i % 2 === 0 && (
          <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize={11} fill="var(--color-ink-muted)">{wk(i)}</text>
        ))}
      </svg>
      <div className="sr-only">
        <table>
          <caption>{label}</caption>
          <tbody>{data.map((v, i) => <tr key={i}><th scope="row">{wk(i)}</th><td>{v}</td></tr>)}</tbody>
        </table>
      </div>
    </figure>
  );
}
