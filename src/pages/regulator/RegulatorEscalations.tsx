import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, FileWarning, ShieldAlert } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { useAppState } from '../../store/store';
import { services, WaslError } from '../../services';
import { Alert, Badge, Button, Card, DeadlineChip, EmptyState, Modal, PageHeader, PriorityBadge, StatusBadge, TextArea } from '../../components/ui';
import { orgName } from '../../services/mock/caseOps';
import { fmtDateTime } from '../../lib/utils';

export function RegulatorEscalations() {
  const { t, l, prefs, announce } = usePrefs();
  const { actor } = useAuth();
  const s = useAppState();
  const [target, setTarget] = useState<{ id: string; plan: boolean } | null>(null);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const list = s.cases.filter((c) => c.escalated).sort((a, b) => Number(!!a.escalationReviewed) - Number(!!b.escalationReviewed) || b.lastUpdateAt.localeCompare(a.lastUpdateAt));
  const submit = () => {
    if (!target || !actor) return;
    try { services.cases.regulatorReview(target.id, actor, note, target.plan); announce(t('تم تسجيل المراجعة وإشعار الجهة', 'Review recorded and organization notified')); setTarget(null); setNote(''); setErr(''); }
    catch (e) { setErr(e instanceof WaslError ? l(e.msg) : String(e)); }
  };
  return (
    <div>
      <PageHeader title={t('مراجعة التصعيد', 'Escalation review')} sub={t('حالات تجاوزت فيها الجهة المسؤولة المهلة المحددة دون إغلاق، فصعّدها وصل تلقائيًا.', 'Cases where the responsible organization missed the deadline; WASL escalated them automatically.')} />
      <Card>
        {!list.length ? <EmptyState icon={<ShieldAlert className="size-6" />} title={t('لا توجد حالات مصعّدة', 'No escalated cases')}>{t('استخدم «محاكاة تجاوز المهلة» من تحكم العرض لتجربة المسار.', 'Use “Simulate overdue” in the demo control to try the flow.')}</EmptyState> : (
          <ul className="divide-y divide-line">
            {list.map((c) => {
              const esc = s.events.find((e) => e.caseId === c.id && e.type === 'escalated');
              return (
                <li key={c.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link to={`/regulator/cases/${c.id}`} className="font-bold text-navy hover:underline"><span className="ltr-text num text-teal-600">{c.id}</span> — {c.summary.title}</Link>
                      <p className="mt-1 text-sm text-ink-muted">{t('الجهة المسؤولة: ', 'Responsible: ')}<b className="text-ink">{l(orgName(s, c.responsibleOrgId))}</b>{esc && <> · {t('صُعّدت ', 'escalated ')}{fmtDateTime(esc.at, prefs.lang)}</>}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5"><PriorityBadge level={c.priority.level} /><StatusBadge status={c.status} /><DeadlineChip c={c} />
                        {c.escalationReviewed ? <Badge tone="success" icon={<CheckCircle2 className="size-3.5" aria-hidden />}>{t('تمت المراجعة', 'Reviewed')}</Badge> : <Badge tone="critical">{t('بانتظار المراجعة', 'Awaiting review')}</Badge>}
                      </div>
                      {c.escalationReviewed && <p className="mt-2 text-sm"><b>{c.escalationReviewed.by}:</b> {c.escalationReviewed.note}</p>}
                    </div>
                    {c.status !== 'resolved' && (
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="danger" icon={<FileWarning className="size-4" aria-hidden />} onClick={() => setTarget({ id: c.id, plan: true })}>{t('طلب خطة معالجة', 'Request remediation plan')}</Button>
                        <Button size="sm" variant="outline" onClick={() => setTarget({ id: c.id, plan: false })}>{t('تسجيل مراجعة', 'Record review')}</Button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <Modal open={!!target} onClose={() => { setTarget(null); setErr(''); }} title={target?.plan ? t('طلب خطة معالجة عاجلة', 'Request an urgent remediation plan') : t('تسجيل مراجعة التصعيد', 'Record escalation review')}
        footer={<><Button variant="ghost" onClick={() => setTarget(null)}>{t('إلغاء', 'Cancel')}</Button><Button onClick={submit}>{t('إرسال', 'Send')}</Button></>}>
        {err && <Alert tone="critical">{err}</Alert>}
        <p className="text-sm text-ink-muted">{t('ستُضاف الملاحظة إلى سجل الحالة وتُرسل للجهة المسؤولة.', 'The note is added to the case history and sent to the responsible organization.')}</p>
        <TextArea label={t('ملاحظة الجهة المنظمة', 'Regulator note')} value={note} onChange={(e) => setNote(e.target.value)} />
      </Modal>
    </div>
  );
}
