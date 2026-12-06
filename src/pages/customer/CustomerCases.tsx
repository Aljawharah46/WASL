import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Bell, Building2, CheckCircle2, FileText, MessageSquareText, PartyPopper } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { Alert, Card, CardHeader, DeadlineChip, EmptyState, LinkButton, PriorityBadge, StatusBadge, Tabs } from '../../components/ui';
import { CoordinationMap, DeadlineMeter, Journey, PassportCard, SummaryBlock, Timeline } from '../../components/case/CaseParts';
import { orgName } from '../../services/mock/caseOps';
import { services } from '../../services';
import { useNow } from '../../hooks/useNow';
import { cn, fmtDateTime, fmtRelative } from '../../lib/utils';
import type { AppState, CaseRecord } from '../../types';

export function CaseRow({ c, s, to }: { c: CaseRecord; s: AppState; to: string }) {
  const { l, t, prefs } = usePrefs();
  return (
    <li>
      <Link to={to} className="group block rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-teal">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="ltr-text text-sm font-bold text-teal-600 num">{c.id}</p>
            <p className="mt-0.5 text-lg font-bold text-navy">{c.summary.title}</p>
          </div>
          <div className="flex flex-wrap gap-1.5"><StatusBadge status={c.status} /><DeadlineChip c={c} /></div>
        </div>
        <p className="mt-2 flex items-center gap-1.5 text-sm text-ink-muted">
          <Building2 className="size-4" aria-hidden />{t('الجهة المسؤولة:', 'Responsible:')} <span className="font-semibold text-ink">{l(orgName(s, c.responsibleOrgId))}</span>
          <span aria-hidden>·</span>{t('آخر تحديث', 'Updated')} {fmtRelative(c.lastUpdateAt, prefs.lang)}
        </p>
        <span className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-teal-600">{t('عرض الرحلة كاملة', 'View full journey')}<ArrowLeft className="size-4 ltr:rotate-180" aria-hidden /></span>
      </Link>
    </li>
  );
}

export function CustomerCases() {
  const { t } = usePrefs();
  const { user } = useAuth();
  const s = useAppState();
  const [tab, setTab] = useState<'active' | 'previous'>('active');
  const mine = s.cases.filter((c) => c.customerId === user?.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const active = mine.filter((c) => c.status !== 'resolved');
  const prev = mine.filter((c) => c.status === 'resolved');
  const list = tab === 'active' ? active : prev;
  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-navy">{t('حالاتي', 'My cases')}</h1>
          <p className="mt-1 text-ink-muted">{t('تابع جميع حالاتك مع مختلف الجهات من مكان واحد.', 'Track all your cases with every organization in one place.')}</p>
        </div>
        <LinkButton to="/app/assistant" icon={<MessageSquareText className="size-5" aria-hidden />}>{t('طلب دعم جديد', 'New support request')}</LinkButton>
      </div>
      <Tabs label={t('تصفية الحالات', 'Filter cases')} value={tab} onChange={setTab} items={[{ id: 'active', label: t('النشطة', 'Active'), count: active.length }, { id: 'previous', label: t('السابقة', 'Previous'), count: prev.length }]} />
      <div role="tabpanel" className="mt-4">
        {list.length ? <ul className="space-y-3">{list.map((c) => <CaseRow key={c.id} c={c} s={s} to={`/app/cases/${c.id}`} />)}</ul>
          : <Card><EmptyState icon={<FileText className="size-6" />} title={tab === 'active' ? t('لا توجد حالات نشطة', 'No active cases') : t('لا توجد حالات سابقة', 'No previous cases')} /></Card>}
      </div>
    </div>
  );
}

export function CustomerCaseDetail() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { t, l, prefs } = usePrefs();
  const { user } = useAuth();
  const s = useAppState();
  useNow(30_000);
  const c = s.cases.find((x) => x.id === id && x.customerId === user?.id);
  const events = useMemo(() => s.events.filter((e) => e.caseId === id && e.customerVisible), [s.events, id]);
  const notes = useMemo(() => s.notifications.filter((n) => n.caseId === id && n.recipient === user?.id).sort((a, b) => b.at.localeCompare(a.at)), [s.notifications, id, user?.id]);
  const unread = notes.some((n) => !n.read);
  useEffect(() => { if (user && unread) services.cases.markRead([user.id], id); }, [unread, user, id]);

  if (!c) return <Card className="mx-auto max-w-xl"><EmptyState icon={<FileText className="size-6" />} title={t('الحالة غير موجودة', 'Case not found')}><LinkButton to="/app/cases" className="mt-3">{t('العودة إلى حالاتي', 'Back to my cases')}</LinkButton></EmptyState></Card>;
  const isNew = params.get('new') === '1';
  const cooperating = c.tasks.some((x) => x.orgId !== c.responsibleOrgId);

  return (
    <div className="space-y-6">
      <nav aria-label={t('مسار التنقل', 'Breadcrumb')} className="text-sm"><Link to="/app/cases" className="font-semibold text-teal-600 hover:underline">{t('حالاتي', 'My cases')}</Link> <span aria-hidden>/</span> <span className="ltr-text num">{c.id}</span></nav>
      <h1 className="sr-only">{t(`حالتك ${c.id}`, `Your case ${c.id}`)}</h1>
      {isNew && (
        <Alert tone="success" title={t('تم إنشاء جواز حالتك', 'Your Case Passport was created')}>
          {t(`رقم حالتك ${c.id}. وصلت قصتك كاملة إلى ${l(orgName(s, c.responsibleOrgId))} — لن تحتاج إلى إعادة شرحها لأي جهة.`, `Your case number is ${c.id}. Your full story reached ${l(orgName(s, c.responsibleOrgId))} — you won’t need to explain it again to anyone.`)}
        </Alert>
      )}
      {c.status === 'resolved' && (
        <Alert tone="success" title={t('تم حل مشكلتك', 'Your problem has been resolved')}>
          <p dir="auto">{c.resolution?.text}</p>
          <p className="mt-1 text-xs">{l(orgName(s, c.resolution?.orgId))} · {c.resolution && fmtDateTime(c.resolution.at, prefs.lang)}</p>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <div className="space-y-6">
          <PassportCard c={c} state={s} />
          <Card className="p-5">
            <h2 className="mb-4 text-lg font-bold text-navy">{t('أين وصلت حالتك؟', 'Where is your case?')}</h2>
            <Journey c={c} />
            <div className="mt-5 rounded-xl bg-sky-50 p-4">
              <p className="text-sm text-ink-muted">{t('الجهة المسؤولة الآن', 'Responsible now')}</p>
              <p className="text-lg font-bold text-navy">{l(orgName(s, c.responsibleOrgId))}</p>
              {c.status !== 'resolved' && <p className="mt-1 text-sm">{t('الإجراء المطلوب: ', 'Required action: ')}{l(c.requiredAction)}</p>}
            </div>
            <div className="mt-4"><DeadlineMeter c={c} /></div>
          </Card>
          {cooperating && (
            <Card className="p-5">
              <h2 className="mb-4 text-lg font-bold text-navy">{t('الجهات المشاركة في حل حالتك', 'Organizations working on your case')}</h2>
              <CoordinationMap c={c} state={s} />
            </Card>
          )}
          <Card>
            <CardHeader title={t('الملخص المعتمد', 'Approved summary')} icon={<CheckCircle2 className="size-5" />} />
            <div className="px-5 pb-5"><SummaryBlock c={c} /></div>
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title={t('الإشعارات', 'Notifications')} icon={<Bell className="size-5" />} />
            <ul className="space-y-2 px-5 pb-5">
              {notes.slice(0, 6).map((n) => (
                <li key={n.id} className={cn('rounded-xl border p-3', n.tone === 'warning' || n.tone === 'critical' ? 'border-high/40 bg-high-bg' : n.tone === 'success' ? 'border-success/30 bg-success-bg' : 'border-line')}>
                  <p className="font-bold text-navy">{l(n.title)}</p>
                  <p className="text-sm text-ink-muted">{l(n.body)}</p>
                  <p className="mt-1 text-xs text-ink-muted">{fmtRelative(n.at, prefs.lang)}</p>
                </li>
              ))}
              {!notes.length && <li className="text-sm text-ink-muted">{t('لا توجد إشعارات.', 'No notifications.')}</li>}
            </ul>
          </Card>
          <Card>
            <CardHeader title={t('الجدول الزمني للرحلة', 'Journey timeline')} sub={t('سجل غير قابل للتعديل لكل ما حدث في حالتك', 'An append-only record of everything on your case')} />
            <div className="px-5 pb-5"><Timeline events={events} state={s} /></div>
          </Card>
          {c.conversation.length > 0 && (
            <Card className="p-5">
              <details>
                <summary className="min-h-11 font-bold text-navy">{t('المحادثة الأصلية مع مساعد وصل', 'Original conversation with WASL Assistant')}</summary>
                <ol className="mt-3 space-y-2 text-sm">
                  {c.conversation.map((m) => <li key={m.id}><span className="font-bold">{m.from === 'customer' ? t('أنت', 'You') : t('المساعد', 'Assistant')}:</span> {m.text}</li>)}
                </ol>
              </details>
            </Card>
          )}
        </div>
      </div>
      <p className="text-xs text-ink-muted"><PartyPopper className="inline size-3.5" aria-hidden /> {t('تتحدّث هذه الصفحة تلقائيًا عند أي إجراء من الجهات.', 'This page updates automatically when an organization acts.')} <PriorityBadge level={c.priority.level} className="ms-1" /></p>
    </div>
  );
}
