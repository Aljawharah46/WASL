import logoUrl from '../../assets/brand/wasl-logo.png';
import symbolUrl from '../../assets/brand/wasl-symbol.png';
import { cn } from '../../lib/utils';

/**
 * Original WASL logo extracted from the WASL presentation (inspired by the Arabic letter و).
 * `variant="light"` renders the original symbol with a white wordmark for dark surfaces.
 */
export function Logo({ className, variant = 'dark', size = 'md' }: { className?: string; variant?: 'dark' | 'light'; size?: 'sm' | 'md' | 'lg' }) {
  const h = { sm: 'h-8', md: 'h-10', lg: 'h-14' }[size];
  if (variant === 'dark') return <img data-a11y-keep src={logoUrl} alt="وصل — WASL" className={cn(h, 'w-auto', className)} />;
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <span className={cn('grid aspect-square place-items-center rounded-xl bg-white p-1', h)}><img data-a11y-keep src={symbolUrl} alt="" className="h-full w-auto" /></span>
      <span className="text-2xl font-bold text-white leading-none">وصل<span className="sr-only"> — WASL</span></span>
    </span>
  );
}

export function Symbol({ className }: { className?: string }) {
  return <img data-a11y-keep src={symbolUrl} alt="" aria-hidden className={cn('w-auto', className)} />;
}

export { symbolUrl };
