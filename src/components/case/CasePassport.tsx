import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useUrlFlag } from '../../demo/useUrlParam';
import { QRCodeCanvas } from 'qrcode.react';
import { Check, Copy, Download, Eye, EyeOff, FileText, Fingerprint, Network, Receipt, Share2, ShieldCheck, Smartphone, Timer, Users, Wifi } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { Badge, PriorityBadge, StatusBadge } from '../ui';
import { orgName, orgOf } from '../../services/mock/caseOps';
import { GOV_SERVICES, REGIONS, SERVICES, arHours } from '../../lib/labels';
import { USERS } from '../../data/orgs';
import { cn, fmtDateTime, fmtRelative } from '../../lib/utils';
import { useNow } from '../../hooks/useNow';
import type { AppState, CaseRecord, Lang, ServiceType, User } from '../../types';

/* ------------------------------------------------------------ helpers */
const pad = (n: number) => String(n).padStart(2, '0');
const clock = (d: Date, lang: Lang) => {
  const h = d.getHours(); const pm = h >= 12;
  return `${pad(h % 12 || 12)}:${pad(d.getMinutes())} ${lang === 'ar' ? (pm ? 'م' : 'ص') : pm ? 'PM' : 'AM'}`;
};
/** 06/12/2026 · 02:14 م (Latin digits, like printed documents) */
export const fmtIssued = (iso: string, lang: Lang) => { const d = new Date(iso); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} · ${clock(d, lang)}`; };
/** 06/12 02:10 م */
const fmtStamp = (iso: string, lang: Lang) => { const d = new Date(iso); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${clock(d, lang)}`; };

const digits = (v?: string) => (v ?? '').replace(/\D/g, '');
/** 05X XXX 4821 — always masked except the last 4 digits */
const maskPhone = (v?: string) => { const d = digits(v); return d.length >= 8 ? `${d.slice(0, 2)}X XXX ${d.slice(-4)}` : '—'; };
const showPhone = (v?: string) => { const d = digits(v); return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : maskPhone(v); };
/** 10XXXXXX52 */
const maskId = (v?: string) => { const d = digits(v); return d.length >= 6 ? `${d.slice(0, 2)}${'X'.repeat(d.length - 4)}${d.slice(-2)}` : '—'; };
/** نورة ع. القحطاني — middle names reduced to an initial */
const maskName = (v: string) => { const p = v.trim().split(/\s+/); return p.length < 3 ? v : [p[0], ...p.slice(1, -1).map((x) => `${x[0]}.`), p.at(-1)].join(' '); };

const ICON: Record<ServiceType, typeof Wifi> = { home_internet: Wifi, mobile_network: Smartphone, billing: Receipt, other: FileText, enterprise: Network };

function caseType(c: CaseRecord): [string, string] {
  switch (c.summary.symptom) {
    case 'full_outage': case 'intermittent': return ['انقطاع خدمة', 'Service outage'];
    case 'degraded': return ['ضعف أو بطء الخدمة', 'Degraded service'];
    case 'billing': return ['اعتراض على الفاتورة', 'Billing dispute'];
    default: return c.summary.service === 'billing' ? ['اعتراض على الفاتورة', 'Billing dispute'] : ['بلاغ خدمة', 'Service report'];
  }
}

/** Time remaining as "2 يوم 5 ساعات"; urgent when under 24h or overdue. */
function remaining(c: CaseRecord, lang: Lang, now: number) {
  const ms = new Date(c.deadline).getTime() - now;
  const over = c.overdue || ms < 0;
  const mins = Math.floor(Math.abs(ms) / 60_000), d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
  const x = lang === 'ar'
    ? d ? `${d} يوم ${h} ساعات` : h ? `${h} ساعة ${m} دقيقة` : `${m} دقيقة`
    : d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min`;
  return { text: over ? (lang === 'ar' ? `متجاوزة بـ ${x}` : `${x} overdue`) : x, urgent: over || ms < 24 * 3600_000 };
}

/** Customer identity for the passport: the signed-in owner, with demo fields from the seed when storage predates them. */
function useHolder(c: CaseRecord, s: AppState): User | undefined {
  const { user } = useAuth();
  const u = user?.id === c.customerId ? user : s.users.find((x) => x.id === c.customerId);
  const seed = USERS.find((x) => x.id === c.customerId);
  return u ? { ...seed, ...u, fullName: u.fullName ?? seed?.fullName, phone: u.phone ?? seed?.phone, nationalId: u.nationalId ?? seed?.nationalId } : undefined;
}

/* ----------------------------------------------------------- passport */
/**
 * جواز الحالة (Case Passport) — the digital identity and lifecycle record of one case. The name is a
 * concept: one WSL number that every participating organization sees, from approval to resolution.
 * Layout: identity header (ID, status, priority, SLA) → shared-identity strip → key facts →
 * approved summary → lifecycle → collaboration history. Phone number and national ID are always
 * masked on screen and in the PDF; the service number can be revealed on screen for 5 seconds.
 */
export function CasePassport({ c, s, headingLevel = 2 }: { c: CaseRecord; s: AppState; headingLevel?: 1 | 2 }) {
  const { t, l, prefs } = usePrefs();
  const now = useNow(30_000);
  const holder = useHolder(c, s);
  const card = useRef<HTMLDivElement>(null);
  const [reveal, setReveal] = useState(false);
  useEffect(() => { if (!reveal) return; const id = window.setTimeout(() => setReveal(false), 5000); return () => window.clearTimeout(id); }, [reveal]);

  const lang = prefs.lang;
  const org = orgOf(s, c.responsibleOrgId);
  const orgKind = org?.type === 'intermediary' ? t('منصة وساطة', 'mediation platform') : org?.type === 'operations' ? t('مراجعة مؤقتة لتحديد الجهة المختصة', 'temporary review to find the right organization') : t('مقدم الخدمة', 'service provider');
  const rem = remaining(c, lang, now);
  const Icon = ICON[c.summary.service] ?? FileText;
  const region = c.summary.region ?? holder?.region;
  const gov = c.gov;
  const entity = gov ? (s.gov ?? []).find((e) => e.id === gov.entityId) : undefined;
  const site = gov ? entity?.sites.find((x) => x.id === gov.siteId) : undefined;
  const channel = gov ? t('بوابة المؤسسات والجهات الحكومية', 'Enterprise & Government Portal') : c.channel === 'voice' ? t('المساعد الصوتي', 'Voice assistant') : t('مساعد وصل (محادثة)', 'WASL Assistant (chat)');
  const H = `h${headingLevel}` as const;
  const url = `${window.location.origin}${gov ? '/government' : '/app'}/cases/${c.id}`;
  const closed = c.status === 'resolved';

  /** every organization that has worked on this case, in order of first involvement — all see the same WSL number */
  const participants = useMemo(() => {
    const ids: string[] = [];
    const add = (id?: string) => { if (id && !ids.includes(id)) ids.push(id); };
    s.events.filter((e) => e.caseId === c.id && e.customerVisible).sort((a, b) => a.at.localeCompare(b.at)).forEach((e) => add(e.actorOrgId));
    c.transfers.forEach((x) => { add(x.fromOrgId); add(x.toOrgId); });
    add(c.responsibleOrgId);
    return ids.filter((id) => orgOf(s, id) && id !== gov?.entityId);
  }, [s, c, gov?.entityId]);

  const sla = gov
    ? t(`إصلاح خلال ${arHours(gov.slaHours)} (حسب العقد)`, `Repair within ${gov.slaHours} hours (contract)`)
    : t(`حتى ${fmtIssued(c.deadline, lang)}`, `Due ${fmtIssued(c.deadline, lang)}`);

  const fields: { k: string; v: ReactNode; ltr?: boolean }[] = [
    { k: t('تاريخ الإنشاء', 'Created'), v: <span className="num">{fmtIssued(c.createdAt, lang)}</span> },
    { k: t('نوع الحالة', 'Type'), v: t(...caseType(c)) },
    { k: t('التصنيف الفرعي', 'Subcategory'), v: c.summary.title },
    { k: t('قناة الرفع', 'Channel'), v: channel },
    ...(gov ? [
      { k: t('الجهة المستفيدة', 'Client organization'), v: entity ? l(entity.name) : '—' },
      { k: t('الموقع', 'Site'), v: site ? `${l(site.name)} — ${l(REGIONS[site.region])}` : '—' },
      { k: t('الخدمة', 'Service'), v: `${l(GOV_SERVICES[gov.serviceKind])} — ${l(orgName(s, c.summary.providerId ?? c.responsibleOrgId))}` },
      { k: t('رقم العقد', 'Contract No.'), v: gov.contractId, ltr: true },
      ...(gov.critical ? [{ k: t('تصنيف الخدمة', 'Service class'), v: <Badge tone="critical">{t('خدمة حرجة', 'Critical service')}</Badge> }] : []),
    ] : [{
      k: t('رقم الخدمة', 'Service No.'),
      v: (
        <span className="inline-flex items-center gap-1.5">
          <span className="ltr-text num" dir="ltr" aria-live="polite" data-export-mask={maskPhone(holder?.phone ?? holder?.phoneMasked)}>{reveal ? showPhone(holder?.phone) : maskPhone(holder?.phone ?? holder?.phoneMasked)}</span>
          {holder?.phone && (
            <button type="button" data-no-export onClick={() => setReveal((r) => !r)} aria-pressed={reveal}
              aria-label={reveal ? t('إخفاء رقم الخدمة', 'Hide service number') : t('إظهار رقم الخدمة لمدة 5 ثوانٍ', 'Show service number for 5 seconds')}
              className="pp-eye">{reveal ? <EyeOff aria-hidden /> : <Eye aria-hidden />}</button>
          )}
        </span>
      ),
    },
    { k: t('صاحب الحالة', 'Holder'), v: holder ? maskName(holder.fullName ?? holder.name) : '—' },
    { k: t('الهوية الوطنية', 'National ID'), v: maskId(holder?.nationalId), ltr: true },
    { k: t('المدينة', 'City'), v: region ? l(REGIONS[region]) : '—' }]),
    { k: t('آخر تحديث', 'Last Update'), v: fmtRelative(c.lastUpdateAt, lang, now) },
  ];

  return (
    <div className="space-y-4">
      <div ref={card} className="pp" role="group" aria-labelledby={`pp-${c.id}`}>
        {/* identity header */}
        <div className="pp-head">
          <div className="pp-head-main">
            <p className="pp-kicker">
              <Fingerprint aria-hidden />
              <H id={`pp-${c.id}`} className="pp-title">{t('جواز الحالة', 'Case Passport')}<span className="sr-only"> {c.id}</span></H>
              <span className="pp-kicker-sub">· {t('سجل هوية الحالة ودورة حياتها', 'Case identity & lifecycle record')}</span>
            </p>
            <div className="pp-id-row">
              <span className="pp-cat" aria-hidden><Icon strokeWidth={1.8} /></span>
              <p className="pp-id" dir="ltr">{c.id}</p>
              <span className="sr-only">{t('فئة الحالة: ', 'Case category: ')}{l(SERVICES[c.summary.service])}</span>
            </div>
            <p className="pp-subject">{c.summary.title}</p>
          </div>
          <div className="pp-qr" role="img" aria-label={t(`رمز QR لتتبع الحالة ${c.id}`, `QR code to track case ${c.id}`)}>
            <QRCodeCanvas value={url} size={76} marginSize={1} fgColor="#06314b" bgColor="#ffffff" title={url} />
          </div>
        </div>

        {/* the four facts every participant checks first */}
        <dl className="pp-kpis">
          <div className="pp-kpi"><dt>{t('الحالة', 'Status')}</dt><dd><StatusBadge status={c.status} /></dd></div>
          <div className="pp-kpi"><dt>{t('الأولوية', 'Priority')}</dt><dd><PriorityBadge level={c.priority.level} /></dd></div>
          <div className="pp-kpi pp-kpi-wide"><dt>{t('الجهة المسؤولة', 'Responsible entity')}</dt><dd>{l(orgName(s, c.responsibleOrgId))} <span className="pp-muted">({orgKind})</span></dd></div>
          <div className={cn('pp-kpi pp-kpi-wide', rem.urgent && !closed && 'pp-kpi-alert')}>
            <dt><Timer aria-hidden />{t('مستوى الخدمة (SLA)', 'Service level (SLA)')}</dt>
            <dd className="flex-col items-start!">
              <span>{sla}</span>
              <span className={cn('num text-[0.8125rem]', rem.urgent && !closed ? 'pp-urgent' : 'pp-muted')}>{closed ? t('أُغلقت الحالة', 'Case closed') : t(`المتبقي: ${rem.text}`, `Remaining: ${rem.text}`)}</span>
            </dd>
          </div>
        </dl>

        {/* one identity across organizations */}
        <div className="pp-shared">
          <p className="pp-shared-text">
            <ShieldCheck aria-hidden />
            {t(`هوية واحدة للحالة: يظهر الرقم نفسه `, 'One case identity: the same number ')}<b dir="ltr" className="num">{c.id}</b>{t(' بالبيانات نفسها لدى كل جهة مشاركة.', ' and the same record appear at every participating organization.')}
          </p>
          <ul className="pp-orgs" aria-label={t('الجهات المشاركة في الحالة', 'Organizations on this case')}>
            <li className="pp-org"><Check aria-hidden />{gov ? (entity ? l(entity.name) : t('الجهة المستفيدة', 'Client organization')) : t('العميل', 'Customer')}</li>
            <li className="pp-org"><Check aria-hidden />{t('منصة وصل', 'WASL platform')}</li>
            {participants.filter((id) => id !== 'wasl-ops').map((id) => (
              <li key={id} className={cn('pp-org', id === c.responsibleOrgId && 'pp-org-current')}>
                <Check aria-hidden />{l(orgName(s, id))}{id === c.responsibleOrgId && !closed && <span className="pp-org-tag">{t('المسؤولة الآن', 'Now responsible')}</span>}
              </li>
            ))}
          </ul>
        </div>

        <div className="pp-body">
          <dl className="pp-fields">
            {fields.map((f) => (
              <div key={f.k} className="pp-field">
                <dt>{f.k}</dt>
                <dd className={cn(f.ltr && 'ltr-text num')} dir={f.ltr ? 'ltr' : undefined}>{f.v}</dd>
              </div>
            ))}
          </dl>
          <div className="pp-summary">
            <p className="pp-section-label">{t('ملخص الحالة المعتمد', 'Approved case summary')}</p>
            <p className="pp-summary-text" dir="auto">{c.summary.description}</p>
            {c.approvedAt && <p className="pp-muted text-xs">{t('اعتُمد في ', 'Approved ')}<span className="num">{fmtIssued(c.approvedAt, lang)}</span></p>}
          </div>
        </div>

        <CaseLifecycle c={c} s={s} />
      </div>

      <CollaborationHistory c={c} s={s} />
      <PassportActions c={c} card={card} url={url} onBeforeExport={() => setReveal(false)} />
    </div>
  );
}

/* ---------------------------------------------------------- lifecycle */
/** The case lifecycle as a stepper: done steps with their time, the current step highlighted. */
export function CaseLifecycle({ c, s }: { c: CaseRecord; s: AppState }) {
  const { t, prefs } = usePrefs();
  const ev = (types: string[]) => s.events.filter((e) => e.caseId === c.id && types.includes(e.type)).map((e) => e.at).sort()[0];
  const steps = [
    { label: t('اعتماد الملخص', 'Summary approved'), at: c.approvedAt ?? ev(['summary_approved']) },
    { label: t('إصدار جواز الحالة', 'Passport issued'), at: ev(['passport_created']) ?? c.createdAt },
    { label: t('توجيه للجهة المختصة', 'Routed'), at: ev(['routed']) },
    { label: t('استلام الجهة', 'Received'), at: c.acceptedAt ?? ev(['received', 'accepted', 'jurisdiction_confirmed']) },
    { label: t('قيد المعالجة', 'In progress'), at: ev(['processing_started']) ?? (c.status === 'in_progress' || c.status === 'resolved' ? ev(['progress_update', 'task_created']) : undefined) },
    { label: t('تم الحل', 'Resolved'), at: c.resolution?.at ?? ev(['resolved']) },
  ];
  // a step counts as done if it, or any later step, has happened
  const lastDone = steps.reduce((m, x, i) => (x.at ? i : m), -1);
  const closed = c.status === 'resolved';
  // the latest stage reached is where the case is now (all of them are done once resolved)
  const current = closed ? -1 : lastDone;
  return (
    <section className="pp-life" aria-labelledby={`lc-${c.id}`}>
      <h3 id={`lc-${c.id}`} className="pp-section-label">{t('دورة حياة الحالة', 'Case lifecycle')}</h3>
      <ol className="pp-steps">
        {steps.map((x, i) => {
          const done = closed ? i <= lastDone : i < lastDone;
          return (
            <li key={x.label} className={cn('pp-step', done && 'pp-step-done', i === current && 'pp-step-current')} aria-current={i === current ? 'step' : undefined}>
              <span className="pp-step-dot" aria-hidden>{done ? <Check /> : <span />}</span>
              <span className="pp-step-name">{x.label}</span>
              <span className="pp-step-date num">{x.at ? fmtStamp(x.at, prefs.lang) : t('لاحقًا', 'Later')}{i === current && <b className="pp-step-now">{t('المرحلة الحالية', 'Current stage')}</b>}</span>
              <span className="sr-only">{done ? t(' — مكتملة', ' — done') : i === current ? '' : t(' — لم تبدأ بعد', ' — not yet')}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* ------------------------------------------------------ collaboration */
/** Who did what on this case, across organizations (customer-visible events only). */
function CollaborationHistory({ c, s }: { c: CaseRecord; s: AppState }) {
  const { t, l, prefs } = usePrefs();
  const [all, setAllFlag] = useUrlFlag('collab'); // deep-linkable: ?collab=1 shows every collaboration step
  const setAll = (f: (v: boolean) => boolean) => setAllFlag(f(all));
  const items = s.events
    .filter((e) => e.caseId === c.id && e.customerVisible && (e.actorOrgId || e.type === 'transferred'))
    .sort((a, b) => b.at.localeCompare(a.at));
  if (!items.length) return null;
  const who = (id?: string) => (id ? l(orgName(s, id)) : t('وصل', 'WASL'));
  /** event messages often start with the organization's name already: don't repeat it */
  const strip = (msg: string, name: string) => (msg.startsWith(`${name} — `) || msg.startsWith(`${name}: `) ? msg.slice(name.length + (msg[name.length] === ':' ? 2 : 3)) : msg);
  const shown = all ? items : items.slice(0, 4);
  return (
    <section aria-labelledby={`co-${c.id}`} className="rounded-xl border border-line p-4">
      <h3 id={`co-${c.id}`} className="mb-3 flex items-center gap-2 font-bold text-navy"><Users className="size-4 text-teal-600" aria-hidden />{t('سجل التعاون بين الجهات', 'Collaboration history')}</h3>
      <ol className="space-y-2.5">
        {shown.map((e) => (
          <li key={e.id} className="flex gap-3 text-sm">
            <span className="mt-1.5 size-2 shrink-0 rounded-full bg-teal" aria-hidden />
            <div className="min-w-0">
              <p><b className="text-navy">{who(e.actorOrgId)}</b> — {strip(l(e.message), who(e.actorOrgId))}</p>
              <p className="text-xs text-ink-muted"><time dateTime={e.at}>{fmtDateTime(e.at, prefs.lang)}</time></p>
            </div>
          </li>
        ))}
      </ol>
      {items.length > 4 && (
        <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="mt-2 min-h-11 text-sm font-semibold text-teal-600 underline-offset-4 hover:underline">
          {all ? t('عرض أقل', 'Show less') : t(`عرض الكل (${items.length})`, `Show all (${items.length})`)}
        </button>
      )}
    </section>
  );
}

/* ------------------------------------------------------------ actions */
/** Replace colors html2canvas cannot parse (oklch / color() / color-mix) with plain rgba in the export clone. */
function flattenColors(root: HTMLElement) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const props = ['color', 'background-color', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'outline-color', 'text-decoration-color', 'fill', 'stroke'];
  const toRgba = (v: string) => {
    if (!ctx) return v;
    ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = v; ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`;
  };
  const win = root.ownerDocument.defaultView ?? window;
  for (const el of [root, ...root.querySelectorAll<HTMLElement>('*')]) {
    const cs = win.getComputedStyle(el);
    for (const p of props) {
      const v = cs.getPropertyValue(p);
      if (/oklch|oklab|lab\(|lch\(|color\(|color-mix/.test(v)) el.style.setProperty(p, toRgba(v));
    }
    if (/oklch|oklab|color\(|color-mix/.test(cs.boxShadow)) el.style.boxShadow = 'none';
  }
}

/** Render the passport card to a canvas (privacy: masked values only, reveal button excluded). */
export async function capturePassport(el: HTMLElement) {
  const { default: html2canvas } = await import('html2canvas');
  return html2canvas(el, {
    scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false,
    ignoreElements: (n) => n instanceof HTMLElement && n.hasAttribute('data-no-export'),
    onclone: (_doc, clone) => {
      // privacy: the export always shows masked values, even if a number is revealed on screen
      // screen-reader-only text is invisible on screen; html2canvas ignores its clipping, so drop it from the image
      clone.querySelectorAll('.sr-only').forEach((n) => n.remove());
      // html2canvas mis-aligns inline-flex pills; plain inline blocks render the same badge reliably
      clone.querySelectorAll<HTMLElement>('.pp-field .rounded-full.border, .pp-kpi .rounded-full.border').forEach((b) => {
        Object.assign(b.style, { display: 'inline-block', lineHeight: '18px', paddingTop: '0', paddingBottom: '4px' });
        b.querySelectorAll<HTMLElement>('span[aria-hidden], svg').forEach((d) => { Object.assign(d.style, { display: 'inline-block', verticalAlign: 'middle', marginInlineEnd: '4px' }); });
      });
      // html2canvas draws small Arabic text a few px lower than the browser: give labels room above the values
      clone.querySelectorAll<HTMLElement>('.pp-field dt').forEach((d) => { d.style.paddingBottom = '6px'; });
      clone.querySelectorAll<HTMLElement>('[data-export-mask]').forEach((n) => { n.textContent = n.dataset.exportMask ?? ''; });
      flattenColors(clone);
    },
  });
}

/** Fallback for browsers/contexts where the async Clipboard API is unavailable or refused. */
function legacyCopy(text: string) {
  const ta = document.createElement('textarea');
  ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
  const prev = document.activeElement as HTMLElement | null;
  document.body.appendChild(ta); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove(); prev?.focus();
  return ok;
}

function PassportActions({ c, card, url, onBeforeExport }: { c: CaseRecord; card: React.RefObject<HTMLDivElement | null>; url: string; onBeforeExport: () => void }) {
  const { t, announce } = usePrefs();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => { if (!copied) return; const id = window.setTimeout(() => setCopied(false), 2000); return () => window.clearTimeout(id); }, [copied]);

  const copy = async (text: string, done: string) => {
    setMsg('');
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch { ok = legacyCopy(text); }
    if (ok) { setCopied(true); announce(done); }
    else setMsg(t('تعذّر النسخ — انسخ الرقم يدويًا', 'Could not copy — copy the number manually'));
  };
  const pdf = async () => {
    if (!card.current) return;
    setBusy(true); setMsg('');
    onBeforeExport();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    try {
      const [canvas, { jsPDF }] = await Promise.all([capturePassport(card.current), import('jspdf')]);
      const w = canvas.width / 2, h = canvas.height / 2;
      const doc = new jsPDF({ orientation: w >= h ? 'landscape' : 'portrait', unit: 'px', format: [w + 48, h + 48], hotfixes: ['px_scaling'] });
      doc.addImage(canvas.toDataURL('image/png'), 'PNG', 24, 24, w, h);
      doc.save(`${c.id}-case-passport.pdf`);
      announce(t('تم تجهيز ملف الجواز', 'The passport file is ready'));
    } catch {
      setMsg(t('تعذّر إنشاء الملف. حاول مرة أخرى.', 'Could not create the file. Please try again.'));
    } finally { setBusy(false); }
  };
  const share = async () => {
    const data = { title: t(`جواز الحالة ${c.id}`, `Case Passport ${c.id}`), text: t(`رقم الحالة: ${c.id}`, `Case number: ${c.id}`), url };
    if (navigator.share) {
      try { await navigator.share(data); } catch { /* cancelled */ }
    } else copy(url, t('تم نسخ رابط الحالة', 'Case link copied'));
  };

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="pp-action" onClick={() => copy(c.id, t('تم نسخ رقم الحالة', 'Case number copied'))}>
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}{copied ? t('تم النسخ', 'Copied') : t('نسخ رقم الحالة', 'Copy case number')}
        </button>
        <button type="button" className="pp-action" onClick={pdf} disabled={busy} aria-busy={busy}>
          <Download aria-hidden />{busy ? t('جارٍ التجهيز…', 'Preparing…') : t('تحميل الجواز PDF', 'Download passport PDF')}
        </button>
        <button type="button" className="pp-action" onClick={share}>
          <Share2 aria-hidden />{t('مشاركة', 'Share')}
        </button>
      </div>
      {msg && <p role="alert" className="mt-2 text-sm font-semibold text-critical">{msg}</p>}
    </div>
  );
}
