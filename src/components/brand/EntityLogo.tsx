import { usePrefs } from '../../app/providers';
import { cn } from '../../lib/utils';

/**
 * Generic text "logo" for the invented demo brands: initials in a coloured circle (site palette only).
 * Deliberately not a real company logo. Decorative — the entity name is always written next to it.
 */
const BRANDS: Record<string, { ar: string; en: string; cls: string }> = {
  'prov-a': { ar: 'ش', en: 'O', cls: 'bg-brand-teal' },   // شبكة الأفق
  'prov-b': { ar: 'ن', en: 'N', cls: 'bg-brand-navy' },   // نطاق
  'prov-c': { ar: 'م', en: 'M', cls: 'bg-teal-700' },     // مدار نت
  'agg-s': { ar: 'ب', en: 'B', cls: 'bg-navy-700' },      // باقتك
  'agg-y': { ar: 'ق', en: 'Q', cls: 'bg-brand-slate' },   // قارن
  'agg-z': { ar: 'و', en: 'W', cls: 'bg-teal-600' },      // وفّر
};

export function EntityLogo({ id, size = 'sm', className }: { id: string; size?: 'xs' | 'sm' | 'md'; className?: string }) {
  const { prefs } = usePrefs();
  const b = BRANDS[id];
  if (!b) return null;
  return (
    <span aria-hidden className={cn('inline-grid shrink-0 place-items-center rounded-full font-bold leading-none text-white', b.cls,
      size === 'xs' ? 'size-5 text-[10px]' : size === 'sm' ? 'size-7 text-xs' : 'size-9 text-sm', className)}>
      {prefs.lang === 'ar' ? b.ar : b.en}
    </span>
  );
}
