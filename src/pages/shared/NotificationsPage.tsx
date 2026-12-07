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
  const recipients = user.role === 'customer' || user.role === 'government' ? [user.id] : [user.orgId ?? ''];
  const base = user.role === 'customer' ? '/app' : user.role === 'government' ? '/government' : user.role === 'regulator' || user.role === 'operations' ? '/regulator' : '/org';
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
                  className={cn('flex min-h-[72px] items-center gap-3 px-4 py-3 hover:bg-sky-50', !n.read && 'bg-teal-50/60')}>
                  <span aria-hidden className={cn('size-2.5 shrink-0 rounded-full', toneDot[n.tone], n.read && 'opacity-30')} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate font-bold text-navy">{l(n.title)}{!n.read && <span className="sr-only">{t(' — غير مقروء', ' — unread')}</span>}</span>
                      <time dateTime={n.at} title={fmtDateTime(n.at, prefs.lang)} className="shrink-0 text-xs text-ink-muted">{fmtRelative(n.at, prefs.lang)}</time>
                    </span>
                    <span className="block truncate text-sm text-ink-muted">{n.caseId && <><span className="ltr-text num">{n.caseId}</span> · </>}{l(n.body)}</span>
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
