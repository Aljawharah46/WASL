import { Link } from 'react-router-dom';
import { ArrowLeft, Gauge, MapPin, Network, Sparkles, Users, WifiOff, Zap } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { Alert, Badge, Card, CardHeader, DemoTag, EmptyState, PageHeader, PriorityBadge, StatusBadge } from '../../components/ui';
import { Symbol } from '../../components/brand/Logo';
import { incidentImpact, priorityService } from '../../services/mock/priorityRouting';
import { deptName, orgName } from '../../services/mock/caseOps';
import { visibleCasesForOrg } from '../../lib/permissions';
import { REGIONS, PRIORITIES } from '../../lib/labels';
import { cn, fmtNumber, fmtRelative } from '../../lib/utils';
import type { Incident, Priority } from '../../types';

export function IncidentAnalysis({ inc, linkBase }: { inc: Incident; linkBase: string }) {
  const { t, l, prefs } = usePrefs();
  const s = useAppState();
  const imp = incidentImpact(inc, s);
  const sample = imp.cases[0];
  const combined = sample ? priorityService.assess(sample.summary, inc, s) : undefined;
  const individual = sample ? priorityService.assess(sample.summary, undefined, s) : undefined;
  const level: Priority = combined?.level ?? 'normal';
  const provider = s.orgs.find((o) => o.id === inc.providerId);

  return (
    <Card as="article" className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
        <div>
          <p className="text-sm font-semibold text-teal-600 num">{inc.id}</p>
          <h2 className="text-lg font-bold text-navy">{l(inc.title)}</h2>
          <p className="text-sm text-ink-muted">{t('رُصد', 'Detected')} {fmtRelative(inc.detectedAt, prefs.lang)} · {l(provider?.name)}</p>
        </div>
        <div className="flex flex-wrap gap-1.5"><PriorityBadge level={level} /><Badge tone="neutral" className="border-dashed">{t('تجميع آلي — محاكاة', 'Auto-grouping — simulation')}</Badge></div>
      </div>
      <div className="grid gap-4 bg-canvas p-4 lg:grid-cols-3">
        {/* 01 analysis */}
        <section className="rounded-2xl bg-surface p-4" aria-labelledby={`${inc.id}-a`}>
          <h3 id={`${inc.id}-a`} className="mb-3 flex items-center gap-2 font-bold text-navy"><span className="grid size-7 place-items-center rounded-full bg-navy text-xs text-white">01</span>{t('تحليل المشكلة', 'Problem analysis')}</h3>
          <ul className="grid grid-cols-2 gap-2">
            {imp.regions.map((r) => {
              const reports = imp.signals.filter((x) => x.region === r).reduce((a, x) => a + x.reports, 0);
              const cases = imp.cases.filter((x) => x.summary.region === r).length;
              return (
                <li key={r} className="rounded-xl border border-line p-2.5">
                  <p className="flex items-center gap-1.5 text-sm font-bold text-navy"><WifiOff className="size-4 text-ink-muted" aria-hidden />{l(REGIONS[r])}</p>
                  <p className="text-xs text-ink-muted num">{t(`${fmtNumber(reports, prefs.lang)} بلاغ · ${cases} جواز`, `${fmtNumber(reports, prefs.lang)} reports · ${cases} passports`)}</p>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 rounded-xl bg-navy p-3 text-white">
            <p className="flex items-center gap-1.5 text-xs text-sky"><Sparkles className="size-3.5" aria-hidden />{t('اكتشاف آلي (قواعد تجريبية)', 'Automatic detection (prototype rules)')}</p>
            <p className="mt-1 font-bold">{t('بلاغات متشابهة قد تكون ناتجة عن عطل مشترك', 'Similar complaints that may be caused by a shared outage')}</p>
            <p className="text-xs text-sky">{t('نفس مقدم الخدمة · نفس الخدمة · خلال 72 ساعة · أكثر من منطقة', 'Same provider · same service · within 72h · several regions')}</p>
          </div>
        </section>
        {/* 02 priority */}
        <section className="rounded-2xl bg-surface p-4" aria-labelledby={`${inc.id}-b`}>
          <h3 id={`${inc.id}-b`} className="mb-3 flex items-center gap-2 font-bold text-navy"><span className="grid size-7 place-items-center rounded-full bg-navy text-xs text-white">02</span>{t('تصنيف الأولوية', 'Priority classification')}</h3>
          <ul className="mb-3 flex flex-wrap gap-1.5 text-xs">
            <li className="flex items-center gap-1 rounded-full bg-canvas px-2 py-1"><Users className="size-3.5" aria-hidden />{t('عدد المتضررين', 'Affected')}: <b className="num">{fmtNumber(imp.affected, prefs.lang)}</b></li>
            <li className="flex items-center gap-1 rounded-full bg-canvas px-2 py-1"><MapPin className="size-3.5" aria-hidden />{t('النطاق', 'Scope')}: <b className="num">{imp.regions.length}</b></li>
            <li className="flex items-center gap-1 rounded-full bg-canvas px-2 py-1"><Zap className="size-3.5" aria-hidden />{t('الشدة', 'Severity')}: <b className="num">{combined?.severity ?? '—'}/3</b></li>
          </ul>
          <ul className="space-y-2">
            {(['critical', 'high', 'normal'] as Priority[]).map((p) => (
              <li key={p} className={cn('rounded-xl border p-3', p === level ? (p === 'critical' ? 'border-critical bg-critical-bg' : p === 'high' ? 'border-high bg-high-bg' : 'border-teal bg-teal-50') : 'border-line')}>
                <div className="flex items-center justify-between gap-2">
                  <p className={cn('font-bold', p === 'critical' ? 'text-critical' : p === 'high' ? 'text-high' : 'text-teal-700')}>{t('أولوية ', 'Priority: ')}{l(PRIORITIES[p])}</p>
                  {p === level && <Badge tone={p === 'critical' ? 'critical' : p === 'high' ? 'high' : 'teal'}>{t('هذه الحالة', 'This incident')}</Badge>}
                </div>
                <p className="text-xs text-ink-muted">{{ critical: t('انقطاع شامل يؤثر على آلاف العملاء في عدة مناطق', 'Wide outage affecting thousands across regions'), high: t('يؤثر على عدد كبير من العملاء في نطاق محدود', 'Affects many customers in a limited area'), normal: t('مشكلة فردية تخص عميلًا واحدًا', 'An individual issue for one customer') }[p]}</p>
              </li>
            ))}
          </ul>
          {individual && combined && individual.level !== combined.level && (
            <p className="mt-3 rounded-xl bg-sky-50 p-2.5 text-sm"><Gauge className="me-1 inline size-4 text-teal-600" aria-hidden />{t(`كحالة فردية: ${l(PRIORITIES[individual.level])} (نقاط ${individual.score}) ← مجمّعة: ${l(PRIORITIES[combined.level])} (نقاط ${combined.score})`, `As an individual case: ${l(PRIORITIES[individual.level])} (score ${individual.score}) → grouped: ${l(PRIORITIES[combined.level])} (score ${combined.score})`)}</p>
          )}
        </section>
        {/* 03 routing */}
        <section className="rounded-2xl bg-surface p-4" aria-labelledby={`${inc.id}-c`}>
          <h3 id={`${inc.id}-c`} className="mb-3 flex items-center gap-2 font-bold text-navy"><span className="grid size-7 place-items-center rounded-full bg-navy text-xs text-white">03</span>{t('التوجيه الذكي', 'Smart routing')}</h3>
          <div className="rounded-xl bg-navy p-3 text-white">
            <div className="flex items-center justify-between">
              <div><p className="text-xs text-sky">{t('جوازات مرتبطة', 'Linked passports')}</p><p className="font-bold num">{imp.cases.length}</p></div>
              <span className="grid size-9 place-items-center rounded-lg bg-white p-1"><Symbol className="h-full" /></span>
            </div>
            <p className="mt-1 text-xs text-sky">{l(provider?.name)} · {t('عطل مشترك محتمل', 'possible shared outage')}</p>
          </div>
          <p className="my-2 text-sm font-semibold text-ink-muted">{t('الجهات المعنية لدى مقدم الخدمة', 'Teams at the provider')}</p>
          <ul className="space-y-1.5">
            {provider?.departments.slice(0, 3).map((d) => <li key={d.id} className="rounded-lg border border-line px-3 py-2 text-sm font-semibold">{l(d.name)}</li>)}
          </ul>
          <p className="mt-3 text-xs text-ink-muted">{t('يوجّه وصل الحالة أو يوزعها بحسب طبيعة المشكلة، مع إتاحة مراجعة الإحالة.', 'WASL routes or distributes cases by the nature of the problem, with referral review available.')}</p>
        </section>
      </div>
      <div className="px-5 py-4">
        <h3 className="mb-2 font-bold text-navy">{t('جوازات الحالات المرتبطة', 'Linked Case Passports')}</h3>
        <ul className="grid gap-2 md:grid-cols-2">
          {imp.cases.map((c) => (
            <li key={c.id}>
              <Link to={`${linkBase}/${c.id}`} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2.5 hover:border-teal">
                <span><span className="ltr-text num font-bold text-teal-600">{c.id}</span> <span className="text-sm text-ink-muted">· {c.summary.region && l(REGIONS[c.summary.region])} · {l(deptName(s, c.responsibleOrgId, c.departmentId) ?? orgName(s, c.responsibleOrgId))}</span></span>
                <StatusBadge status={c.status} />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

export function Incidents() {
  const { t, l } = usePrefs();
  const { user } = useAuth();
  const s = useAppState();
  const visible = visibleCasesForOrg(s, user?.orgId);
  const incidents = s.incidents.filter((i) => i.providerId === user?.orgId || i.caseIds.some((id) => visible.some((c) => c.id === id)));
  const review = visible.filter((c) => c.responsibleOrgId === user?.orgId && c.status === 'submitted');
  return (
    <div className="space-y-6">
      <PageHeader title={t('الأعطال المشتركة ومراجعة التوجيه', 'Shared outages & routing review')} sub={t('تجميع البلاغات المتشابهة، وأثر الحجم المجمّع على الأولوية، ومراجعة قرارات التوجيه الآلية قبل قبولها.', 'Grouping similar complaints, how combined impact changes priority, and reviewing automatic routing before accepting it.')} actions={<DemoTag />} />
      <Alert tone="info" title={t('منطق تجريبي شفاف', 'Transparent prototype logic')}>
        {t('التجميع والأولوية والتوجيه هنا قواعد محاكاة قابلة للمراجعة (نقاط الشدة + عدد المتضررين + النطاق الجغرافي) — وليست تنبؤات ذكاء اصطناعي موثّقة.', 'Grouping, priority and routing here are reviewable simulation rules (severity + affected customers + geographic scope) — not verified AI predictions.')}
      </Alert>
      {incidents.length ? incidents.map((i) => <IncidentAnalysis key={i.id} inc={i} linkBase="/org/cases" />)
        : <Card><EmptyState icon={<Network className="size-6" />} title={t('لا توجد أعطال مشتركة مرصودة لجهتكم', 'No shared outages detected for your organization')} /></Card>}
      <Card>
        <CardHeader title={t('قرارات توجيه بانتظار المراجعة', 'Routing decisions awaiting review')} sub={t('راجع الإحالة وأكّد الاختصاص أو صحّحها', 'Review the referral and confirm jurisdiction or correct it')} />
        {review.length ? (
          <ul className="divide-y divide-line border-t border-line">
            {review.map((c) => (
              <li key={c.id}>
                <Link to={`/org/cases/${c.id}`} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 hover:bg-sky-50">
                  <span><span className="ltr-text num font-bold text-teal-600">{c.id}</span> — <span className="font-semibold">{c.summary.title}</span>
                    <span className="block text-sm text-ink-muted">{c.routing.rules.map((r) => l(r)).join(' · ')}</span></span>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-teal-600">{t('مراجعة', 'Review')}<ArrowLeft className="size-4 ltr:rotate-180" aria-hidden /></span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="px-5 pb-5 text-sm text-ink-muted">{t('لا توجد إحالات جديدة.', 'No new referrals.')}</p>}
      </Card>
    </div>
  );
}
