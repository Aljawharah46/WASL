import { Link } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { services } from '../../services';
import { Button, Card, EmptyState, PageHeader } from '../../components/ui';
import { cn, fmtDateTime, fmtRelative } from '../../lib/utils';

export function NotificationsPage() {
  const { t, l, prefs } = usePrefs();
  const { user } = useAuth();
  const s = useAppState();
  if (!user) return null;
  const recipients = user.role === 'customer' ? [user.id] : user.role === 'regulator' ? ['regulator'] : [user.orgId ?? ''];
  const base = user.role === 'customer' ? '/app' : user.role === 'regulator' ? '/regulator' : '/org';
  const list = services.notifications.forRecipient(s, recipients);
  const unread = list.filter((n) => !n.read).length;
  const toneDot = { info: 'bg-info', success: 'bg-success', warning: 'bg-high', critical: 'bg-critical' } as const;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t('الإشعارات', 'Notifications')} sub={unread ? t(`لديك ${unread} إشعارات غير مقروءة`, `You have ${unread} unread`) : t('لا توجد إشعارات غير مقروءة', 'All caught up')}
        actions={unread > 0 && <Button variant="outline" size="sm" icon={<CheckCheck className="size-4" aria-hidden />} onClick={() => services.cases.markRead(recipients)}>{t('تعليم الكل كمقروء', 'Mark all as read')}</Button>} />
      <Card>
        {list.length ? (
          <ul className="divide-y divide-line">
            {list.map((n) => (
              <li key={n.id}>
                <Link to={n.caseId ? `${base}/cases/${n.caseId}` : base} onClick={() => services.cases.markRead(recipients, n.caseId)}
                  className={cn('flex gap-3 px-5 py-4 hover:bg-sky-50', !n.read && 'bg-teal-50/60')}>
                  <span aria-hidden className={cn('mt-2 size-2.5 shrink-0 rounded-full', toneDot[n.tone], n.read && 'opacity-30')} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold text-navy">{l(n.title)}{!n.read && <span className="sr-only">{t(' — غير مقروء', ' — unread')}</span>}</span>
                    <span className="block text-ink-muted">{l(n.body)}</span>
                    <span className="mt-1 block text-xs text-ink-muted"><time dateTime={n.at} title={fmtDateTime(n.at, prefs.lang)}>{fmtRelative(n.at, prefs.lang)}</time>{n.caseId && <> · <span className="ltr-text num">{n.caseId}</span></>}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <EmptyState icon={<Bell className="size-6" />} title={t('لا توجد إشعارات', 'No notifications')} />}
      </Card>
    </div>
  );
}
