import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Bell, FileText, MessageCircle, Mic, PlayCircle } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { Card, CardHeader, EmptyState, LinkButton } from '../../components/ui';
import { Journey } from '../../components/case/CaseParts';
import { CaseRow } from './CustomerCases';
import { fmtRelative, cn } from '../../lib/utils';
import { Symbol } from '../../components/brand/Logo';
import { useNow } from '../../hooks/useNow';

export function CustomerHome() {
  const { t, l, prefs } = usePrefs();
  const { user } = useAuth();
  const s = useAppState();
  useNow(30_000);
  const mine = useMemo(() => s.cases.filter((c) => c.customerId === user?.id).sort((a, b) => b.lastUpdateAt.localeCompare(a.lastUpdateAt)), [s.cases, user?.id]);
  const active = mine.filter((c) => c.status !== 'resolved');
  const previous = mine.filter((c) => c.status === 'resolved');
  const notes = s.notifications.filter((n) => n.recipient === user?.id).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 4);
  const draft = user ? s.drafts[user.id] : undefined;
  const inProgress = draft && draft.messages.length > 1;
  const hour = new Date().getHours();

  return (
    <div className="space-y-8">
      <div>
        <p className="text-ink-muted">{hour < 12 ? t('صباح الخير', 'Good morning') : t('مساء الخير', 'Good evening')}</p>
        <h1 className="text-2xl md:text-3xl font-bold text-navy">{t(`أهلًا ${user?.name.split(' ')[0]}`, `Welcome, ${user?.name.split(' ')[0]}`)}</h1>
      </div>

      {/* primary action */}
      <section aria-labelledby="start-h" className="relative overflow-hidden rounded-[1.5rem] bg-navy p-6 text-white sm:p-8">
        <div aria-hidden className="absolute -end-10 -top-10 size-52 rounded-full border-[24px] border-white/5" />
        <div className="relative grid items-center gap-6 md:grid-cols-[1fr_auto]">
          <div>
            <h2 id="start-h" className="text-2xl font-bold">{inProgress ? t('لديك محادثة لم تكتمل', 'You have an unfinished conversation') : t('هل تواجه مشكلة في خدمة اتصالات؟', 'Facing a telecom problem?')}</h2>
            <p className="mt-2 max-w-xl text-sky">{inProgress
              ? t('تابع من حيث توقفت — يتذكر المساعد كل ما قلته.', 'Continue where you left off — the assistant remembers everything you said.')
              : t('اشرحها لمساعد وصل بكلماتك، كتابةً أو صوتًا. لا نماذج طويلة ولا مصطلحات تقنية.', 'Explain it to the WASL Assistant in your own words, by text or voice. No long forms, no jargon.')}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <LinkButton to={draft?.engine.done ? '/app/review' : '/app/assistant'} size="lg" variant="light" className="!bg-white !text-navy hover:!bg-sky" icon={inProgress ? <PlayCircle className="size-5" aria-hidden /> : <MessageCircle className="size-5" aria-hidden />}>
                {draft?.engine.done ? t('مراجعة الملخص', 'Review summary') : inProgress ? t('متابعة المحادثة', 'Continue conversation') : t('ابدأ المحادثة مع مساعد وصل', 'Start with the WASL Assistant')}
              </LinkButton>
              <LinkButton to="/app/voice" size="lg" variant="light" icon={<Mic className="size-5" aria-hidden />}>{t('تحدّث صوتيًا', 'Talk by voice')}</LinkButton>
            </div>
          </div>
          <span className="hidden size-28 place-items-center rounded-3xl bg-white p-5 md:grid" aria-hidden><Symbol className="h-full" /></span>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section aria-labelledby="active-h">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="active-h" className="text-xl font-bold text-navy">{t('حالاتك النشطة', 'Your active cases')}</h2>
            <Link to="/app/cases" className="text-sm font-semibold text-teal-600 hover:underline">{t('كل الحالات', 'All cases')}</Link>
          </div>
          {active.length ? (
            <ul className="space-y-4">
              {active.map((c) => (
                <li key={c.id} className="card p-4">
                  <ul><CaseRow c={c} s={s} to={`/app/cases/${c.id}`} /></ul>
                  <div className="mt-4 px-1"><Journey c={c} /></div>
                </li>
              ))}
            </ul>
          ) : (
            <Card><EmptyState icon={<FileText className="size-6" />} title={t('لا توجد حالات نشطة', 'No active cases')}>{t('عند اعتماد ملخص مشكلتك سيظهر جواز الحالة هنا.', 'Once you approve a summary, your Case Passport will appear here.')}</EmptyState></Card>
          )}
          {previous.length > 0 && (
            <div className="mt-6">
              <h2 className="mb-3 text-lg font-bold text-navy">{t('الحالات السابقة', 'Previous cases')}</h2>
              <ul className="space-y-3">{previous.slice(0, 3).map((c) => <CaseRow key={c.id} c={c} s={s} to={`/app/cases/${c.id}`} />)}</ul>
            </div>
          )}
        </section>
        <Card as="section" aria-labelledby="notes-h" className="self-start">
          <CardHeader id="notes-h" title={t('آخر الإشعارات', 'Latest notifications')} icon={<Bell className="size-5" />}
            action={<Link to="/app/notifications" className="text-sm font-semibold text-teal-600 hover:underline">{t('الكل', 'All')}</Link>} />
          <ul className="space-y-2 px-5 pb-5">
            {notes.map((n) => (
              <li key={n.id}>
                <Link to={n.caseId ? `/app/cases/${n.caseId}` : '/app/notifications'} className={cn('flex gap-3 rounded-xl p-3 hover:bg-sky-50', !n.read && 'bg-teal-50')}>
                  <span aria-hidden className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', n.read ? 'bg-line-strong' : 'bg-teal')} />
                  <span className="min-w-0">
                    <span className="block font-bold text-navy">{l(n.title)}{!n.read && <span className="sr-only">{t(' (غير مقروء)', ' (unread)')}</span>}</span>
                    <span className="block text-sm text-ink-muted">{l(n.body)}</span>
                    <span className="block text-xs text-ink-muted">{fmtRelative(n.at, prefs.lang)}</span>
                  </span>
                </Link>
              </li>
            ))}
            {!notes.length && <li className="text-sm text-ink-muted">{t('لا توجد إشعارات بعد.', 'No notifications yet.')}</li>}
          </ul>
          <div className="border-t border-line px-5 py-3 text-sm">
            <Link to="/app/settings" className="inline-flex items-center gap-1 font-semibold text-teal-600 hover:underline">{t('تفضيلات إمكانية الوصول', 'Accessibility preferences')}<ArrowLeft className="size-4 ltr:rotate-180" aria-hidden /></Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
