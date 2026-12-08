import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Building2, Lock, LogIn, UserPlus, UserRound } from 'lucide-react';
import { homeFor, useAuth, usePrefs } from '../../app/providers';
import { Alert, Button, Field, Select } from '../../components/ui';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../../data/orgs';
import { REGIONS } from '../../lib/labels';
import { WaslError } from '../../services';
import type { Region, Role } from '../../types';
import { cn } from '../../lib/utils';
import { GOV_ACCOUNTS, GOV_DEMO } from '../../data/gov';
import { GovSecurityNote } from '../../layouts/Layouts';

function AuthFrame({ icon, title, sub, children, aside, tone = 'light' }: { icon: ReactNode; title: string; sub: string; children: ReactNode; aside?: ReactNode; tone?: 'light' | 'dark' }) {
  return (
    <div className="mx-auto grid max-w-5xl gap-6 px-4 sm:px-6 py-10 md:py-16 lg:grid-cols-[1fr_20rem]">
      <div className="card p-6 sm:p-8">
        <span className={cn('grid size-12 place-items-center rounded-2xl', tone === 'dark' ? 'bg-navy text-white' : 'bg-teal-50 text-teal-600')} aria-hidden>{icon}</span>
        <h1 className="type-section mt-4 font-bold text-navy">{title}</h1>
        <p className="mt-1.5 text-ink-muted">{sub}</p>
        <div className="mt-6">{children}</div>
      </div>
      {aside && <aside className="space-y-4">{aside}</aside>}
    </div>
  );
}

function useLoginForm(allowed: Role[]) {
  const { login } = useAuth();
  const { t, l, announce } = usePrefs();
  const nav = useNavigate();
  const loc = useLocation() as { state?: { from?: string } };
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [fieldErr, setFieldErr] = useState<{ email?: string; password?: string }>({});

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const fe: typeof fieldErr = {};
    if (!email.trim()) fe.email = t('أدخل البريد الإلكتروني', 'Enter your email');
    if (!password) fe.password = t('أدخل كلمة المرور', 'Enter your password');
    setFieldErr(fe);
    if (fe.email || fe.password) { announce(t('يوجد حقول مطلوبة', 'Some required fields are empty'), true); return; }
    setBusy(true); setError('');
    try {
      const u = await login(email, password);
      if (!allowed.includes(u.role)) {
        setError(t('هذا الحساب لا يتبع هذه البوابة. استخدم البوابة المخصصة لدورك.', 'This account does not belong to this portal. Use the portal for your role.'));
        return;
      }
      announce(t(`مرحبًا ${u.name}`, `Welcome ${u.name}`));
      nav(loc.state?.from ?? homeFor(u.role), { replace: true });
    } catch (err) {
      setError(err instanceof WaslError ? l(err.msg) : t('تعذّر تسجيل الدخول', 'Could not sign in'));
    } finally { setBusy(false); }
  };
  return { email, setEmail, password, setPassword, error, busy, submit, fieldErr };
}

function LoginForm({ form, cta }: { form: ReturnType<typeof useLoginForm>; cta: string }) {
  const { t } = usePrefs();
  return (
    <form onSubmit={form.submit} noValidate className="space-y-4">
      {form.error && <Alert tone="critical">{form.error}</Alert>}
      <Field label={t('البريد الإلكتروني', 'Email')} type="email" autoComplete="username" inputMode="email" dir="ltr" value={form.email} onChange={(e) => form.setEmail(e.target.value)} error={form.fieldErr.email} required />
      <Field label={t('كلمة المرور', 'Password')} type="password" autoComplete="current-password" dir="ltr" value={form.password} onChange={(e) => form.setPassword(e.target.value)} error={form.fieldErr.password} required />
      <Button type="submit" size="lg" className="w-full" loading={form.busy} icon={<LogIn className="size-5" aria-hidden />}>{cta}</Button>
    </form>
  );
}

function DemoAccounts({ accounts, onPick }: { accounts: { email: string; label: string }[]; onPick: (email: string) => void }) {
  const { t } = usePrefs();
  return (
    <div className="rounded-2xl border-2 border-dashed border-high/50 bg-surface p-4">
      <p className="font-bold text-high">{t('حسابات العرض التجريبي', 'Demonstration accounts')}</p>
      <p className="mt-1 text-sm text-ink-muted">{t('بيانات خيالية للتحكيم فقط. الدخول التجريبي ليس أمانًا حقيقيًا.', 'Fictional, for judging only. Demo sign-in is not real security.')}</p>
      <ul className="mt-3 space-y-2">
        {accounts.map((a) => (
          <li key={a.email}>
            <button type="button" onClick={() => onPick(a.email)} className="w-full rounded-xl border border-line px-3 py-2.5 text-start hover:bg-sky-50">
              <span className="block text-sm font-bold text-navy">{a.label}</span>
              <span className="block text-xs text-ink-muted ltr-text">{a.email}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-ink-muted">{t('اختيار الحساب يملأ النموذج تلقائيًا.', 'Choosing an account fills the form.')}</p>
    </div>
  );
}

export function CustomerLogin() {
  const { t } = usePrefs();
  const form = useLoginForm(['customer']);
  const pick = (email: string) => { form.setEmail(email); form.setPassword(DEMO_PASSWORD); };
  return (
    <AuthFrame icon={<UserRound className="size-6" />} title={t('تسجيل دخول العملاء', 'Customer sign in')} sub={t('تابع حالاتك وابدأ رحلة دعم جديدة مع مساعد وصل.', 'Track your cases and start a new support journey with the WASL Assistant.')}
      aside={<>
        <DemoAccounts accounts={[{ email: DEMO_ACCOUNTS.customer, label: t('نورة القحطاني — عميلة', 'Noura Al-Qahtani — customer') }]} onPick={pick} />
        <div className="card p-4 text-sm">
          <p className="font-bold text-navy">{t('لست عميلًا؟', 'Not a customer?')}</p>
          <ul className="mt-2 space-y-1.5">
            <li><Link to="/org/login" className="font-semibold text-teal-600 underline-offset-4 hover:underline">{t('بوابة مقدمي الخدمة ومنصات الوساطة', 'Providers & mediation portal')}</Link></li>
          </ul>
        </div>
      </>}>
      <LoginForm form={form} cta={t('تسجيل الدخول', 'Sign in')} />
      <p className="mt-5 text-center text-ink-muted">{t('ليس لديك حساب؟', 'No account yet?')} <Link to="/register" className="font-bold text-teal-600 underline-offset-4 hover:underline">{t('أنشئ حسابًا', 'Create one')}</Link></p>
    </AuthFrame>
  );
}

export function Register() {
  const { t, l, announce } = usePrefs();
  const { register } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ name: '', email: '', password: '', confirm: '', region: 'riyadh' as Region, agree: false });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF((o) => ({ ...o, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (f.name.trim().length < 3) er.name = t('اكتب اسمك (3 أحرف على الأقل)', 'Enter your name (min 3 characters)');
    if (!/^\S+@\S+\.\S+$/.test(f.email)) er.email = t('أدخل بريدًا إلكترونيًا صحيحًا', 'Enter a valid email');
    if (f.password.length < 8) er.password = t('كلمة المرور 8 أحرف على الأقل', 'Password must be at least 8 characters');
    if (f.confirm !== f.password) er.confirm = t('كلمتا المرور غير متطابقتين', 'Passwords do not match');
    if (!f.agree) er.agree = t('يلزم الموافقة للمتابعة', 'Consent is required to continue');
    setErrs(er);
    if (Object.keys(er).length) { announce(t(`يوجد ${Object.keys(er).length} أخطاء في النموذج`, `${Object.keys(er).length} errors in the form`), true); return; }
    setBusy(true); setError('');
    try {
      await register({ name: f.name, email: f.email, password: f.password, region: f.region });
      announce(t('تم إنشاء حسابك', 'Your account was created'));
      nav('/app/assistant');
    } catch (err) { setError(err instanceof WaslError ? l(err.msg) : t('تعذّر إنشاء الحساب', 'Could not create account')); }
    finally { setBusy(false); }
  };
  return (
    <AuthFrame icon={<UserPlus className="size-6" />} title={t('إنشاء حساب عميل', 'Create a customer account')} sub={t('حساب واحد لمتابعة جميع حالاتك مع مختلف الجهات.', 'One account to track all your cases across organizations.')}
      aside={<Alert tone="warning" title={t('نموذج أولي — ليس نظام تسجيل دخول آمنًا', 'Prototype — not a secure sign-in system')}>
        <p>{t('استخدم اسمًا وبريدًا إلكترونيًا وهميين، وكلمة مرور تجريبية فقط. لا تُدخل أبدًا كلمة المرور الحقيقية التي تستخدمها في أي حساب آخر.', 'Use a fictional name and email and a demo password only. Never enter a real password you use for any other account.')}</p>
        <p className="mt-1.5">{t('تُحفظ البيانات وكلمة المرور دون تشفير في متصفحك فقط لأغراض العرض، وهذه المصادقة ليست حماية فعلية لبيئة إنتاج.', 'Data and the password are stored unencrypted in your browser only, for demonstration. This authentication is not real production security.')}</p>
      </Alert>}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {error && <Alert tone="critical">{error}</Alert>}
        <Field label={t('الاسم الكامل', 'Full name')} autoComplete="name" value={f.name} onChange={set('name')} error={errs.name} required />
        <Field label={t('البريد الإلكتروني', 'Email')} type="email" dir="ltr" autoComplete="email" value={f.email} onChange={set('email')} error={errs.email} required />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('كلمة المرور', 'Password')} type="password" dir="ltr" autoComplete="new-password" value={f.password} onChange={set('password')} error={errs.password} hint={t('كلمة مرور تجريبية — 8 أحرف على الأقل، وليست كلمتك الحقيقية', 'Demo password — at least 8 characters, not your real one')} required />
          <Field label={t('تأكيد كلمة المرور', 'Confirm password')} type="password" dir="ltr" autoComplete="new-password" value={f.confirm} onChange={set('confirm')} error={errs.confirm} required />
        </div>
        <Select label={t('المدينة', 'City')} value={f.region} onChange={set('region')}>
          {(Object.keys(REGIONS) as Region[]).map((r) => <option key={r} value={r}>{l(REGIONS[r])}</option>)}
        </Select>
        <div>
          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-1 size-5 accent-teal-600" checked={f.agree} onChange={set('agree')} aria-invalid={!!errs.agree || undefined} aria-describedby={errs.agree ? 'agree-err' : undefined} />
            <span className="text-sm">{t('أوافق على مشاركة بيانات حالتي فقط مع الجهات المعنية بها وفق الصلاحيات.', 'I agree that only my case data is shared with the organizations involved, according to permissions.')}</span>
          </label>
          {errs.agree && <p id="agree-err" className="mt-1 text-sm font-medium text-critical">{errs.agree}</p>}
        </div>
        <Button type="submit" size="lg" className="w-full" loading={busy} icon={<UserPlus className="size-5" aria-hidden />}>{t('إنشاء الحساب', 'Create account')}</Button>
      </form>
      <p className="mt-5 text-center text-ink-muted">{t('لديك حساب؟', 'Have an account?')} <Link to="/login" className="font-bold text-teal-600 underline-offset-4 hover:underline">{t('سجّل الدخول', 'Sign in')}</Link></p>
    </AuthFrame>
  );
}

export function OrgLogin() {
  const { t } = usePrefs();
  const form = useLoginForm(['provider', 'intermediary']);
  const pick = (email: string) => { form.setEmail(email); form.setPassword(DEMO_PASSWORD); };
  return (
    <AuthFrame icon={<Building2 className="size-6" />} title={t('بوابة مقدمي الخدمة والمنصات', 'Providers & Platforms Portal')} sub={t('لمقدمي خدمات الاتصالات ومنصات الوساطة. الحسابات تُصدر لموظفي الجهات المشاركة.', 'For telecom providers and mediation platforms. Accounts are issued to staff of participating organizations.')}
      aside={<DemoAccounts onPick={pick} accounts={[
        { email: DEMO_ACCOUNTS.provider, label: t('خالد — سحاب للاتصالات (مقدم خدمة)', 'Khalid — Sahab Telecom (provider)') },
        { email: DEMO_ACCOUNTS.infrastructure, label: t('ليان — ركيزة للبنية التحتية (مقدم خدمة)', 'Layan — Rakeezah Infrastructure (provider)') },
        { email: DEMO_ACCOUNTS.intermediary, label: t('عبدالله — منصة رابط (وساطة)', 'Abdullah — Rabet (mediation)') },
        { email: 'care@ofoq.demo', label: t('ماجد — ضياء موبايل', 'Majed — Diyaa Mobile') },
        { email: 'care@madar.demo', label: t('سلطان — سُرى نت', 'Sultan — Sura Net') },
        { email: 'noc@prov-a.demo', label: t('فهد — شبكة الأفق لاتصال المؤسسات والجهات', 'Fahd — Ofuq Network, enterprise connectivity') },
        { email: 'noc@prov-b.demo', label: t('ريم — نطاق لاتصال المؤسسات والجهات', 'Reem — Nitaq, enterprise connectivity') },
        { email: 'noc@prov-c.demo', label: t('ماجد — مدار نت لاتصال المؤسسات والجهات', 'Majed — Madar Net, enterprise connectivity') },
      ]} />}>
      <LoginForm form={form} cta={t('دخول الموظف', 'Staff sign in')} />
    </AuthFrame>
  );
}

/**
 * Government portal sign-in: entity code + employee ID + password, then a one-time code.
 * PROTOTYPE: the code is generated and shown in the browser — this is not real security.
 */
export function GovLogin() {
  const { t, l, announce } = usePrefs();
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation() as { state?: { from?: string } };
  const [step, setStep] = useState<'creds' | 'otp'>('creds');
  const [code, setCode] = useState('');
  const [empId, setEmpId] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [sent, setSent] = useState('');
  const [errs, setErrs] = useState<{ code?: string; empId?: string; password?: string; otp?: string }>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const email = GOV_ACCOUNTS[`${code.trim().toUpperCase()}|${empId.trim().toUpperCase()}`];

  const submitCreds = async (e: FormEvent) => {
    e.preventDefault();
    const fe: typeof errs = {};
    if (!code.trim()) fe.code = t('أدخل رمز الجهة', 'Enter the entity code');
    if (!empId.trim()) fe.empId = t('أدخل الرقم الوظيفي', 'Enter your employee ID');
    if (!password) fe.password = t('أدخل كلمة المرور', 'Enter your password');
    setErrs(fe); setError('');
    if (fe.code || fe.empId || fe.password) { announce(t('يوجد حقول مطلوبة', 'Some required fields are empty'), true); return; }
    if (!email) { setError(t('رمز الجهة أو الرقم الوظيفي أو كلمة المرور غير صحيحة', 'Incorrect entity code, employee ID or password')); return; }
    setSent(String(Math.floor(100000 + Math.random() * 900000)));
    setStep('otp');
    announce(t('تم إرسال رمز التحقق', 'A verification code was sent'));
  };

  const submitOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) { setErrs({ otp: t('أدخل رمز التحقق المكوّن من 6 أرقام', 'Enter the 6-digit verification code') }); return; }
    if (otp.trim() !== sent) { setErrs({ otp: t('رمز التحقق غير صحيح', 'Incorrect verification code') }); return; }
    setBusy(true); setError('');
    try {
      const u = await login(email, password);
      if (u.role !== 'government') { setError(t('هذا الحساب لا يتبع بوابة المؤسسات والجهات الحكومية.', 'This account does not belong to the Enterprise & Government Portal.')); return; }
      announce(t(`مرحبًا ${u.name}`, `Welcome ${u.name}`));
      nav(loc.state?.from?.startsWith('/government') ? loc.state.from : '/government', { replace: true });
    } catch (err) {
      setStep('creds'); setOtp('');
      setError(err instanceof WaslError ? l(err.msg) : t('تعذّر تسجيل الدخول', 'Could not sign in'));
    } finally { setBusy(false); }
  };

  return (
    <AuthFrame tone="dark" icon={<Building2 className="size-6" />} title={t('بوابة المؤسسات والجهات الحكومية', 'Enterprise & Government Portal')}
      sub={t('لفرق تقنية المعلومات في المنشآت التي تعتمد على الاتصال — المستشفيات والمصانع وشركات الخدمات اللوجستية والمنشآت الخاصة والجهات الحكومية: رفع أعطال الاتصال في مواقع المنشأة ومتابعتها مع مزودي الخدمة.', 'For IT teams of organizations that depend on connectivity — hospitals, factories, logistics companies, private enterprises and government entities: report connectivity faults at your sites and follow them with the providers.')}
      aside={(
        <div className="rounded-2xl border-2 border-dashed border-high/50 bg-surface p-4">
          <p className="font-bold text-high">{t('حساب العرض التجريبي', 'Demonstration account')}</p>
          <p className="mt-1 text-sm text-ink-muted">{t('جهة خيالية: مستشفى حكومي تجريبي. الدخول التجريبي ليس أمانًا حقيقيًا.', 'Fictional entity: Demo Government Hospital. Demo sign-in is not real security.')}</p>
          <button type="button" onClick={() => { setCode(GOV_DEMO.code); setEmpId(GOV_DEMO.employeeId); setPassword(DEMO_PASSWORD); setStep('creds'); }}
            className="mt-3 w-full rounded-xl border border-line px-3 py-2.5 text-start hover:bg-sky-50">
            <span className="block text-sm font-bold text-navy">{t('فريق تقنية المعلومات — مستشفى حكومي تجريبي', 'IT team — Demo Government Hospital')}</span>
            <span className="block text-xs text-ink-muted ltr-text num">{GOV_DEMO.code} · {GOV_DEMO.employeeId}</span>
          </button>
          <p className="mt-2 text-xs text-ink-muted">{t('اختيار الحساب يملأ النموذج تلقائيًا.', 'Choosing the account fills the form.')}</p>
        </div>
      )}>
      {error && <Alert tone="critical" className="mb-4">{error}</Alert>}
      {step === 'creds' ? (
        <form onSubmit={submitCreds} noValidate className="space-y-4">
          <Field label={t('رمز الجهة', 'Entity code')} dir="ltr" autoComplete="organization" value={code} onChange={(e) => setCode(e.target.value)} error={errs.code} required />
          <Field label={t('الرقم الوظيفي', 'Employee ID')} dir="ltr" autoComplete="username" value={empId} onChange={(e) => setEmpId(e.target.value)} error={errs.empId} required />
          <Field label={t('كلمة المرور', 'Password')} type="password" dir="ltr" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errs.password} required />
          <Button type="submit" size="lg" className="w-full" icon={<LogIn className="size-5" aria-hidden />}>{t('متابعة', 'Continue')}</Button>
        </form>
      ) : (
        <form onSubmit={submitOtp} noValidate className="space-y-4">
          <p className="text-ink">{t('أدخل رمز التحقق المرسل إلى جوالك المسجل لدى الجهة.', 'Enter the verification code sent to the mobile registered with your entity.')}</p>
          <Field label={t('رمز التحقق (OTP)', 'Verification code (OTP)')} dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
            value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} error={errs.otp} required autoFocus />
          <p className="rounded-lg border border-dashed border-line-strong p-3 text-sm text-ink-muted" role="note">
            {t('عرض تجريبي — لا تُرسل رسائل حقيقية. الرمز:', 'Demo — no real SMS is sent. Code:')} <span className="num font-bold text-navy" dir="ltr">{sent}</span>
          </p>
          <Button type="submit" size="lg" className="w-full" loading={busy} icon={<Lock className="size-5" aria-hidden />}>{t('تحقق ودخول', 'Verify & sign in')}</Button>
          <button type="button" onClick={() => { setStep('creds'); setOtp(''); setErrs({}); }} className="min-h-11 w-full text-sm font-medium text-secondary underline-offset-4 hover:underline">
            {t('رجوع', 'Back')}
          </button>
        </form>
      )}
      <GovSecurityNote className="mt-6 border-t border-line pt-4" />
    </AuthFrame>
  );
}
