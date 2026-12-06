import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

/** Horizontal bar list — values are always printed as text (no colour-only meaning). */
export function HBars({ items, max, format = (v) => String(v), label }: { items: { label: ReactNode; value: number; tone?: 'teal' | 'navy' | 'critical' | 'high' | 'sky'; note?: ReactNode }[]; max?: number; format?: (v: number) => string; label: string }) {
  const m = max ?? Math.max(1, ...items.map((i) => i.value));
  const tone = { teal: 'bg-teal', navy: 'bg-navy', critical: 'bg-critical', high: 'bg-high', sky: 'bg-sky' };
  return (
    <ul className="space-y-3" aria-label={label}>
      {items.map((it, i) => (
        <li key={i}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
            <span className="font-semibold text-ink">{it.label}</span>
            <span className="num font-bold text-navy">{format(it.value)}</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-sky-50" aria-hidden>
            <div className={cn('h-full rounded-full', tone[it.tone ?? 'teal'])} style={{ width: `${Math.max(2, (it.value / m) * 100)}%` }} />
          </div>
          {it.note && <p className="mt-0.5 text-xs text-ink-muted">{it.note}</p>}
        </li>
      ))}
    </ul>
  );
}

/** Vertical columns with value labels. */
export function Columns({ items, label }: { items: { label: string; value: number }[]; label: string }) {
  const m = Math.max(1, ...items.map((i) => i.value));
  return (
    <figure aria-label={label}>
      <div className="flex h-44 items-end gap-3 border-b border-line px-1" aria-hidden>
        {items.map((it, i) => (
          <div key={i} className="flex flex-1 flex-col items-center justify-end gap-1">
            <span className="num text-sm font-bold text-navy">{it.value}</span>
            <div className={cn('w-full max-w-12 rounded-t-lg', i % 2 ? 'bg-teal' : 'bg-navy')} style={{ height: `${Math.max(4, Math.round((it.value / m) * 140))}px` }} />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-3 px-1" aria-hidden>
        {items.map((it, i) => <span key={i} className="flex-1 text-center text-xs text-ink-muted">{it.label}</span>)}
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>{items.map((it, i) => <tr key={i}><th scope="row">{it.label}</th><td>{it.value}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}

/** One stacked bar with a legend that includes counts. */
export function Stacked({ parts, label }: { parts: { label: string; value: number; cls: string }[]; label: string }) {
  const total = Math.max(1, parts.reduce((a, p) => a + p.value, 0));
  return (
    <figure aria-label={label}>
      <div className="flex h-4 overflow-hidden rounded-full bg-sky-50" aria-hidden>
        {parts.map((p, i) => <div key={i} className={p.cls} style={{ width: `${(p.value / total) * 100}%` }} />)}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {parts.map((p, i) => (
          <li key={i} className="flex items-center gap-1.5"><span aria-hidden className={cn('size-3 rounded-sm', p.cls)} />{p.label}: <b className="num">{p.value}</b></li>
        ))}
      </ul>
    </figure>
  );
}

/** Small ring gauge for a percentage, with the number in the centre. */
export function Ring({ value, label, tone = 'teal' }: { value: number; label: string; tone?: 'teal' | 'high' | 'critical' }) {
  const r = 30, c = 2 * Math.PI * r;
  const col = { teal: 'var(--color-teal)', high: 'var(--color-high)', critical: 'var(--color-critical)' }[tone];
  return (
    <svg viewBox="0 0 80 80" className="size-20 shrink-0" role="img" aria-label={`${label}: ${Math.round(value * 100)}%`}>
      <circle cx="40" cy="40" r={r} fill="none" stroke="var(--color-sky-50)" strokeWidth="9" />
      <circle cx="40" cy="40" r={r} fill="none" stroke={col} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${c * value} ${c}`} transform="rotate(-90 40 40)" />
      <text x="40" y="45" textAnchor="middle" className="num" fontSize="16" fontWeight="700" fill="var(--color-navy)">{Math.round(value * 100)}%</text>
    </svg>
  );
}
