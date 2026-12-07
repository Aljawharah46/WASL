import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Check, Copy, Download, Eye, EyeOff, FileText, Network, Receipt, Share2, Smartphone, Wifi } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { Badge, PriorityBadge, StatusBadge } from '../ui';
import { Logo, symbolUrl } from '../brand/Logo';
import { orgName, orgOf } from '../../services/mock/caseOps';
import { GOV_SERVICES, REGIONS, SERVICES, arHours } from '../../lib/labels';
import { USERS } from '../../data/orgs';
import { cn, fmtRelative } from '../../lib/utils';
import { useNow } from '../../hooks/useNow';
import type { AppState, CaseRecord, Lang, Priority, Region, ServiceType, User } from '../../types';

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
const MRZ_SERVICE: Record<ServiceType, string> = { home_internet: 'INTERNET', mobile_network: 'MOBILE', billing: 'BILLING', other: 'OTHER', enterprise: 'GOVNET' };
const MRZ_PRIORITY: Record<Priority, string> = { critical: 'P1', high: 'P2', normal: 'P3' };
const MRZ_REGION: Record<Region, string> = { riyadh: 'RIY', jeddah: 'JED', dammam: 'DMM', makkah: 'MKK', madinah: 'MED', other: 'OTH' };
const mrzWord = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]+/g, '<').replace(/^<|<$/g, '');
const mrzLine = (parts: string[]) => parts.filter(Boolean).join('<<').padEnd(44, '<').slice(0, 44);

function caseType(c: CaseRecord): [string, string] {
  switch (c.summary.symptom) {
    case 'full_outage': case 'intermittent': return ['انقطاع خدمة', 'Service outage'];
    case 'degraded': return ['ضعف أو بطء الخدمة', 'Degraded service'];
    case 'billing': return ['اعتراض على الفاتورة', 'Billing dispute'];
    default: return c.summary.service === 'billing' ? ['اعتراض على الفاتورة', 'Billing dispute'] : ['بلاغ خدمة', 'Service report'];
  }
}
const MRZ_TYPE = (c: CaseRecord) => ({ full_outage: 'OUTAGE', intermittent: 'OUTAGE', degraded: 'DEGRADED', billing: 'DISPUTE', other: 'REPORT' }[c.summary.symptom ?? 'other']);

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
 * جواز الحالة — a passport-style data page for one case, followed by the journey as entry stamps
 * and the copy / PDF / share actions. Phone number and national ID are always masked on screen and in
 * the PDF; the service number can be revealed on screen for 5 seconds.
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
  const channel = gov ? t('البوابة الحكومية', 'Government portal') : c.channel === 'voice' ? t('المساعد الصوتي', 'Voice assistant') : t('مساعد وصل (محادثة)', 'WASL Assistant (chat)');
  const H = `h${headingLevel}` as const;
  const url = `${window.location.origin}${gov ? '/government' : '/app'}/cases/${c.id}`;

  const mrz = useMemo(() => {
    const created = new Date(c.createdAt);
    return [
      mrzLine(['WSL', digits(c.id), MRZ_SERVICE[c.summary.service], MRZ_TYPE(c)]),
      mrzLine([mrzWord(orgName(s, c.responsibleOrgId).en), `${created.getFullYear()}${pad(created.getMonth() + 1)}${pad(created.getDate())}${pad(created.getHours())}`, MRZ_PRIORITY[c.priority.level], region ? MRZ_REGION[region] : 'OTH']),
    ];
  }, [c, s, region]);

  const fields: { k: string; v: ReactNode; ltr?: boolean }[] = [
    { k: t('رقم الحالة', 'Case No.'), v: c.id, ltr: true },
    { k: t('تاريخ الإنشاء', 'Created'), v: <span className="num">{fmtIssued(c.createdAt, lang)}</span> },
    { k: t('نوع الحالة', 'Type'), v: t(...caseType(c)) },
    { k: t('التصنيف الفرعي', 'Subcategory'), v: c.summary.title },
    { k: t('قناة الرفع', 'Channel'), v: channel },
    ...(gov ? [
      { k: t('الجهة', 'Entity'), v: entity ? l(entity.name) : '—' },
      { k: t('الموقع', 'Site'), v: site ? `${l(site.name)} — ${l(REGIONS[site.region])}` : '—' },
      { k: t('الخدمة', 'Service'), v: `${l(GOV_SERVICES[gov.serviceKind])} — ${l(orgName(s, c.summary.providerId ?? c.responsibleOrgId))}` },
      { k: t('رقم العقد', 'Contract No.'), v: gov.contractId, ltr: true },
      { k: t('مستوى الخدمة المتفق عليه', 'Agreed service level'), v: t(`إصلاح خلال ${arHours(gov.slaHours)}`, `Repair within ${gov.slaHours} hours`) },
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
    { k: t('الجهة المسؤولة', 'Responsible Entity'), v: `${l(orgName(s, c.responsibleOrgId))} (${orgKind})` },
    { k: t('الأولوية', 'Priority'), v: <PriorityBadge level={c.priority.level} /> },
    { k: t('الحالة', 'Status'), v: <StatusBadge status={c.status} /> },
    {
      k: t('المهلة المتبقية', 'Time Remaining'),
      v: c.status === 'resolved' ? t('أُغلقت الحالة', 'Case closed') : <span className={cn('num', rem.urgent && 'pp-urgent')}>{rem.text}</span>,
    },
    { k: t('آخر تحديث', 'Last Update'), v: fmtRelative(c.lastUpdateAt, lang, now) },
  ];

  return (
    <div className="space-y-4">
      <div className="pp-wrap">
        <div ref={card} className="pp" role="group" aria-labelledby={`pp-${c.id}`}>
          <Guilloche />
          <img src={symbolUrl} alt="" aria-hidden data-a11y-keep className="pp-watermark" />

          <div className="pp-band">
            <div className="flex items-center gap-3">
              <Logo variant="light" size="sm" />
              <H id={`pp-${c.id}`} className="pp-title">{t('جواز الحالة', 'Case Passport')}<span className="sr-only"> {c.id}</span></H>
            </div>
            <div className="pp-band-end">
              <p className="pp-band-alt" lang={lang === 'ar' ? 'en' : 'ar'}>{lang === 'ar' ? 'CASE PASSPORT' : 'جواز الحالة'}</p>
              <p className="pp-band-sub">{t('منصة وصل · حل تقني مستقل مقترح لقطاع الاتصالات', 'WASL platform · An independent proposed solution for the telecom sector')}</p>
            </div>
          </div>

          <div className="pp-body">
            <div className="pp-photo">
              <span className="pp-icon"><Icon aria-hidden strokeWidth={1.6} /><span className="sr-only">{t('فئة الحالة: ', 'Case category: ')}{l(SERVICES[c.summary.service])}</span></span>
              <p className="pp-number" dir="ltr">{c.id}</p>
            </div>
            <dl className="pp-fields">
              {fields.map((f) => (
                <div key={f.k} className="pp-field">
                  <dt>{f.k}</dt>
                  <dd className={cn(f.ltr && 'ltr-text num')} dir={f.ltr ? 'ltr' : undefined}>{f.v}</dd>
                </div>
              ))}
            </dl>
            <div className="pp-qr" role="img" aria-label={t(`رمز QR لتتبع الحالة ${c.id}`, `QR code to track case ${c.id}`)}>
              <QRCodeCanvas value={url} size={72} marginSize={1} fgColor="#06314b" bgColor="#ffffff" title={url} />
            </div>
          </div>

          <div className="pp-foot">
            <div className="pp-mrz" aria-hidden dir="ltr">
              <span>{mrz[0]}</span><span>{mrz[1]}</span>
            </div>
          </div>
        </div>
      </div>

      <CaseStamps c={c} s={s} />
      <PassportActions c={c} card={card} url={url} onBeforeExport={() => setReveal(false)} />
    </div>
  );
}

/** Very fine wave lines, like the security print of a passport page. */
function Guilloche() {
  const lines = Array.from({ length: 14 }, (_, i) => i);
  return (
    <svg className="pp-guilloche" viewBox="0 0 600 400" preserveAspectRatio="none" aria-hidden focusable="false">
      {lines.map((i) => {
        const y = 20 + i * 28; const a = 9 + (i % 3) * 3;
        let d = `M0 ${y}`;
        for (let x = 0; x <= 600; x += 25) d += ` Q${x + 12.5} ${(x / 25) % 2 === 0 ? y - a : y + a} ${x + 25} ${y}`;
        return <path key={i} d={d} />;
      })}
      {lines.slice(0, 10).map((i) => <ellipse key={`e${i}`} cx="300" cy="200" rx={60 + i * 26} ry={30 + i * 15} />)}
    </svg>
  );
}

/* ------------------------------------------------------------- stamps */
const SEEN_KEY = 'wasl.passport.stamps';
const ROT = [-5, 4, -3, 6];

/** The journey as passport entry stamps; a newly reached stage plays a short "stamp" animation once. */
export function CaseStamps({ c, s }: { c: CaseRecord; s: AppState }) {
  const { t, prefs } = usePrefs();
  const ev = (types: string[]) => s.events.filter((e) => e.caseId === c.id && types.includes(e.type)).map((e) => e.at).sort()[0];
  const stages = [
    { label: t('اعتماد الملخص', 'Summary approved'), at: c.approvedAt },
    { label: t('إصدار الجواز', 'Passport issued'), at: ev(['passport_created']) ?? c.createdAt },
    { label: t('استلام الجهة', 'Received by entity'), at: c.acceptedAt ?? ev(['accepted', 'jurisdiction_confirmed', 'processing_started']) },
    { label: t('تم الحل', 'Resolved'), at: c.resolution?.at },
  ];
  const done = stages.filter((x) => x.at).length;

  // which stamps are new since this case was last viewed (first view: none animate)
  const [fresh] = useState(() => {
    try {
      const seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') as Record<string, number>;
      return seen[c.id] === undefined ? done : seen[c.id];
    } catch { return done; }
  });
  useEffect(() => {
    try {
      const seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') as Record<string, number>;
      seen[c.id] = done; localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
    } catch { /* storage unavailable */ }
  }, [c.id, done]);

  return (
    <section aria-labelledby={`st-${c.id}`}>
      <h3 id={`st-${c.id}`} className="mb-2 text-sm font-bold text-ink-muted">{t('أختام رحلة الحالة', 'Case journey stamps')}</h3>
      <ol className="pp-stamps">
        {stages.map((x, i) => (
          <li key={x.label} className={cn('pp-stamp', x.at ? 'pp-stamp-done' : 'pp-stamp-wait', x.at && i >= fresh && 'pp-stamp-new')}
            style={x.at ? { ['--rot' as string]: `${ROT[i]}deg` } : undefined}>
            <span className="pp-stamp-name">{x.label}</span>
            <span className="pp-stamp-date num">{x.at ? fmtStamp(x.at, prefs.lang) : t('بانتظار', 'Pending')}</span>
            <span className="sr-only">{x.at ? t(' — مكتملة', ' — done') : t(' — لم تكتمل بعد', ' — not yet')}</span>
          </li>
        ))}
      </ol>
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
      clone.querySelectorAll<HTMLElement>('.pp-field .rounded-full.border').forEach((b) => {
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
