import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, CheckCircle2, Hourglass, Info, TimerOff } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { Alert, Card, CardHeader, DemoTag, PageHeader, Stat } from '../../components/ui';
import { applyFilters, byProvider, emptyFilters, overview, type Filters } from '../../lib/metrics';
import { can } from '../../lib/permissions';
import { useNow } from '../../hooks/useNow';
import { cn } from '../../lib/utils';
import { FilterBar, hoursOrDash, pctOrNone } from './OversightParts';

export function RegulatorOverview() {
  const { t, l, prefs } = usePrefs();
  const { user } = useAuth();
  const s = useAppState();
  const now = useNow(30_000);
  const [f, setF] = useState<Filters>(emptyFilters);
  const cases = useMemo(() => applyFilters(s.cases, f, now), [s.cases, f, now]);
  const o = overview(s, cases);
  const prov = byProvider(s, cases).filter((p) => p.total);
  const ops = can(user, 'routing.review');
  const awaiting = o.routingPending + o.escalationsPending;

  return (
    <div>
      <PageHeader eyebrow={t('الرقابة والتشغيل', 'Oversight & operations')} title={t('نظرة عامة', 'Overview')}
        sub={t('صورة مختصرة لمنظومة الدعم، محسوبة مباشرة من جوازات الحالات.', 'A concise view of the support ecosystem, computed live from Case Passports.')}
        actions={<DemoTag>{t('مؤشرات توضيحية من بيانات خيالية', 'Demonstration metrics, fictional data')}</DemoTag>} />
      <FilterBar f={f} setF={setF} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t('الحالات النشطة', 'Active cases')} value={o.active} icon={<Activity className="size-5" />} />
        <Stat label={t('بانتظار المراجعة', 'Awaiting review')} value={awaiting} icon={<Hourglass className="size-5" />} tone={awaiting ? 'high' : 'default'}
          note={awaiting ? <Link to="/regulator/review" className="font-semibold text-teal-600 underline">{t(`${o.routingPending} اختصاص · ${o.escalationsPending} تصعيد`, `${o.routingPending} routing · ${o.escalationsPending} escalation`)}</Link> : undefined} />
        <Stat label={t('متجاوزة للمهلة', 'Overdue')} value={o.overdue} icon={<TimerOff className="size-5" />} tone={o.overdue ? 'critical' : 'default'} />
        <Stat label={t('الحالات المحلولة', 'Resolved cases')} value={o.resolved} icon={<CheckCircle2 className="size-5" />} tone="success" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('أداء المنظومة', 'System performance')} icon={<Info className="size-5" />} sub={t('قيم محسوبة من بيانات العرض فقط', 'Computed from demo data only')} />
          <dl className="grid grid-cols-2 gap-3 px-5 pb-5">
            {[
              { k: t('مرات شرح العميل لكل حالة', 'Customer explanations per case'), v: o.avgDescriptions === null ? '—' : o.avgDescriptions.toFixed(1), n: t('الهدف: مرة واحدة', 'Target: once') },
              { k: t('متوسط زمن الاستلام الأول', 'Avg. first acceptance'), v: hoursOrDash(o.avgResponseHours, prefs.lang), n: t('من إنشاء الحالة حتى قبولها', 'From creation to acceptance') },
              { k: t('حالات دون نقل مسؤولية', 'Cases with no ownership change'), v: pctOrNone(o.noTransferShare, t), n: t('مؤشر تقريبي — ليس دقة توجيه مُتحقَّقًا منها', 'Proxy — not verified routing accuracy') },
              { k: t('متوسط زمن انتقال المسؤولية', 'Avg. handover time'), v: hoursOrDash(o.avgTransferHours, prefs.lang), n: t('من الاقتراح حتى قبول الجهة', 'From proposal to acceptance') },
            ].map((m) => (
              <div key={m.k} className="rounded-xl border border-line p-3">
                <dt className="text-sm text-ink-muted">{m.k}</dt>
                <dd className="num text-xl font-bold text-navy">{m.v}</dd>
                <dd className="text-xs text-ink-muted">{m.n}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card>
          <CardHeader title={t('الالتزام بالمهل حسب الجهة', 'Deadline compliance by organization')}
            sub={t('الحالات المغلقة التي أُغلقت دون تجاوز المهلة ÷ الحالات المغلقة المؤهلة', 'Closed on time ÷ eligible closed cases')}
            action={<Link to="/regulator/providers" className="text-sm font-semibold text-teal-600 hover:underline">{t('التفاصيل', 'Details')}</Link>} />
          <ul className="divide-y divide-line px-5 pb-4">
            {prov.map((p) => (
              <li key={p.org.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span className="font-semibold text-navy">{l(p.org.name)}</span>
                <span className="flex items-center gap-3 text-sm">
                  <span className={cn('num font-bold', p.compliance === null ? 'text-ink-muted font-normal' : p.compliance < 0.6 ? 'text-critical' : p.compliance < 0.85 ? 'text-high' : 'text-success')}>{pctOrNone(p.compliance, t)}</span>
                  <span className={cn('num', p.overdue ? 'font-semibold text-critical' : 'text-ink-muted')}>{t(`${p.overdue} متأخرة الآن`, `${p.overdue} overdue now`)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <Alert tone="info" className="mt-6">
        {ops
          ? t('صلاحيتك: مراجعة الاختصاص والتنسيق التشغيلي. لا تتضمن صلاحيات تنظيمية.', 'Your role: routing review and operational coordination. It carries no regulatory authority.')
          : t('صلاحيتك: الرقابة ومراجعة التصعيد. قرارات توجيه الحالات من صلاحية فريق عمليات وصل.', 'Your role: oversight and escalation review. Routing decisions belong to WASL operations.')}
        {' '}{t('الأرقام توضيحية من بيانات خيالية ولا تمثل اعتمادًا تنظيميًا.', 'Figures are illustrative, from fictional data, and do not represent regulatory approval.')}
      </Alert>
    </div>
  );
}
