import { Compass } from 'lucide-react';
import { usePrefs } from '../app/providers';
import { EmptyState, LinkButton } from '../components/ui';

export function NotFound() {
  const { t } = usePrefs();
  return (
    <div className="mx-auto max-w-xl px-4 py-20">
      <h1 className="sr-only">{t('الصفحة غير موجودة', 'Page not found')}</h1>
      <EmptyState icon={<Compass className="size-6" />} title={t('لم نجد هذه الصفحة', 'We couldn’t find this page')}>
        <LinkButton to="/" className="mt-4">{t('العودة للرئيسية', 'Back to home')}</LinkButton>
      </EmptyState>
    </div>
  );
}
