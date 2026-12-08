/**
 * Economic impact (institution only). All figures come from the engine's ImpactReport; this file
 * only formats them and edits the assumptions (validated by normalizeAssumptions in the engine).
 *   ImpactSummary — the compact decision view: one duration, three scenarios, the difference.
 *   ImpactDetails — the per-site table, the detected-outage costs, the editable assumptions.
 */
import { useEffect, useId, useState } from 'react';
import { Calculator, RotateCcw } from 'lucide-react';
import { usePrefs } from '../../app/providers';
import { Badge, Button, Tabs } from '../ui';
import { cn, fmtDateTime, fmtNumber } from '../../lib/utils';
import { SITE_ROLE_LABEL, type SiteRole } from '../../data/intelligence/siteProfiles';
import type { CostAssumptions } from '../../data/intelligence/costAssumptions';
import type { ImpactReport } from '../../services/intelligence/economics';
import type { GovEntity } from '../../types';
import { Ltr, NOUNS, countText } from './IntelUI';
import { useUrlParam } from '../../demo/useUrlParam';

/** The selected scenario duration, kept valid when the assumptions change the list. */
export function useScenarioHours(impact?: ImpactReport) {
  const list = impact?.assumptions.scenarioHours ?? [];
  const def = list.includes(8) ? 8 : list[0] ?? 8;
  const [h, setH] = useUrlParam('hours', list.map(String), String(def)); // deep-linkable: ?hours=24
  const hours = Number(h);
  const setHours = (v: number) => setH(String(v));
  return { hours, setHours, idx: Math.max(0, list.indexOf(hours)), list };
}

/** Amounts in their own isolate that follows the text direction ("1,000 ر.س" in Arabic, "1,000 SAR" in English). */
function Amt({ children, className }: { children: React.ReactNode; className?: string }) {
  return <bdi className={cn('num', className)}>{children}</bdi>;
}

function useSar() {
  const { t, prefs } = usePrefs();
  return (n: number) => `${fmtNumber(n, prefs.lang)} ${t('ر.س', 'SAR')}`;
}

export function DurationTabs({ list, hours, setHours }: { list: number[]; hours: number; setHours: (h: number) => void }) {
  const { t } = usePrefs();
  return (
    <Tabs label={t('مدة التعطل الافتراضية', 'Assumed disruption duration')} value={String(hours)} onChange={(v) => setHours(Number(v))}
      items={list.map((h) => ({ id: String(h), label: <span className="num">{t(`${h} س`, `${h} h`)}</span> }))} />
  );
}

/** Compact summary: the three scenarios for the chosen duration as a bar comparison, plus the ongoing outages apart. */
export function ImpactSummary({ impact, hours, setHours, idx, list }: { impact: ImpactReport; hours: number; setHours: (h: number) => void; idx: number; list: number[] }) {
  const { t, prefs } = usePrefs();
  const sar = useSar();
  const total = impact.potential.totals[idx];
  const sites = new Set(impact.potential.episodes.map((e) => e.siteId)).size;
  const bars = total ? [
    { key: 'without', label: t('دون اتصال احتياطي', 'Without backup connectivity'), value: total.withoutBackup, cls: 'bg-ink-muted/60' },
    { key: 'current', label: t('بالجاهزية الحالية', 'Current readiness'), value: total.expected, cls: 'bg-navy' },
    { key: 'working', label: t('مع اتصال احتياطي يعمل', 'With a working backup'), value: total.withWorkingBackup, cls: 'bg-teal-600' },
  ] : [];
  const max = Math.max(1, ...bars.map((b) => b.value));
  const gap = total ? total.expected - total.withWorkingBackup : 0;
  return (
    <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
      <section aria-labelledby="eco-pot">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 id="eco-pot" className="font-bold text-navy">{t(`التعرض المحتمل لو تعطلت المواقع المنبَّه عليها لمدة ${countText(hours, NOUNS.hour, 'ar')}`, `Potential exposure if the flagged sites were disrupted for ${hours} h`)}</h3>
            <p className="text-xs text-ink-muted">{t(`تقدير سيناريو لـ${countText(sites, NOUNS.site, 'ar')} بافتراضات توضيحية قابلة للتعديل — ليس خسارة متوقعة ولا وفرًا مضمونًا.`, `Scenario estimate for ${countText(sites, NOUNS.site, 'en')} using editable illustrative assumptions — not an expected loss or a guaranteed saving.`)}</p>
          </div>
          <DurationTabs list={list} hours={hours} setHours={setHours} />
        </div>
        {total && sites ? (
          <>
            <ul className="space-y-2.5" aria-label={t(`مقارنة السيناريوهات لمدة ${countText(hours, NOUNS.hour, 'ar')}`, `Scenario comparison for ${hours} h`)}>
              {bars.map((b) => (
                <li key={b.key} className="grid grid-cols-[8.5rem_1fr] items-center gap-3 text-sm sm:grid-cols-[11rem_1fr]" title={`${b.label}: ${sar(b.value)}`}>
                  <span className={cn('text-ink', b.key === 'current' && 'font-bold text-navy')}>{b.label}</span>
                  <span className="flex min-w-0 items-center gap-2">
                    <span aria-hidden className={cn('h-3 rounded-e', b.cls)} style={{ width: `${Math.max(2, (b.value / max) * 78)}%` }} />
                    <Amt className={cn('shrink-0 whitespace-nowrap', b.key === 'current' && 'font-bold')}>{sar(b.value)}</Amt>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 rounded-lg border border-teal-600/30 bg-teal-50 px-3 py-2 text-sm">
              {gap > 0
                ? t(`فرق السيناريو بين الجاهزية الحالية واحتياطي يعمل: `, `Scenario difference between current readiness and a working backup: `)
                : t('الجاهزية الحالية تطابق سيناريو الاحتياطي العامل لهذه المواقع.', 'Current readiness already matches the working-backup scenario for these sites.')}
              {gap > 0 && <><strong><Amt>{sar(gap)}</Amt></strong>{t(' — مقارنة افتراضية تبيّن قيمة تحسين الجاهزية، وليست وفرًا محققًا.', ' — a hypothetical comparison showing the value of better readiness, not a realised saving.')}</>}
            </p>
          </>
        ) : <p className="text-sm text-ink-muted">{t('لا توجد مخاطر محددة زمنيًا على المواقع حاليًا.', 'No time-bound risks at the sites right now.')}</p>}
      </section>
      <aside className="space-y-3">
        <section aria-labelledby="eco-det" className="rounded-xl border border-critical/30 bg-critical-bg/40 p-3">
          <div className="flex items-center justify-between gap-2">
            <h3 id="eco-det" className="text-sm font-bold text-navy">{t('تكلفة الأعطال الحالية حتى الآن', 'Cost of current outages so far')}</h3>
            <Badge tone="critical">{t('واقع حالي', 'Happening now')}</Badge>
          </div>
          <p className="mt-1 text-xl font-bold text-critical"><Amt>{sar(impact.detected.totalToDate)}</Amt></p>
          <p className="text-xs text-ink-muted">{t(`${countText(impact.detected.disruptions.length, NOUNS.site, 'ar')} · منفصلة عن التعرض المحتمل ولا تُجمع معه`, `${countText(impact.detected.disruptions.length, NOUNS.site, 'en')} · kept separate from potential exposure, never added to it`)}</p>
        </section>
        <details className="rounded-xl border border-line text-sm">
          <summary className="flex min-h-11 cursor-pointer list-none items-center px-3 font-semibold text-navy hover:bg-sky-50 [&::-webkit-details-marker]:hidden">{t('كيف تُحسب هذه الأرقام؟', 'How are these figures calculated?')}</summary>
          <ul className="list-disc space-y-1 border-t border-line px-3 py-2 ps-7 text-xs text-ink-muted">
            <li>{t('خسارة الساعة للموقع = عدد المستخدمين × تكلفة المستخدم في الساعة + تكلفة تشغيلية حسب نوع الموقع.', 'Hourly loss of a site = users × cost per user-hour + an operating cost by site type.')}</li>
            <li>{t('دون احتياطي: تكلفة التعافي + خسارة الساعة × المدة كاملة.', 'Without backup: recovery cost + hourly loss × the whole duration.')}</li>
            <li>{t('مع احتياطي يعمل: الخسارة كاملة حتى التحويل فقط، ثم يخففها الاحتياطي بالنسبة المحددة.', 'With a working backup: full loss only until switch-over, then reduced by the set mitigation share.')}</li>
            <li>{t('الجاهزية الحالية: حسب حالة الاحتياطي الفعلية لكل موقع (يعمل، يدوي، معطل).', 'Current readiness: by each site’s actual backup state (working, manual, broken).')}</li>
            <li>{t('كل موقع يُحتسب مرة واحدة لكل فترة متداخلة، والإجمالي حد أعلى للتخطيط لو تعطلت كل المواقع.', 'Each site counts once per overlapping period; the total is a planning upper bound if every site were disrupted.')}</li>
          </ul>
        </details>
        <p className="text-xs text-ink-muted">{t(`حُسب ${new Date().toLocaleTimeString(prefs.lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit' })} من افتراضات الجهة.`, `Calculated ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} from your organization’s assumptions.`)}</p>
      </aside>
    </div>
  );
}

/** Detailed scenarios: per-site table, detected costs per site, assumptions editor, limitations. */
export function ImpactDetails({ impact, entity, onSave, onReset, hours, setHours, idx, list }: { impact: ImpactReport; entity: GovEntity; onSave: (a: unknown) => string[]; onReset: () => void; hours: number; setHours: (h: number) => void; idx: number; list: number[] }) {
  const { t, l, prefs } = usePrefs();
  const sar = useSar();
  const siteName = (id: string) => l(entity.sites.find((x) => x.id === id)?.name);
  const total = impact.potential.totals[idx];
  const cell = 'px-3 py-2 text-start align-top';
  return (
    <div className="space-y-5">
      <section aria-labelledby="imp-pot">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h3 id="imp-pot" className="font-bold text-navy">{t(`التعرض المحتمل حسب الموقع — ${countText(hours, NOUNS.hour, 'ar')}`, `Potential exposure by site — ${hours} h`)}</h3>
          <DurationTabs list={list} hours={hours} setHours={setHours} />
        </div>
        {impact.potential.episodes.length && total ? (
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[42rem] text-sm">
              <caption className="sr-only">{t('التعرض المحتمل حسب الموقع', 'Potential exposure by site')}</caption>
              <thead><tr className="border-b border-line text-xs text-ink-muted">
                <th scope="col" className={cn(cell, 'font-semibold')}>{t('الموقع والفترة', 'Site and period')}</th>
                <th scope="col" className={cn(cell, 'font-semibold')}>{t('دون احتياطي', 'Without backup')}</th>
                <th scope="col" className={cn(cell, 'font-semibold')}>{t('بالجاهزية الحالية', 'Current readiness')}</th>
                <th scope="col" className={cn(cell, 'font-semibold')}>{t('مع احتياطي يعمل', 'With a working backup')}</th>
              </tr></thead>
              <tbody className="divide-y divide-line">
                {impact.potential.episodes.map((e) => {
                  const sc = e.scenarios[idx];
                  return (
                    <tr key={`${e.siteId}-${e.from}`}>
                      <th scope="row" className={cn(cell, 'font-normal')}>
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-navy">{siteName(e.siteId)}</span>
                          {e.continuesDetected
                            ? <Badge tone="critical">{t('يمدّد عطلًا قائمًا', 'Extends a current outage')}</Badge>
                            : <Badge tone="neutral">{t('تعطل جديد محتمل', 'Possible new disruption')}</Badge>}
                        </span>
                        <span className="block text-xs text-ink-muted"><bdi>{fmtDateTime(e.from, prefs.lang)} — {fmtDateTime(e.to, prefs.lang)}</bdi> · {t(`${countText(e.riskIds.length, NOUNS.risk, 'ar')} في فترة واحدة`, `${countText(e.riskIds.length, NOUNS.risk, 'en')} in one period`)}</span>
                      </th>
                      <td className={cell}><Amt>{sar(sc.withoutBackup)}</Amt></td>
                      <td className={cn(cell, 'font-semibold')}><Amt>{sar(sc.expected)}</Amt></td>
                      <td className={cell}><Amt>{sar(sc.withWorkingBackup)}</Amt></td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot><tr className="border-t-2 border-line font-bold">
                <th scope="row" className={cell}>{t('الإجمالي (حد أعلى للتخطيط)', 'Total (planning upper bound)')}</th>
                <td className={cell}><Amt>{sar(total.withoutBackup)}</Amt></td><td className={cell}><Amt>{sar(total.expected)}</Amt></td><td className={cell}><Amt>{sar(total.withWorkingBackup)}</Amt></td>
              </tr></tfoot>
            </table>
            <p className="mt-2 text-xs text-ink-muted">{t('"يمدّد عطلًا قائمًا": الموقع متعطل الآن، فلا تُضاف تكلفة تعافٍ أو تحويل ثانية. "تعطل جديد محتمل": الموقع يعمل الآن.', '"Extends a current outage": the site is disrupted now, so no second recovery or switch-over cost is added. "Possible new disruption": the site is operating now.')}</p>
          </div>
        ) : <p className="text-sm text-ink-muted">{t('لا توجد مخاطر محددة زمنيًا على المواقع حاليًا.', 'No time-bound risks at the sites right now.')}</p>}
      </section>

      <section aria-labelledby="imp-det" className="rounded-xl border border-critical/30 bg-critical-bg/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="imp-det" className="font-bold text-navy">{t('الأعطال الحالية — التكلفة التقديرية حتى الآن', 'Current outages — estimated cost so far')}</h3>
          <Badge tone="critical">{t('واقع حالي', 'Happening now')}</Badge>
        </div>
        {impact.detected.disruptions.length ? (
          <>
            <ul className="mt-3 divide-y divide-line text-sm">
              {impact.detected.disruptions.map((d) => (
                <li key={d.siteId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span><span className="font-semibold text-navy">{siteName(d.siteId)}</span> <Ltr className="text-ink-muted">({d.caseIds.join(', ')})</Ltr>
                    <span className="block text-xs text-ink-muted">{t(`منذ ${d.hours} ساعة · ${d.onBackup ? 'على الخط الاحتياطي' : 'دون احتياطي يعمل'}`, `${d.hours} h so far · ${d.onBackup ? 'running on backup' : 'no working backup'}`)}</span></span>
                  <Amt className="font-bold text-critical">{sar(d.estimatedCostToDate)}</Amt>
                </li>
              ))}
            </ul>
            <p className="mt-2 flex justify-between border-t border-line pt-2 text-sm font-bold"><span>{t('الإجمالي حتى الآن', 'Total so far')}</span><Amt>{sar(impact.detected.totalToDate)}</Amt></p>
          </>
        ) : <p className="mt-2 text-sm text-ink-muted">{t('لا توجد أعطال مفتوحة في المواقع.', 'No open outages at the sites.')}</p>}
      </section>

      <AssumptionsEditor a={impact.assumptions} onSave={onSave} onReset={onReset} />
      <ul className="list-disc space-y-0.5 ps-5 text-xs text-ink-muted">{impact.limitations.map((x, i) => <li key={i}>{l(x)}</li>)}</ul>
    </div>
  );
}

function NumField({ label, value, onChange, step = 1, suffix, invalid }: { label: string; value: string; onChange: (v: string) => void; step?: number; suffix?: string; invalid?: boolean }) {
  const id = useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-xs font-semibold text-ink">{label}</label>
      <div className="flex items-center gap-2">
        <input id={id} type="number" inputMode="decimal" min={0} step={step} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={invalid || undefined}
          className={cn('field-input num min-h-11 w-full', invalid && 'border-critical')} />
        {suffix && <span className="shrink-0 text-xs text-ink-muted">{suffix}</span>}
      </div>
    </div>
  );
}

/** Editable, validated assumptions. Saving recalculates everything through the engine. */
function AssumptionsEditor({ a, onSave, onReset }: { a: CostAssumptions; onSave: (a: unknown) => string[]; onReset: () => void }) {
  const { t, l, announce } = usePrefs();
  const toForm = (x: CostAssumptions) => ({
    costPerUserHour: String(x.costPerUserHour), recoveryPerIncident: String(x.recoveryPerIncident),
    backupMitigation: String(Math.round(x.backupMitigation * 100)), automatic: String(x.switchoverMinutes.automatic), manual: String(x.switchoverMinutes.manual),
    scenarioHours: x.scenarioHours.join(', '),
    ...Object.fromEntries(Object.entries(x.fixedPerHour).map(([k, v]) => [`fixed_${k}`, String(v)])),
  }) as Record<string, string>;
  const [f, setF] = useState(() => toForm(a));
  const [errors, setErrors] = useState<string[]>([]);
  useEffect(() => setF(toForm(a)), [JSON.stringify(a)]); // eslint-disable-line
  const set = (k: string) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  const num = (v: string) => (v.trim() === '' ? NaN : Number(v));
  const save = () => {
    const input = {
      costPerUserHour: num(f.costPerUserHour), recoveryPerIncident: num(f.recoveryPerIncident), backupMitigation: num(f.backupMitigation) / 100,
      switchoverMinutes: { automatic: num(f.automatic), manual: num(f.manual) },
      fixedPerHour: Object.fromEntries((Object.keys(a.fixedPerHour) as SiteRole[]).map((k) => [k, num(f[`fixed_${k}`])])),
      scenarioHours: f.scenarioHours.split(/[,،\s]+/).filter(Boolean).map(Number),
    };
    const errs = onSave(input);
    setErrors(errs);
    announce(errs.length ? t('حُفظت الافتراضات الصالحة، وبعض القيم غير صالحة وأُبقيت على القيمة السابقة', 'Valid assumptions saved; some values were invalid and kept their previous value') : t('حُفظت الافتراضات وأعيد الحساب', 'Assumptions saved and recalculated'));
  };
  const bad = (k: string) => errors.some((e) => e === k || e.startsWith(`${k}.`));
  return (
    <details className="rounded-xl border border-line">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 font-bold text-navy hover:bg-sky-50 [&::-webkit-details-marker]:hidden">
        <Calculator className="size-5 text-teal-600" aria-hidden />{t('افتراضات التكلفة (قابلة للتعديل)', 'Cost assumptions (editable)')}
        <Badge tone="neutral" className="ms-auto border-dashed">{t('قيم توضيحية', 'Illustrative values')}</Badge>
      </summary>
      <div className="space-y-4 border-t border-line p-4">
        <p className="text-xs text-ink-muted">{t('القيم الافتراضية توضيحية وليست تكاليف فعلية لأي جهة. عدّلها لتطابق جهتك؛ يُعاد الحساب فورًا. تبقى هذه الأرقام داخل بوابة الجهة ولا تظهر لمقدمي الخدمة.', 'Defaults are illustrative, not the actual costs of any organization. Edit them to match yours; results recalculate immediately. These figures stay in the institution’s portal and are not shown to providers.')}</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <NumField label={t('تكلفة المستخدم في الساعة', 'Cost per user-hour')} suffix={t('ر.س', 'SAR')} value={f.costPerUserHour} onChange={set('costPerUserHour')} invalid={bad('costPerUserHour')} />
          <NumField label={t('تكلفة التعافي لكل عطل', 'Recovery cost per outage')} suffix={t('ر.س', 'SAR')} value={f.recoveryPerIncident} onChange={set('recoveryPerIncident')} invalid={bad('recoveryPerIncident')} />
          <NumField label={t('ما يخففه الاحتياطي العامل من الخسارة', 'Loss avoided by a working backup')} suffix="%" value={f.backupMitigation} onChange={set('backupMitigation')} invalid={bad('backupMitigation')} />
          <NumField label={t('زمن التحويل التلقائي', 'Automatic switch-over')} suffix={t('دقيقة', 'min')} value={f.automatic} onChange={set('automatic')} invalid={bad('switchoverMinutes.automatic')} />
          <NumField label={t('زمن التحويل اليدوي', 'Manual switch-over')} suffix={t('دقيقة', 'min')} value={f.manual} onChange={set('manual')} invalid={bad('switchoverMinutes.manual')} />
          <div className="space-y-1">
            <label htmlFor="scen-h" className="block text-xs font-semibold text-ink">{t('مدد السيناريوهات (ساعات)', 'Scenario durations (hours)')}</label>
            <input id="scen-h" className={cn('field-input num min-h-11 w-full', bad('scenarioHours') && 'border-critical')} value={f.scenarioHours} onChange={(e) => set('scenarioHours')(e.target.value)} dir="ltr" aria-invalid={bad('scenarioHours') || undefined} />
          </div>
        </div>
        <fieldset>
          <legend className="mb-2 text-xs font-semibold text-ink">{t('تكلفة تشغيلية إضافية بالساعة حسب نوع الموقع', 'Extra operating cost per hour by site type')}</legend>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(Object.keys(a.fixedPerHour) as SiteRole[]).map((k) => (
              <NumField key={k} label={l(SITE_ROLE_LABEL[k])} suffix={t('ر.س', 'SAR')} value={f[`fixed_${k}`]} onChange={set(`fixed_${k}`)} invalid={bad(`fixedPerHour.${k}`)} />
            ))}
          </div>
        </fieldset>
        {errors.length > 0 && <p role="alert" className="text-sm font-medium text-critical">{t('قيم غير صالحة أُبقيت على قيمتها السابقة: ', 'Invalid values kept their previous value: ')}<span dir="ltr">{errors.join(', ')}</span></p>}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={save}>{t('حفظ وإعادة الحساب', 'Save and recalculate')}</Button>
          <Button variant="ghost" size="sm" icon={<RotateCcw className="size-4" aria-hidden />} onClick={() => { onReset(); setErrors([]); announce(t('أعيدت القيم الافتراضية', 'Defaults restored')); }}>{t('استعادة القيم الافتراضية', 'Restore defaults')}</Button>
        </div>
      </div>
    </details>
  );
}
