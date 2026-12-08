import { useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useUrlFlag } from '../../demo/useUrlParam';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlarmClock, ArrowRight, ChevronLeft, FilePlus2, FileText, MessageSquarePlus, MessageSquareText, Search, Star } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { Alert, Badge, Button, Card, EmptyState, LinkButton, StatusBadge, Tabs, TextArea } from '../../components/ui';
import { entityProviders, govEntity, slaProgress } from '../../services/mock/govOps';
import { ProviderFilter } from '../gov/GovPages';
import { arHours } from '../../lib/labels';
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
  const { t, l, prefs } = usePrefs();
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
          {c.gov?.critical && <span className="mt-1 inline-flex"><Badge tone="critical">{t('خدمة حرجة', 'Critical service')}</Badge></span>}
          <span className="mt-0.5 block truncate text-sm text-ink-muted">
            {c.gov && t('المزود: ', 'Provider: ')}{l(orgName(s, c.gov ? c.summary.providerId ?? c.responsibleOrgId : c.responsibleOrgId))} <span aria-hidden>·</span> {fmtRelative(c.lastUpdateAt, prefs.lang)}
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
const PATHS = {
  customer: { active: '/app/cases', previous: '/app/cases/previous', one: '/app/cases', create: '/app/assistant' },
  gov: { active: '/government/cases', previous: '/government/cases/previous', one: '/government/cases', create: '/government/new' },
} as const;

/** Shared by the customer portal and the government portal (same master/detail and passport). */
export function CustomerCases({ view, portal = 'customer' }: { view?: 'active' | 'previous'; portal?: 'customer' | 'gov' }) {
  const LIST_PATH = PATHS[portal];
  const { t } = usePrefs();
  const { id } = useParams();
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  const desktop = useMedia('(min-width: 1024px)');
  const { s, mine, active, previous } = useMyCases();
  useNow(30_000);

  const wanted = id ?? sp.get('id') ?? undefined;
  const wantedCase = mine.find((c) => c.id === wanted);
  const wantedView = wantedCase ? (wantedCase.status === 'resolved' ? 'previous' : 'active') : undefined;
  // the list shown follows the route (الحالات النشطة / الحالات السابقة); a case opened by id picks its own list
  const tab: 'active' | 'previous' = view ?? wantedView ?? 'active';
  const [q, setQ] = useState('');
  const [provider, setProvider] = useState('');
  const { user } = useAuth();
  const entity = portal === 'gov' ? govEntity(s, user?.orgId) : undefined;
  const isNew = sp.get('new') === '1';

  // a case opened from the other list (e.g. from a notification) moves to the list it belongs to
  if (view && wantedView && wantedView !== view) {
    return <Navigate to={`${LIST_PATH[wantedView]}?${sp.toString()}`} replace />;
  }

  // mobile: a selected case is a page of its own
  if (!desktop && wanted) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Link to={LIST_PATH[wantedView ?? tab]} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-teal-600 underline-offset-4 hover:underline">
          <ArrowRight className="size-5 ltr:rotate-180" aria-hidden />{t('العودة إلى حالاتي', 'Back to my cases')}
        </Link>
        {wantedCase ? <CaseDetails c={wantedCase} s={s} page isNew={isNew} />
          : <Card><EmptyState icon={<FileText className="size-6" />} title={t('الحالة غير موجودة', 'Case not found')} /></Card>}
      </div>
    );
  }

  const base = tab === 'active' ? active : previous;
  const nq = q.trim().toLowerCase();
  const byProvider = provider ? base.filter((c) => c.summary.providerId === provider) : base;
  const list = nq ? byProvider.filter((c) => c.id.toLowerCase().includes(nq) || c.summary.title.toLowerCase().includes(nq)) : byProvider;
  const selected = desktop ? (list.find((c) => c.id === wanted) ?? list[0]) : undefined;
  const switchTab = (v: 'active' | 'previous') => navigate(LIST_PATH[v]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-navy">{tab === 'active' ? t('الحالات النشطة', 'Active cases') : t('الحالات السابقة', 'Previous cases')}</h1>
        <LinkButton to={LIST_PATH.create} size="sm" icon={portal === 'gov' ? <FilePlus2 className="size-4" aria-hidden /> : <MessageSquareText className="size-4" aria-hidden />}>{t('رفع حالة جديدة', 'Raise a new case')}</LinkButton>
      </div>
      <div className="grid gap-6 lg:grid-cols-[2fr_3fr] lg:items-start">
        <section aria-label={t('قائمة الحالات', 'Case list')} className="min-w-0">
          <Tabs label={t('تصفية الحالات', 'Filter cases')} value={tab} onChange={switchTab}
            items={[{ id: 'active', label: t('النشطة', 'Active'), count: active.length }, { id: 'previous', label: t('السابقة', 'Previous'), count: previous.length }]} />
          {entity && <div className="mt-3"><ProviderFilter providers={entityProviders(entity)} value={provider} onChange={setProvider} /></div>}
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
                  ? <CaseListRow key={c.id} c={c} s={s} to={`${LIST_PATH[tab]}?id=${c.id}`} selected={c.id === selected?.id} />
                  : <CaseListRow key={c.id} c={c} s={s} to={`${LIST_PATH.one}/${c.id}`} />)}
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
  const [more, setMoreFlag] = useUrlFlag('history'); // deep-linkable: ?history=1 shows the full update history
  const setMore = (f: (m: boolean) => boolean) => setMoreFlag(f(more));
  const events = useMemo(() => s.events.filter((e) => e.caseId === c.id && e.customerVisible), [s.events, c.id]);
  const unread = s.notifications.some((n) => n.caseId === c.id && n.recipient === user?.id && !n.read);
  useEffect(() => { if (user && unread) services.cases.markRead([user.id], c.id); }, [unread, user, c.id]);
  const resolved = c.status === 'resolved';

  return (
    <article aria-labelledby={`pp-${c.id}`} className="card space-y-5 p-4 sm:p-5">
      <CasePassport c={c} s={s} headingLevel={page ? 1 : 2} />
      {c.gov && <SlaPanel c={c} />}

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

      <details id="case-summary" className="group rounded-xl border border-line">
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

/** Contract SLA countdown for a government case — alert from 75% of the agreed repair time. */
function SlaPanel({ c }: { c: CaseRecord }) {
  const { t, prefs } = usePrefs();
  const now = useNow(30_000);
  const p = slaProgress(c, now);
  if (!p || !c.gov) return null;
  const pct = Math.min(100, Math.round(p.used * 100));
  const left = p.dueAt - now;
  const mins = Math.floor(Math.abs(left) / 60_000), h = Math.floor(mins / 60), m = mins % 60;
  const span = prefs.lang === 'ar' ? (h ? `${h} ساعة ${m} دقيقة` : `${m} دقيقة`) : (h ? `${h} h ${m} min` : `${m} min`);
  const resolved = !!c.resolution;
  const tone = resolved ? (p.met ? 'success' : 'critical') : p.breached ? 'critical' : p.alert ? 'high' : 'teal';
  const bar = { success: 'bg-success', critical: 'bg-critical', high: 'bg-high', teal: 'bg-teal' }[tone];
  return (
    <section aria-labelledby={`sla-${c.id}`} className="rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`sla-${c.id}`} className="flex items-center gap-2 font-bold text-navy"><AlarmClock className="size-5 text-teal-600" aria-hidden />{t('مهلة العقد', 'Contract SLA')}</h3>
        <span className="text-sm text-ink-muted">{t(`إصلاح خلال ${arHours(c.gov.slaHours)} · العقد ${c.gov.contractId}`, `Repair within ${c.gov.slaHours} hours · contract ${c.gov.contractId}`)}</span>
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-sky-50" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}
        aria-label={t('نسبة المستهلك من مهلة العقد', 'Share of the contract SLA used')}>
        <div className={cn('h-full rounded-full', bar)} style={{ width: `${Math.max(2, pct)}%` }} />
      </div>
      <p className="mt-2 text-sm">
        <span className="num font-bold text-navy">{pct}%</span>{' '}
        {resolved
          ? (p.met ? t('— حُلّت ضمن مهلة العقد', '— resolved within the contract SLA') : t('— حُلّت بعد تجاوز مهلة العقد', '— resolved after the contract SLA'))
          : p.breached ? t(`— تجاوزت مهلة العقد بـ ${span}`, `— SLA exceeded by ${span}`) : t(`— المتبقي ${span}`, `— ${span} left`)}
      </p>
      {!resolved && p.alert && (
        <Alert tone={p.breached ? 'critical' : 'warning'} className="mt-3">
          {p.breached
            ? t('تجاوزت الحالة مهلة العقد — أُبلغ المزود وتُتابع مع جهة الرقابة.', 'The case passed the contract SLA — the provider was alerted and oversight is following up.')
            : t('تنبيه: استُهلك 75% أو أكثر من مهلة العقد.', 'Alert: 75% or more of the contract SLA has been used.')}
        </Alert>
      )}
    </section>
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
