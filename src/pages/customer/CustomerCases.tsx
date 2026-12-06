import { useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, ChevronLeft, FileText, MessageSquarePlus, MessageSquareText, Search, Star } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { Alert, Button, Card, EmptyState, LinkButton, StatusBadge, Tabs, TextArea } from '../../components/ui';
import { SummaryBlock, Timeline } from '../../components/case/CaseParts';
import { CasePassport } from '../../components/case/CasePassport';
import { orgName, WaslError } from '../../services/mock/caseOps';
import { services } from '../../services';
import { useNow } from '../../hooks/useNow';
import { cn, fmtRelative } from '../../lib/utils';
import type { AppState, CaseRecord, CaseStatus } from '../../types';

/** True while the media query matches (re-renders on change). */
export function useMedia(query: string) {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(query); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); },
    () => window.matchMedia(query).matches,
  );
}

const DOT: Record<CaseStatus, string> = { submitted: 'bg-info', accepted: 'bg-teal', in_progress: 'bg-navy', resolved: 'bg-success' };

/** The signed-in customer's cases, most recently updated first. */
export function useMyCases() {
  const { user } = useAuth();
  const s = useAppState();
  const mine = useMemo(() => s.cases.filter((c) => c.customerId === user?.id).sort((a, b) => b.lastUpdateAt.localeCompare(a.lastUpdateAt)), [s.cases, user?.id]);
  return { s, mine, active: mine.filter((c) => c.status !== 'resolved'), previous: mine.filter((c) => c.status === 'resolved') };
}

/* ------------------------------------------------------------ list row */
function CaseListRow({ c, s, to, selected }: { c: CaseRecord; s: AppState; to: string; selected?: boolean }) {
  const { l, prefs } = usePrefs();
  return (
    <li>
      <Link to={to} replace={selected !== undefined} aria-current={selected ? 'true' : undefined}
        className={cn('flex min-h-[72px] items-center gap-3 border-s-4 px-4 py-3 transition-colors hover:bg-sky-50',
          selected ? 'border-teal bg-sky-50' : 'border-transparent')}>
        <span aria-hidden className={cn('size-2.5 shrink-0 rounded-full', DOT[c.status])} />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="ltr-text num shrink-0 text-sm font-bold text-teal-600">{c.id}</span>
            <span className="truncate font-bold text-navy">{c.summary.title}</span>
          </span>
          <span className="mt-0.5 block truncate text-sm text-ink-muted">
            {l(orgName(s, c.responsibleOrgId))} <span aria-hidden>·</span> {fmtRelative(c.lastUpdateAt, prefs.lang)}
          </span>
        </span>
        <span className="hidden shrink-0 sm:inline-flex"><StatusBadge status={c.status} /></span>
        <ChevronLeft className="size-5 shrink-0 text-ink-muted ltr:rotate-180" aria-hidden />
      </Link>
    </li>
  );
}

/* ------------------------------------------------------- cases page */
/**
 * حالاتي — master/detail.
 * Desktop (≥1024px): list (≈40%) beside a details panel (≈60%); selecting a row swaps the panel in place (?id=).
 * Mobile: full-screen list; a row opens /app/cases/:id as a full details page with a back link.
 */
export function CustomerCases() {
  const { t } = usePrefs();
  const { id } = useParams();
  const [sp, setSp] = useSearchParams();
  const desktop = useMedia('(min-width: 1024px)');
  const { s, mine, active, previous } = useMyCases();
  useNow(30_000);

  const wanted = id ?? sp.get('id') ?? undefined;
  const wantedCase = mine.find((c) => c.id === wanted);
  const [tab, setTab] = useState<'active' | 'previous'>(wantedCase?.status === 'resolved' ? 'previous' : 'active');
  const [q, setQ] = useState('');
  const isNew = sp.get('new') === '1';

  // mobile: a selected case is a page of its own
  if (!desktop && wanted) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Link to="/app/cases" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-teal-600 underline-offset-4 hover:underline">
          <ArrowRight className="size-5 ltr:rotate-180" aria-hidden />{t('العودة إلى حالاتي', 'Back to my cases')}
        </Link>
        {wantedCase ? <CaseDetails c={wantedCase} s={s} page isNew={isNew} />
          : <Card><EmptyState icon={<FileText className="size-6" />} title={t('الحالة غير موجودة', 'Case not found')} /></Card>}
      </div>
    );
  }

  const base = tab === 'active' ? active : previous;
  const nq = q.trim().toLowerCase();
  const list = nq ? base.filter((c) => c.id.toLowerCase().includes(nq) || c.summary.title.toLowerCase().includes(nq)) : base;
  const selected = desktop ? (list.find((c) => c.id === wanted) ?? list[0]) : undefined;
  const switchTab = (v: 'active' | 'previous') => { setTab(v); if (sp.get('id') || id) setSp({}, { replace: true }); };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-navy">{t('حالاتي', 'My cases')}</h1>
        <LinkButton to="/app/assistant" size="sm" icon={<MessageSquareText className="size-4" aria-hidden />}>{t('رفع حالة جديدة', 'Raise a new case')}</LinkButton>
      </div>
      <div className="grid gap-6 lg:grid-cols-[2fr_3fr] lg:items-start">
        <section aria-label={t('قائمة الحالات', 'Case list')} className="min-w-0">
          <Tabs label={t('تصفية الحالات', 'Filter cases')} value={tab} onChange={switchTab}
            items={[{ id: 'active', label: t('النشطة', 'Active'), count: active.length }, { id: 'previous', label: t('السابقة', 'Previous'), count: previous.length }]} />
          <div className="relative mt-3">
            <label htmlFor="case-q" className="sr-only">{t('ابحث برقم الحالة', 'Search by case number')}</label>
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
            <input id="case-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('ابحث برقم الحالة', 'Search by case number')}
              className="field-input min-h-11 ps-9 text-sm" autoComplete="off" />
          </div>
          <div role="tabpanel" aria-label={tab === 'active' ? t('الحالات النشطة', 'Active cases') : t('الحالات السابقة', 'Previous cases')} className="mt-3">
            {list.length ? (
              <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
                {list.map((c) => desktop
                  ? <CaseListRow key={c.id} c={c} s={s} to={`/app/cases?id=${c.id}`} selected={c.id === selected?.id} />
                  : <CaseListRow key={c.id} c={c} s={s} to={`/app/cases/${c.id}`} />)}
              </ul>
            ) : (
              <Card><EmptyState icon={<FileText className="size-6" />}
                title={nq ? t('لا توجد حالة بهذا الرقم', 'No case matches this number') : tab === 'active' ? t('لا توجد حالات نشطة', 'No active cases') : t('لا توجد حالات سابقة', 'No previous cases')} /></Card>
            )}
          </div>
        </section>
        {desktop && (
          <div className="portal-sticky min-w-0">
            {selected ? <CaseDetails key={selected.id} c={selected} s={s} isNew={isNew && selected.id === wanted} />
              : <Card><EmptyState icon={<FileText className="size-6" />} title={t('اختر حالة لعرض تفاصيلها', 'Choose a case to see its details')} /></Card>}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------------------------------------------- details panel */
function CaseDetails({ c, s, page, isNew }: { c: CaseRecord; s: AppState; page?: boolean; isNew?: boolean }) {
  const { t, l } = usePrefs();
  const { user } = useAuth();
  const [more, setMore] = useState(false);
  const events = useMemo(() => s.events.filter((e) => e.caseId === c.id && e.customerVisible), [s.events, c.id]);
  const unread = s.notifications.some((n) => n.caseId === c.id && n.recipient === user?.id && !n.read);
  useEffect(() => { if (user && unread) services.cases.markRead([user.id], c.id); }, [unread, user, c.id]);
  const resolved = c.status === 'resolved';

  return (
    <article aria-labelledby={`pp-${c.id}`} className="card space-y-5 p-4 sm:p-5">
      <CasePassport c={c} s={s} headingLevel={page ? 1 : 2} />

      {isNew && (
        <Alert tone="success" title={t('تم إنشاء جواز حالتك', 'Your Case Passport was created')}>
          {t(`وصلت قصتك كاملة إلى ${l(orgName(s, c.responsibleOrgId))} — لن تحتاج إلى إعادة شرحها.`, `Your full story reached ${l(orgName(s, c.responsibleOrgId))} — you won’t need to explain it again.`)}
        </Alert>
      )}

      {resolved && c.resolution && (
        <div className="rounded-xl border border-success/30 bg-success-bg p-4 text-sm">
          <p className="font-bold text-navy">{t('الحل', 'Resolution')}</p>
          <p className="mt-1" dir="auto">{c.resolution.text}</p>
        </div>
      )}

      <details className="group rounded-xl border border-line">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 font-bold text-navy [&::-webkit-details-marker]:hidden">
          {t('ملخص الحالة', 'Case summary')}
          <ChevronLeft className="size-5 transition-transform group-open:-rotate-90 ltr:rotate-180 ltr:group-open:rotate-90" aria-hidden />
        </summary>
        <div className="border-t border-line p-4"><SummaryBlock c={c} /></div>
      </details>

      <section aria-labelledby={`tl-${c.id}`}>
        <h3 id={`tl-${c.id}`} className="mb-3 font-bold text-navy">{t('سجل التحديثات', 'Update history')}</h3>
        <Timeline events={events} state={s} newestFirst limit={more ? undefined : 3} compact />
        {events.length > 3 && (
          <button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more}
            className="mt-3 min-h-11 text-sm font-semibold text-teal-600 underline-offset-4 hover:underline">
            {more ? t('عرض أقل', 'Show less') : t(`عرض المزيد (${events.length - 3})`, `Show more (${events.length - 3})`)}
          </button>
        )}
      </section>

      <footer className="border-t border-line pt-4">
        {resolved ? <RateSolution c={c} /> : <AddInfo c={c} />}
      </footer>
    </article>
  );
}

function useActor() {
  const { user } = useAuth();
  return user ? { userId: user.id, name: user.name, role: user.role } : null;
}

function AddInfo({ c }: { c: CaseRecord }) {
  const { t, l, announce } = usePrefs();
  const actor = useActor();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!actor) return;
    try {
      services.cases.customerAddInfo(c.id, actor, text);
      setText(''); setError(''); setOpen(false);
      announce(t('تمت إضافة المعلومة وإبلاغ الجهة المسؤولة', 'Information added and the responsible organization notified'));
    } catch (err) { setError(err instanceof WaslError ? l(err.msg) : t('تعذّرت الإضافة', 'Could not add')); }
  };
  if (!open) return <Button variant="outline" icon={<MessageSquarePlus className="size-5" aria-hidden />} onClick={() => setOpen(true)}>{t('إضافة معلومة', 'Add information')}</Button>;
  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <TextArea label={t('المعلومة الإضافية', 'Additional information')} hint={t('ستصل إلى الجهة المسؤولة وتظهر في سجل التحديثات.', 'It goes to the responsible organization and appears in the update history.')}
        value={text} onChange={(e) => setText(e.target.value)} error={error} rows={3} autoFocus dir="auto" />
      <div className="flex flex-wrap gap-2">
        <Button type="submit">{t('إرسال', 'Send')}</Button>
        <Button type="button" variant="ghost" onClick={() => { setOpen(false); setError(''); }}>{t('إلغاء', 'Cancel')}</Button>
      </div>
    </form>
  );
}

function Stars({ score }: { score: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-hidden>
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={cn('size-5', n <= score ? 'fill-high text-high' : 'text-line-strong')} />)}
    </span>
  );
}

function RateSolution({ c }: { c: CaseRecord }) {
  const { t, l, announce } = usePrefs();
  const actor = useActor();
  const [open, setOpen] = useState(false);
  const [score, setScore] = useState(c.rating?.score ?? 0);
  const [comment, setComment] = useState(c.rating?.comment ?? '');
  const [error, setError] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!actor) return;
    try {
      services.cases.rateResolution(c.id, actor, score, comment);
      setError(''); setOpen(false);
      announce(t('شكرًا لك، تم إرسال تقييمك', 'Thank you, your rating was sent'));
    } catch (err) { setError(err instanceof WaslError ? l(err.msg) : t('تعذّر إرسال التقييم', 'Could not send the rating')); }
  };
  if (!open) {
    return c.rating ? (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm"><span className="font-bold text-navy">{t('تقييمك:', 'Your rating:')}</span><Stars score={c.rating.score} />
          <span className="num">{t(`${c.rating.score} من 5`, `${c.rating.score} of 5`)}</span></p>
        <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>{t('تعديل التقييم', 'Edit rating')}</Button>
      </div>
    ) : <Button variant="outline" icon={<Star className="size-5" aria-hidden />} onClick={() => setOpen(true)}>{t('تقييم الحل', 'Rate the solution')}</Button>;
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <fieldset>
        <legend className="mb-2 font-bold text-navy">{t('كيف تقيّم الحل؟', 'How would you rate the solution?')}</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="grid size-11 cursor-pointer place-items-center rounded-lg has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-teal has-[:focus-visible]:outline-offset-2">
              <input type="radio" name={`rate-${c.id}`} value={n} checked={score === n} onChange={() => setScore(n)} className="sr-only" autoFocus={n === (c.rating?.score ?? 1)} />
              <Star className={cn('size-7', n <= score ? 'fill-high text-high' : 'text-line-strong')} aria-hidden />
              <span className="sr-only">{t(`${n} من 5`, `${n} of 5`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <TextArea label={t('تعليق (اختياري)', 'Comment (optional)')} value={comment} onChange={(e) => setComment(e.target.value)} rows={2} dir="auto" />
      {error && <p className="text-sm font-semibold text-critical" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit">{t('إرسال التقييم', 'Send rating')}</Button>
        <Button type="button" variant="ghost" onClick={() => { setOpen(false); setError(''); }}>{t('إلغاء', 'Cancel')}</Button>
      </div>
    </form>
  );
}
