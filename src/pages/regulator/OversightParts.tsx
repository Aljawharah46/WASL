import { useState } from 'react';
import { ChevronDown, Search, SlidersHorizontal } from 'lucide-react';
import { usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { Card, Select } from '../../components/ui';
import { isCaseOrg } from '../../data/orgs';
import { PRIORITIES, REGIONS, STATUSES } from '../../lib/labels';
import { cn } from '../../lib/utils';
import type { Filters, StatusFilter } from '../../lib/metrics';
import type { CaseStatus, Lang, Priority, Region } from '../../types';

/** Percentage or an explicit "not enough data" — never a default 100%. */
export const pctOrNone = (v: number | null, t: (a: string, b: string) => string) => (v === null ? t('لا توجد بيانات كافية', 'Not enough data') : `${Math.round(v * 100)}%`);
export const hoursOrDash = (v: number | null, lang: Lang) => (v === null ? '—' : lang === 'ar' ? `${v.toFixed(1)} س` : `${v.toFixed(1)} h`);

/**
 * Oversight filters. Primary controls stay visible; less frequent ones live in an advanced panel.
 * `register` = case register layout (search + organization + status visible; region, priority, period advanced).
 */
export function FilterBar({ f, setF, register }: { f: Filters; setF: (f: Filters) => void; register?: boolean }) {
  const { t, l } = usePrefs();
  const s = useAppState();
  const [adv, setAdv] = useState(false);
  const org = (
    <Select className="min-w-0 flex-[1_1_11rem]" label={t('الجهة', 'Organization')} value={f.org} onChange={(e) => setF({ ...f, org: e.target.value })}>
      <option value="">{t('كل الجهات', 'All organizations')}</option>
      {s.orgs.filter(isCaseOrg).map((o) => <option key={o.id} value={o.id}>{l(o.name)}</option>)}
    </Select>
  );
  const status = (
    <Select className="min-w-0 flex-[1_1_10rem]" label={t('الحالة', 'Status')} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as StatusFilter })}>
      <option value="">{t('الكل', 'All')}</option>
      {(Object.keys(STATUSES) as CaseStatus[]).map((r) => <option key={r} value={r}>{l(STATUSES[r])}</option>)}
      <option value="review">{t('بانتظار مراجعة الاختصاص', 'Awaiting routing review')}</option>
    </Select>
  );
  const range = (
    <Select className="min-w-0 flex-[1_1_9rem]" label={t('الفترة', 'Period')} value={f.range} onChange={(e) => setF({ ...f, range: e.target.value as Filters['range'] })}>
      <option value="7">{t('آخر 7 أيام', 'Last 7 days')}</option><option value="30">{t('آخر 30 يومًا', 'Last 30 days')}</option><option value="all">{t('كل الفترات', 'All time')}</option>
    </Select>
  );
  const region = (
    <Select label={t('المنطقة', 'Region')} value={f.region} onChange={(e) => setF({ ...f, region: e.target.value as Region | '' })}>
      <option value="">{t('كل المناطق', 'All regions')}</option>{(Object.keys(REGIONS) as Region[]).map((r) => <option key={r} value={r}>{l(REGIONS[r])}</option>)}
    </Select>
  );
  const priority = (
    <Select label={t('الأولوية', 'Priority')} value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value as Priority | '' })}>
      <option value="">{t('الكل', 'All')}</option>{(['critical', 'high', 'normal'] as Priority[]).map((r) => <option key={r} value={r}>{l(PRIORITIES[r])}</option>)}
    </Select>
  );
  const advCount = register ? Number(!!f.region) + Number(!!f.priority) + Number(f.range !== 'all') : Number(!!f.region) + Number(!!f.priority) + Number(!!f.status);
  return (
    <Card className="mb-6 p-4">
      <div className="flex flex-wrap items-end gap-3">
        {register && (
          <div className="min-w-0 flex-[2_1_15rem] space-y-1.5">
            <label htmlFor="reg-q" className="block text-sm font-semibold">{t('بحث', 'Search')}</label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 start-3 size-5 -translate-y-1/2 text-ink-muted" aria-hidden />
              <input id="reg-q" type="search" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} className="field-input ps-10" placeholder={t('رقم جواز الحالة أو عنوانها', 'Case passport ID or title')} />
            </div>
          </div>
        )}
        {org}
        {register ? status : range}
        <button type="button" aria-expanded={adv} aria-controls="ov-adv" onClick={() => setAdv((v) => !v)}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm font-semibold text-navy hover:bg-sky-50">
          <SlidersHorizontal className="size-4" aria-hidden />{t('تصفية متقدمة', 'Advanced filters')}
          {advCount > 0 && <span className="num rounded-full bg-teal-600 px-1.5 text-xs text-white">{advCount}</span>}
          <ChevronDown className={cn('size-4 transition-transform', adv && 'rotate-180')} aria-hidden />
        </button>
      </div>
      {adv && (
        <div id="ov-adv" className="mt-3 grid gap-3 rounded-xl bg-canvas p-3 sm:grid-cols-3">
          {region}{priority}{register ? range : status}
        </div>
      )}
    </Card>
  );
}
