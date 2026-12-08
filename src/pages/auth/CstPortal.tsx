import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Lock, LogIn, ShieldCheck } from 'lucide-react';
import { useAuth, usePrefs } from '../../app/providers';
import { Alert, Button, Field } from '../../components/ui';
import { DEMO_PASSWORD, USERS } from '../../data/orgs';
import { LangToggle } from '../../layouts/Layouts';
import logoUrl from '../../assets/brand/wasl-logo.png';

/**
 * Private sign-in for CST staff and the WASL operations team.
 * Not linked from any public page (reached only by typing /cst-portal) and marked noindex.
 * PROTOTYPE: employee IDs, password and OTP are simulated in the browser — this is not real security.
 */
// fictional employee IDs → demo accounts (regulatory reviewer vs WASL operations — separate permissions)
const STAFF: Record<string, string> = { 'CST-1024': 'supervisor@regulator.demo', 'OPS-2048': 'ops@wasl.demo' };

function useNoIndex() {
  useEffect(() => {
    const m = document.createElement('meta');
    m.name = 'robots';
    m.content = 'noindex, nofollow';
    document.head.appendChild(m);
    return () => m.remove();
  }, []);
}

export function CstPortal() {
  useNoIndex();
  const { t, announce } = usePrefs();
  const { login } = useAuth();
  const nav = useNavigate();
  const [step, setStep] = useState<'creds' | 'otp'>('creds');
  const [empId, setEmpId] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [code, setCode] = useState('');
  const [errs, setErrs] = useState<{ empId?: string; password?: string; otp?: string }>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const email = STAFF[empId.trim().toUpperCase()];

  const submitCreds = (e: FormEvent) => {
    e.preventDefault();
    const fe: typeof errs = {};
    if (!empId.trim()) fe.empId = t('أدخل الرقم الوظيفي', 'Enter your employee ID');
    if (!password) fe.password = t('أدخل كلمة المرور', 'Enter your password');
    setErrs(fe); setError('');
    if (fe.empId || fe.password) return;
    const u = email && USERS.find((x) => x.email === email);
    if (!u || u.password !== password) { setError(t('الرقم الوظيفي أو كلمة المرور غير صحيحة', 'Incorrect employee ID or password')); return; }
    setCode(String(Math.floor(100000 + Math.random() * 900000)));
    setStep('otp');
    announce(t('تم إرسال رمز التحقق', 'A verification code was sent'));
  };

  const submitOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) { setErrs({ otp: t('أدخل رمز التحقق المكوّن من 6 أرقام', 'Enter the 6-digit verification code') }); return; }
    if (otp.trim() !== code) { setErrs({ otp: t('رمز التحقق غير صحيح', 'Incorrect verification code') }); return; }
    setBusy(true);
    try { await login(email, password); nav('/regulator', { replace: true }); }
    catch { setError(t('تعذّر تسجيل الدخول', 'Could not sign in')); }
    finally { setBusy(false); }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-[72px] max-w-5xl items-center justify-between px-4 sm:px-6">
          <img data-a11y-keep src={logoUrl} alt={t('وصل', 'WASL')} className="h-9 w-auto sm:h-10" />
          <LangToggle />
        </div>
      </header>

      <main id="main" className="flex-1 px-4 pt-10 pb-44 md:py-16" /* mobile: clear the floating accessibility & help buttons */>
        <div className="card mx-auto max-w-md p-6 sm:p-8">
          <span className="grid size-12 place-items-center rounded-lg bg-tint text-secondary" aria-hidden><ShieldCheck className="size-6" /></span>
          <h1 className="type-section mt-4 font-bold text-navy">{t('بوابة الرقابة والتشغيل', 'Oversight & Operations Portal')}</h1>
          <p className="mt-1.5 text-ink-muted">{t('مخصصة لمنسوبي هيئة الاتصالات والفضاء والتقنية وفريق وصل', 'For staff of the Communications, Space & Technology Commission and the WASL team')}</p>

          <div className="mt-6">
            {error && <Alert tone="critical" className="mb-4">{error}</Alert>}
            {step === 'creds' ? (
              <form onSubmit={submitCreds} noValidate className="space-y-4">
                <Field label={t('الرقم الوظيفي', 'Employee ID')} dir="ltr" autoComplete="username" value={empId} onChange={(e) => setEmpId(e.target.value)} error={errs.empId} required />
                <Field label={t('كلمة المرور', 'Password')} type="password" dir="ltr" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errs.password} required />
                <Button type="submit" size="lg" className="w-full" icon={<LogIn className="size-5" aria-hidden />}>{t('متابعة', 'Continue')}</Button>
              </form>
            ) : (
              <form onSubmit={submitOtp} noValidate className="space-y-4">
                <p className="text-ink">{t('أدخل رمز التحقق المرسل إلى جوالك المسجل.', 'Enter the verification code sent to your registered mobile.')}</p>
                <Field label={t('رمز التحقق (OTP)', 'Verification code (OTP)')} dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                  value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} error={errs.otp} required autoFocus />
                <p className="rounded-lg border border-dashed border-line-strong p-3 text-sm text-ink-muted" role="note">
                  {t('عرض تجريبي — لا تُرسل رسائل حقيقية. الرمز:', 'Demo — no real SMS is sent. Code:')} <span className="num font-bold text-navy" dir="ltr">{code}</span>
                </p>
                <Button type="submit" size="lg" className="w-full" loading={busy} icon={<Lock className="size-5" aria-hidden />}>{t('تحقق ودخول', 'Verify & sign in')}</Button>
                <button type="button" onClick={() => { setStep('creds'); setOtp(''); setErrs({}); }} className="w-full text-sm font-medium text-secondary underline-offset-4 hover:underline">
                  {t('رجوع', 'Back')}
                </button>
              </form>
            )}
          </div>

          <p className="mt-6 flex items-center gap-2 border-t border-line pt-4 text-sm font-medium text-navy">
            <Lock className="size-4 shrink-0" aria-hidden />{t('الدخول مقيد بالحسابات المعتمدة فقط', 'Access is restricted to authorized accounts only')}
          </p>
          {step === 'creds' && (
            <p className="mt-3 text-sm text-ink-muted">
              {t('نموذج أولي — الدخول التجريبي ليس أمانًا حقيقيًا.', 'Prototype — demo sign-in is not real security.')}{' '}
              <button type="button" onClick={() => { setEmpId('CST-1024'); setPassword(DEMO_PASSWORD); }} className="font-medium text-secondary underline underline-offset-4">
                {t('حساب المراجع التنظيمي', 'Regulatory reviewer demo')}
              </button>{' · '}
              <button type="button" onClick={() => { setEmpId('OPS-2048'); setPassword(DEMO_PASSWORD); }} className="font-medium text-secondary underline underline-offset-4">
                {t('حساب عمليات وصل', 'WASL operations demo')}
              </button>
            </p>
          )}
        </div>
        <p className="mt-6 text-center">
          <Link to="/" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-secondary underline-offset-4 hover:underline">
            {t('العودة للموقع', 'Back to the website')}<ArrowLeft className="size-4 ltr:rotate-180" aria-hidden />
          </Link>
        </p>
      </main>
    </div>
  );
}
