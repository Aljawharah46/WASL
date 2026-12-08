/**
 * Providers & Platforms Portal — Intelligence section.
 * Only what involves the signed-in organization (engine forViewer + plan). Institutional financial
 * figures and the institution's own site assessments are never shown here.
 * Preventive requests from institutional customers are always visible (receiving them is not premium).
 */
import { useUrlParam } from '../../demo/useUrlParam';
import { Inbox, Radar } from 'lucide-react';
import { usePrefs } from '../../app/providers';
import { useIntelligence } from '../../hooks/useIntelligence';
import { services } from '../../services';
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, Tabs } from '../../components/ui';
import { Attribution, ForecastNote, PremiumPreview, RiskItem, SyntheticTag, WeatherIndicator } from '../../components/intelligence/IntelUI';
import { CoordinationList } from '../../components/intelligence/Coordination';
import { coordinationFor } from '../../services/mock/intelligenceOps';
import { orgName } from '../../services/mock/caseOps';
import type { RiskKind } from '../../services/intelligence/types';

const TABS = ['escalation', 'sla', 'weather'] as const;
type Tab = (typeof TABS)[number];

export function OrgIntelligence() {
  const { t, l, announce } = usePrefs();
  const intel = useIntelligence();
  const { s, user, visible, weather, sim } = intel;
  const [picked, setTab] = useUrlParam<Tab>('tab', TABS, null); // deep-linkable: ?tab=weather
  if (!user?.orgId) return null;
  const actor = { id: user.id, name: user.name, role: user.role, orgId: user.orgId };
  const requests = coordinationFor(s, user.orgId).filter((r) => r.providerId === user.orgId);
  const pending = requests.filter((r) => r.status !== 'closed' && r.status !== 'action_reported').length;
  const of = (k: RiskKind) => visible.forecasts.filter((f) => f.kind === k);
  const tab: Tab = picked ?? ((['escalation', 'sla', 'weather'] as const).find((k) => of(k).length) ?? 'escalation');
  const list = of(tab);

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t('وصل إنتليجنس', 'WASL Intelligence')} title={t('الرصد الاستباقي', 'Proactive monitoring')}
        sub={t(`ما قد يؤثر على حالات ${l(orgName(s, user.orgId))} وخدماتها المتعاقد عليها خلال الساعات القادمة.`, `What may affect ${l(orgName(s, user.orgId))}’s cases and contracted services in the coming hours.`)} />

      <Card id="coordination" className="scroll-mt-24">
        <CardHeader title={t('طلبات التحقق الوقائي من العملاء المؤسسيين', 'Preventive verification requests from institutional customers')} icon={<Inbox className="size-5" aria-hidden />}
          sub={t('طلبات تحقق قبل نوافذ خطر متوقعة — ليست بلاغات أعطال ولا تبدأ بها أي مهلة.', 'Checks requested ahead of forecast risk windows — not outage reports; no deadline starts.')}
          action={pending ? <Badge tone="info">{t(`${pending} بانتظار إجراء`, `${pending} awaiting action`)}</Badge> : undefined} />
        <div className="px-5 pb-5"><CoordinationList items={requests} side="provider" user={user} s={s} /></div>
      </Card>

      {!intel.entitled ? (
        <PremiumPreview canActivate onActivate={() => { services.intelligence.setDemoPlan(actor, 'intelligence'); announce(t('فُعّل الاشتراك التجريبي', 'Demo subscription activated')); }} />
      ) : (
        <Card>
          <CardHeader title={t('التوقعات الخاصة بجهتك', 'Forecasts for your organization')} icon={<Radar className="size-5" aria-hidden />}
            action={<Button size="sm" variant="ghost" onClick={() => services.intelligence.setDemoPlan(actor, 'core')}>{t('إلغاء الاشتراك التجريبي', 'Cancel demo subscription')}</Button>} />
          <div className="space-y-4 px-5 pb-5">
            <div className="flex flex-wrap items-center gap-2">
              <WeatherIndicator weather={weather} loading={intel.weatherLoading} />
              <SyntheticTag />
              <Badge tone="teal">{t('اشتراك وصل إنتليجنس (تجريبي)', 'WASL Intelligence subscription (demo)')}</Badge>
            </div>
            <ForecastNote />
            <Tabs label={t('نوع التوقع', 'Forecast type')} value={tab} onChange={setTab} items={[
              { id: 'escalation', label: t('توسّع الحوادث', 'Incident escalation'), count: of('escalation').length },
              { id: 'sla', label: t('تجاوز المهل', 'Deadline breach'), count: of('sla').length },
              { id: 'weather', label: t('الطقس والخدمات المتعاقد عليها', 'Weather & contracted services'), count: of('weather').length },
            ]} />
            {list.length ? (
              <ul className="space-y-2">{list.map((f, i) => <li key={f.id}><RiskItem f={f} s={s} audience="provider" providerId={user.orgId} open={i === 0} /></li>)}</ul>
            ) : (
              <EmptyState icon={<Radar className="size-6" />} title={t('لا توجد توقعات من هذا النوع لجهتك الآن', 'No forecasts of this type for your organization right now')} />
            )}
            {tab === 'weather' && (
              <>
                {sim && <p className="text-sm font-semibold text-high">{t('تنبيه: مخاطر الطقس الحالية مبنية على محاكاة للعرض فعّلها عميل مؤسسي.', 'Note: the current weather risks come from a demo simulation switched on by an institutional customer.')}</p>}
                <Attribution weather={weather} />
              </>
            )}
            <ul className="list-disc space-y-0.5 ps-5 text-xs text-ink-muted">{visible.notes.map((n, i) => <li key={i}>{l(n)}</li>)}</ul>
          </div>
        </Card>
      )}
    </div>
  );
}
