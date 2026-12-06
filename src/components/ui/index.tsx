import { forwardRef, useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, Info, Loader2, X, XCircle } from 'lucide-react';
import { cn, fmtRemaining } from '../../lib/utils';
import { PRIORITIES, STATUSES } from '../../lib/labels';
import type { CaseRecord, CaseStatus, Priority } from '../../types';
import { usePrefs } from '../../app/providers';

/* ---------------------------------------------------------------- Button */
type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'light';
type Size = 'sm' | 'md' | 'lg';
const vCls: Record<Variant, string> = {
  primary: 'bg-navy text-white hover:bg-navy-700 active:bg-navy-900',
  secondary: 'bg-teal-600 text-white hover:bg-teal-700',
  outline: 'border-2 border-navy text-navy bg-surface hover:bg-sky-50',
  ghost: 'text-navy hover:bg-sky-50',
  danger: 'bg-critical text-white hover:brightness-95',
  light: 'bg-white/10 text-white border border-white/25 hover:bg-white/20',
};
const sCls: Record<Size, string> = {
  sm: 'min-h-10 px-3.5 text-sm gap-1.5 rounded-lg',
  md: 'min-h-12 px-5 text-base gap-2 rounded-xl',
  lg: 'min-h-14 px-7 text-lg gap-2.5 rounded-2xl',
};
export const btnCls = (variant: Variant = 'primary', size: Size = 'md', extra?: string) =>
  cn('inline-flex items-center justify-center font-semibold transition-colors duration-200 disabled:opacity-55 select-none text-center max-w-full sm:whitespace-nowrap', vCls[variant], sCls[size], extra);

interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: Variant; size?: Size; loading?: boolean; icon?: ReactNode }
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button({ variant = 'primary', size = 'md', loading, icon, className, children, disabled, ...rest }, ref) {
  return (
    <button ref={ref} type="button" className={btnCls(variant, size, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <Loader2 className="size-5 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
});

export function LinkButton({ variant = 'primary', size = 'md', icon, className, children, ...rest }: LinkProps & { variant?: Variant; size?: Size; icon?: ReactNode }) {
  return <Link className={btnCls(variant, size, className)} {...rest}>{icon}{children}</Link>;
}

export function IconButton({ label, children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button type="button" aria-label={label} title={label} className={cn('inline-flex size-11 items-center justify-center rounded-xl text-navy hover:bg-sky-50 transition-colors', className)} {...rest}>
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ Card */
export function Card({ className, children, as: As = 'section', ...rest }: { className?: string; children: ReactNode; as?: 'section' | 'div' | 'article' | 'aside' } & Record<string, unknown>) {
  return <As className={cn('card', className)} {...rest}>{children}</As>;
}
export function CardHeader({ title, icon, action, sub, id }: { title: ReactNode; icon?: ReactNode; action?: ReactNode; sub?: ReactNode; id?: string }) {
  return (
    <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
      <div className="flex items-start gap-3 min-w-0">
        {icon && <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-600" aria-hidden>{icon}</span>}
        <div className="min-w-0">
          <h2 id={id} className="text-lg font-bold text-navy">{title}</h2>
          {sub && <p className="text-sm text-ink-muted mt-0.5">{sub}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

/* ----------------------------------------------------------------- Badge */
type Tone = 'neutral' | 'teal' | 'navy' | 'critical' | 'high' | 'success' | 'info';
const toneCls: Record<Tone, string> = {
  neutral: 'bg-canvas text-ink-muted border-line',
  teal: 'bg-teal-50 text-teal-700 border-teal/30',
  navy: 'bg-navy text-white border-navy',
  critical: 'bg-critical-bg text-critical border-critical/30',
  high: 'bg-high-bg text-high border-high/30',
  success: 'bg-success-bg text-success border-success/30',
  info: 'bg-info-bg text-info border-info/25',
};
export function Badge({ tone = 'neutral', children, icon, className }: { tone?: Tone; children: ReactNode; icon?: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', toneCls[tone], className)}>
      {icon}{children}
    </span>
  );
}

const pTone: Record<Priority, Tone> = { normal: 'teal', high: 'high', critical: 'critical' };
export function PriorityBadge({ level, className }: { level: Priority; className?: string }) {
  const { l, t } = usePrefs();
  return (
    <Badge tone={pTone[level]} className={className}>
      <span aria-hidden className={cn('size-1.5 rounded-full', level === 'critical' ? 'bg-critical' : level === 'high' ? 'bg-high' : 'bg-teal-600')} />
      <span className="sr-only">{t('الأولوية: ', 'Priority: ')}</span>{l(PRIORITIES[level])}
    </Badge>
  );
}
const sTone: Record<CaseStatus, Tone> = { submitted: 'info', accepted: 'teal', in_progress: 'navy', resolved: 'success' };
export function StatusBadge({ status }: { status: CaseStatus }) {
  const { l } = usePrefs();
  return <Badge tone={sTone[status]}>{status === 'resolved' && <CheckCircle2 className="size-3.5" aria-hidden />}{l(STATUSES[status])}</Badge>;
}

export function DeadlineChip({ c, now = Date.now() }: { c: Pick<CaseRecord, 'deadline' | 'overdue' | 'status'>; now?: number }) {
  const { prefs, t } = usePrefs();
  if (c.status === 'resolved') return null;
  const ms = new Date(c.deadline).getTime() - now;
  const tone: Tone = c.overdue || ms < 0 ? 'critical' : ms < 2 * 3600_000 ? 'high' : 'neutral';
  return (
    <Badge tone={tone} icon={c.overdue || ms < 0 ? <AlertTriangle className="size-3.5" aria-hidden /> : <Clock className="size-3.5" aria-hidden />}>
      <span className="sr-only">{t('المهلة: ', 'Deadline: ')}</span>
      <span className="num">{c.overdue && ms >= 0 ? t('متأخرة', 'Overdue') : fmtRemaining(c.deadline, prefs.lang, now)}</span>
    </Badge>
  );
}

/* ---------------------------------------------------------------- Fields */
interface FieldWrap { label: ReactNode; hint?: ReactNode; error?: string; className?: string }
function useFieldIds() { const id = useId(); return { id, hint: `${id}-hint`, err: `${id}-err` }; }

export function Field({ label, hint, error, className, ...input }: FieldWrap & InputHTMLAttributes<HTMLInputElement>) {
  const ids = useFieldIds();
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={ids.id} className="block text-sm font-semibold text-ink">{label}</label>
      <input id={ids.id} className="field-input" aria-invalid={!!error || undefined}
        aria-describedby={cn(hint && ids.hint, error && ids.err) || undefined} {...input} />
      {hint && <p id={ids.hint} className="text-sm text-ink-muted">{hint}</p>}
      {error && <p id={ids.err} className="text-sm font-medium text-critical flex items-center gap-1"><XCircle className="size-4" aria-hidden />{error}</p>}
    </div>
  );
}
export function TextArea({ label, hint, error, className, ...input }: FieldWrap & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ids = useFieldIds();
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={ids.id} className="block text-sm font-semibold text-ink">{label}</label>
      <textarea id={ids.id} className="field-input min-h-24 leading-relaxed" aria-invalid={!!error || undefined}
        aria-describedby={cn(hint && ids.hint, error && ids.err) || undefined} {...input} />
      {hint && <p id={ids.hint} className="text-sm text-ink-muted">{hint}</p>}
      {error && <p id={ids.err} className="text-sm font-medium text-critical">{error}</p>}
    </div>
  );
}
export function Select({ label, hint, error, className, children, ...input }: FieldWrap & SelectHTMLAttributes<HTMLSelectElement>) {
  const ids = useFieldIds();
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={ids.id} className="block text-sm font-semibold text-ink">{label}</label>
      <select id={ids.id} className="field-input appearance-auto" aria-invalid={!!error || undefined} aria-describedby={cn(hint && ids.hint, error && ids.err) || undefined} {...input}>{children}</select>
      {hint && <p id={ids.hint} className="text-sm text-ink-muted">{hint}</p>}
      {error && <p id={ids.err} className="text-sm font-medium text-critical">{error}</p>}
    </div>
  );
}

/* ----------------------------------------------------------------- Alert */
export function Alert({ tone = 'info', title, children, className }: { tone?: 'info' | 'warning' | 'critical' | 'success'; title?: ReactNode; children?: ReactNode; className?: string }) {
  const map = {
    info: ['bg-info-bg border-info/25 text-info', Info],
    warning: ['bg-high-bg border-high/30 text-high', AlertTriangle],
    critical: ['bg-critical-bg border-critical/30 text-critical', XCircle],
    success: ['bg-success-bg border-success/30 text-success', CheckCircle2],
  } as const;
  const [cls, Icon] = map[tone];
  return (
    <div className={cn('flex gap-3 rounded-xl border p-3.5', cls, className)} role={tone === 'critical' ? 'alert' : undefined}>
      <Icon className="size-5 shrink-0 mt-0.5" aria-hidden />
      <div className="text-sm leading-relaxed text-ink">
        {title && <p className="font-bold mb-0.5">{title}</p>}
        {children}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- Modal */
export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = usePrefs();
  const titleId = useId();
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby={titleId}
      className={cn('m-auto w-[calc(100%-2rem)] rounded-2xl bg-surface p-0 shadow-[var(--shadow-raised)] backdrop:backdrop-blur-[1px]', wide ? 'max-w-2xl' : 'max-w-lg')}>
      {open && (
        <div className="flex max-h-[85vh] flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
            <h2 id={titleId} className="text-lg font-bold text-navy">{title}</h2>
            <IconButton label={t('إغلاق', 'Close')} onClick={onClose}><X className="size-5" aria-hidden /></IconButton>
          </div>
          <div className="overflow-y-auto px-5 py-4 space-y-4">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-4">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

/* ------------------------------------------------------------------ Tabs */
export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: { id: T; label: ReactNode; count?: number }[]; label: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const { prefs } = usePrefs();
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const fwd = prefs.lang === 'ar' ? 'ArrowLeft' : 'ArrowRight';
    const back = prefs.lang === 'ar' ? 'ArrowRight' : 'ArrowLeft';
    let n = i;
    if (e.key === fwd) n = (i + 1) % items.length; else if (e.key === back) n = (i - 1 + items.length) % items.length; else return;
    e.preventDefault(); refs.current[n]?.focus(); onChange(items[n].id);
  };
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 overflow-x-auto rounded-xl bg-sky-50 p-1">
      {items.map((it, i) => (
        <button key={it.id} ref={(el) => { refs.current[i] = el; }} role="tab" type="button" aria-selected={value === it.id} tabIndex={value === it.id ? 0 : -1}
          onClick={() => onChange(it.id)} onKeyDown={(e) => onKey(e, i)}
          className={cn('flex min-h-10 items-center gap-2 rounded-lg px-3.5 text-sm font-semibold whitespace-nowrap transition-colors',
            value === it.id ? 'bg-surface text-navy shadow-sm' : 'text-ink-muted hover:text-navy')}>
          {it.label}
          {it.count !== undefined && <span className={cn('num rounded-full px-1.5 text-xs', value === it.id ? 'bg-navy text-white' : 'bg-line text-ink')}>{it.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------- misc blocks */
export function PageHeader({ eyebrow, title, sub, actions }: { eyebrow?: ReactNode; title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
        <h1 className="text-2xl md:text-3xl font-bold text-navy">{title}</h1>
        {sub && <p className="mt-1.5 text-ink-muted max-w-2xl">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function EmptyState({ icon, title, children }: { icon: ReactNode; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-sky-50 text-teal-600" aria-hidden>{icon}</span>
      <p className="font-bold text-navy">{title}</p>
      {children && <div className="text-sm text-ink-muted max-w-sm">{children}</div>}
    </div>
  );
}

export function Stat({ label, value, icon, tone = 'default', note }: { label: ReactNode; value: ReactNode; icon?: ReactNode; tone?: 'default' | 'critical' | 'high' | 'success'; note?: ReactNode }) {
  const c = { default: 'text-navy', critical: 'text-critical', high: 'text-high', success: 'text-success' }[tone];
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between gap-2 text-sm text-ink-muted">
        <span>{label}</span>{icon && <span aria-hidden className="text-teal-600">{icon}</span>}
      </div>
      <p className={cn('num mt-2 text-3xl font-bold', c)}>{value}</p>
      {note && <p className="mt-1 text-xs text-ink-muted">{note}</p>}
    </div>
  );
}

export function DemoTag({ children }: { children?: ReactNode }) {
  const { t } = usePrefs();
  return <Badge tone="neutral" className="border-dashed">{children ?? t('بيانات توضيحية', 'Demo data')}</Badge>;
}

export function KeyVal({ k, v, className }: { k: ReactNode; v: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-xs font-medium text-ink-muted">{k}</dt>
      <dd className="mt-0.5 text-[0.95rem] font-semibold text-ink break-words">{v}</dd>
    </div>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  const init = name.replace(/^م\.\s*/, '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('');
  return <span aria-hidden className={cn('grid size-10 shrink-0 place-items-center rounded-full bg-sky text-navy text-sm font-bold', className)}>{init}</span>;
}
