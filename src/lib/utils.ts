import type { L, Lang } from '../types';

export const cn = (...c: (string | number | bigint | boolean | null | undefined)[]) => c.filter((x) => typeof x === "string" && x).join(" ");

export const uid = (p = 'id') => `${p}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`;

export const nowIso = () => new Date().toISOString();
export const hoursFrom = (iso: string, h: number) => new Date(new Date(iso).getTime() + h * 3600_000).toISOString();
export const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

export const pick = (l: L | undefined, lang: Lang) => (l ? l[lang] : '');

const locale = (lang: Lang) => (lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB');

export function fmtDateTime(iso: string, lang: Lang) {
  return new Intl.DateTimeFormat(locale(lang), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
}
export function fmtDate(iso: string, lang: Lang) {
  return new Intl.DateTimeFormat(locale(lang), { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
}
export function fmtNumber(n: number, lang: Lang) {
  return new Intl.NumberFormat(locale(lang)).format(n);
}

/** Human relative time, e.g. "قبل 5 دقائق" / "in 3 h". */
export function fmtRelative(iso: string, lang: Lang, now = Date.now()) {
  const diff = new Date(iso).getTime() - now;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(locale(lang), { numeric: 'auto' });
  if (abs < 60_000) return lang === 'ar' ? 'الآن' : 'just now';
  if (abs < 3600_000) return rtf.format(Math.round(diff / 60_000), 'minute');
  if (abs < 86400_000) return rtf.format(Math.round(diff / 3600_000), 'hour');
  return rtf.format(Math.round(diff / 86400_000), 'day');
}

/** Remaining time label for deadlines, e.g. "3 س 20 د". */
export function fmtRemaining(deadline: string, lang: Lang, now = Date.now()) {
  const ms = new Date(deadline).getTime() - now;
  const overdue = ms < 0;
  const mins = Math.floor(Math.abs(ms) / 60_000);
  const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
  const parts = lang === 'ar'
    ? [d && `${d} ي`, h && `${h} س`, !d && `${m} د`].filter(Boolean)
    : [d && `${d}d`, h && `${h}h`, !d && `${m}m`].filter(Boolean);
  const txt = parts.join(' ');
  if (overdue) return lang === 'ar' ? `متجاوزة بـ ${txt}` : `${txt} overdue`;
  return lang === 'ar' ? `متبقٍ ${txt}` : `${txt} left`;
}

export function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('');
}
