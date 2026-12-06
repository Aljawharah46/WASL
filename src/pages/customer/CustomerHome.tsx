import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Bot, FilePlus2, MessageCircle, Mic, X } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { LinkButton, StatusBadge } from '../../components/ui';
import { Journey } from '../../components/case/CaseParts';
import { useMyCases } from './CustomerCases';
import { orgName } from '../../services/mock/caseOps';
import { fmtRelative } from '../../lib/utils';
import { useNow } from '../../hooks/useNow';

/** Arabic count of active cases with correct number agreement. */
function activeLabel(n: number) {
  if (n === 2) return 'لديك حالتان نشطتان';
  if (n >= 3 && n <= 10) return `لديك ${n} حالات نشطة`;
  return `لديك ${n} حالة نشطة`;
}

const DISMISS_KEY = 'wasl.home.draftBannerDismissed';

/**
 * Customer home — only what the customer needs now (Absher/Najiz/Balady "طلباتي" pattern):
 * greeting, a slim resume-chat banner, the single most recent active case, and three quick actions.
 * Notifications live in the header bell; the full case list lives in حالاتي.
 */
export function CustomerHome() {
  const { t, l, prefs } = usePrefs();
  const { user } = useAuth();
  const { s, active } = useMyCases();
  useNow(30_000);
  const draft = user ? s.drafts[user.id] : undefined;
  const draftKey = draft ? `${user?.id}:${draft.messages.length}` : '';
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem(DISMISS_KEY) ?? '');
  const showDraft = !!draft && draft.messages.length > 1 && dismissed !== draftKey;
  const current = active[0];
  const hour = new Date().getHours();
  const first = user?.name.split(' ')[0];

  const actions = [
    { to: '/app/assistant', icon: FilePlus2, label: t('رفع حالة جديدة', 'Raise a new case') },
    { to: '/app/voice', icon: Mic, label: t('تحدّث صوتيًا', 'Talk by voice') },
    { to: '/app/assistant', icon: Bot, label: t('مساعد وصل', 'WASL Assistant') },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <p className="text-sm text-ink-muted">{hour < 12 ? t('صباح الخير', 'Good morning') : t('مساء الخير', 'Good evening')}</p>
        <h1 className="text-2xl font-bold text-navy">{t(`أهلًا ${first}`, `Welcome, ${first}`)}</h1>
      </div>

      {showDraft && (
        <div role="region" aria-label={t('محادثة غير مكتملة', 'Unfinished conversation')}
          className="flex min-h-16 items-center gap-3 rounded-xl border border-teal/40 bg-teal-50 px-4 py-2">
          <MessageCircle className="size-5 shrink-0 text-teal-600" aria-hidden />
          <p className="min-w-0 flex-1 font-semibold text-navy">{t('لديك محادثة لم تكتمل', 'You have an unfinished conversation')}</p>
          <LinkButton to={draft?.engine.done ? '/app/review' : '/app/assistant'} size="sm">
            {draft?.engine.done ? t('راجع الملخص', 'Review summary') : t('أكمل المحادثة', 'Continue')}
          </LinkButton>
          <button type="button" onClick={() => { sessionStorage.setItem(DISMISS_KEY, draftKey); setDismissed(draftKey); }}
            aria-label={t('إخفاء التنبيه', 'Dismiss')} className="grid size-11 shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-white">
            <X className="size-5" aria-hidden />
          </button>
        </div>
      )}

      <section aria-labelledby="current-h">
        <h2 id="current-h" className="mb-3 text-lg font-bold text-navy">{t('حالتك الحالية', 'Your current case')}</h2>
        {current ? (
          <div className="card p-5">
            <p className="flex min-w-0 flex-wrap items-baseline gap-x-2">
              <span className="ltr-text num text-sm font-bold text-teal-600">{current.id}</span>
              <span aria-hidden className="text-ink-muted">·</span>
              <span className="font-bold text-navy">{current.summary.title}</span>
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-ink-muted">
              <StatusBadge status={current.status} />
              <span>{t('الجهة المسؤولة:', 'Responsible:')} <span className="font-semibold text-ink">{l(orgName(s, current.responsibleOrgId))}</span></span>
              <span>{t('آخر تحديث', 'Updated')} {fmtRelative(current.lastUpdateAt, prefs.lang)}</span>
            </div>
            <div className="mt-4"><Journey c={current} /></div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <LinkButton to={`/app/cases/${current.id}`} icon={<ArrowLeft className="size-4 ltr:rotate-180" aria-hidden />}>{t('تابع حالتك', 'Follow your case')}</LinkButton>
              {active.length > 1 && (
                <Link to="/app/cases" className="inline-flex min-h-11 items-center text-sm font-semibold text-teal-600 underline-offset-4 hover:underline">
                  {t(`${activeLabel(active.length)} · عرض الكل`, `You have ${active.length} active cases · View all`)}
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="card flex flex-wrap items-center justify-between gap-3 p-5">
            <p className="text-ink-muted">{t('لا توجد لديك حالات نشطة حاليًا.', 'You have no active cases right now.')}</p>
            <Link to="/app/cases" className="text-sm font-semibold text-teal-600 underline-offset-4 hover:underline">{t('عرض حالاتي السابقة', 'See my previous cases')}</Link>
          </div>
        )}
      </section>

      <nav aria-label={t('إجراءات سريعة', 'Quick actions')}>
        <ul className="grid grid-cols-3 gap-3">
          {actions.map(({ to, icon: I, label }) => (
            <li key={label}>
              <Link to={to} className="flex h-full min-h-24 flex-col items-center justify-center gap-2 rounded-xl border border-line bg-surface p-3 text-center text-sm font-semibold text-navy transition-colors hover:border-teal hover:bg-sky-50">
                <span className="grid size-10 place-items-center rounded-lg bg-sky-50 text-teal-600" aria-hidden><I className="size-5" /></span>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
