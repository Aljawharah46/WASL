import { cloneElement, isValidElement, useEffect, useId, useState, type FocusEvent, type MouseEvent, type ReactElement, type ReactNode } from 'react';
import { Info } from 'lucide-react';
import { usePrefs } from '../../app/providers';

type Pair = [string, string];
type HintProps = Record<string, unknown> & {
  onMouseEnter?: (e: MouseEvent) => void; onMouseLeave?: (e: MouseEvent) => void;
  onFocus?: (e: FocusEvent) => void; onBlur?: (e: FocusEvent) => void; 'aria-describedby'?: string;
};

const touchOnly = () => typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches;

/**
 * "تلميحات النص": when the accessibility panel's Text hints setting is on, shows a short
 * explanation for a key control on hover and keyboard focus, adds a tappable info button on
 * touch screens, links the hint with aria-describedby and closes it with Escape.
 * With the setting off it renders its child unchanged.
 */
export function Hint({ hint, children, block }: { hint: Pair; children: ReactElement<HintProps>; block?: boolean }) {
  const { prefs, t } = usePrefs();
  const id = useId();
  const [show, setShow] = useState(false);
  const [touch] = useState(touchOnly);

  useEffect(() => {
    if (!show) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setShow(false); };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [show]);

  if (!prefs.textHints || !isValidElement(children)) return children;
  const p = children.props;
  const child = cloneElement(children, {
    'aria-describedby': [p['aria-describedby'], id].filter(Boolean).join(' '),
    onMouseEnter: (e: MouseEvent) => { p.onMouseEnter?.(e); setShow(true); },
    onMouseLeave: (e: MouseEvent) => { p.onMouseLeave?.(e); setShow(false); },
    onFocus: (e: FocusEvent) => { p.onFocus?.(e); setShow(true); },
    onBlur: (e: FocusEvent) => { p.onBlur?.(e); setShow(false); },
  });
  return (
    <span className={block ? 'relative flex w-full items-center gap-1.5' : 'relative inline-flex items-center gap-1.5'}>
      {child}
      {touch && (
        <button type="button" onClick={() => setShow((s) => !s)} aria-expanded={show} aria-controls={id}
          aria-label={t(`معلومة عن: ${hint[0]}`, `About: ${hint[1]}`)} className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-navy ring-1 ring-line">
          <Info className="size-5" aria-hidden />
        </button>
      )}
      <span id={id} role="tooltip" hidden={!show} className="hint-tip">{t(hint[0], hint[1])}</span>
    </span>
  );
}

/** A non-interactive term (e.g. "جواز الحالة") that becomes focusable when hints are on. */
export function HintTerm({ hint, children, className }: { hint: Pair; children: ReactNode; className?: string }) {
  const { prefs } = usePrefs();
  if (!prefs.textHints) return <span className={className}>{children}</span>;
  return (
    <Hint hint={hint}>
      <span tabIndex={0} className={`${className ?? ''} cursor-help underline decoration-dotted underline-offset-4`}>{children}</span>
    </Hint>
  );
}

export const HINTS = {
  individuals: ['بوابة العملاء: ارفع حالة جديدة وتابع حالاتك', 'Customer portal: raise a new case and follow your cases'] as Pair,
  entities: ['بوابة مقدمي الخدمة والمنصات: لموظفي مقدمي الخدمة ومنصات الوساطة لاستلام الحالات ومعالجتها', 'Providers & Platforms Portal: for provider and mediation staff to receive and handle cases'] as Pair,
  government: ['بوابة المؤسسات والجهات الحكومية: لفرق تقنية المعلومات في المنشآت التي تعتمد على الاتصال — المستشفيات والمصانع وشركات الخدمات اللوجستية والمنشآت الخاصة والجهات الحكومية — لرفع أعطال الاتصال في مواقعها ومتابعتها', 'Enterprise & Government Portal: for IT teams of organizations that depend on connectivity — hospitals, factories, logistics companies, private enterprises and government entities — to report and follow connectivity faults at their sites'] as Pair,
  passport: ['جواز الحالة: هوية رقمية واحدة لحالتك — الرقم والسجل نفسه لدى كل الجهات المشاركة حتى الحل', 'Case Passport: one digital identity for your case — the same number and record at every participating organization until resolution'] as Pair,
  approve: ['اعتماد الملخص: تأكيد أن الملخص يصف مشكلتك بدقة قبل إنشاء الحالة وإرسالها', 'Approve summary: confirm the summary describes your problem before the case is created and sent'] as Pair,
};
