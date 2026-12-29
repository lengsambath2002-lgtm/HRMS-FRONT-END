'use client';
import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import Link from 'next/link';
import {
  Input,
  Button,
  Checkbox,
  Select,
  SelectItem,
  Spinner,
  useDisclosure
} from '@nextui-org/react';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { CloseCircle, TickCircle } from 'iconsax-react';
import CodeInput from '@/features/auth/components/CodeInput';
import TermsModal from '@/features/auth/components/TermsModal';
import AuthShell, {
  AuthFormStep,
  AuthSteps,
  authInputClassNames,
  authLinkClass,
  authPrimaryButton,
  authSecondaryButton
} from '@/features/auth/components/AuthShell';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import {
  checkSignupId,
  errorMessage,
  lookupCompanyCode,
  registerEmployee,
  sendSignupEmailCode,
  verifySignupEmail
} from '@/features/employees/api/management';

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const ID_PATTERN = /^[A-Za-z0-9._@-]{3,100}$/;
const RESEND_SECONDS = 60;

type CompanyInfo = {
  code: string;
  name: string;
  departments: { code: string; name: string }[];
};
type Check = { state: 'idle' | 'checking' | 'ok' | 'bad'; message?: string };

/** Runs `fn` once `value` has stopped changing for `ms`. */
function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

/**
 * Employee sign-up on one page: the company code and ID are checked as they are typed, and the email
 * is verified with an emailed code. HR then approves the request and emails a temporary password.
 */
function EmployeeSignup() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const [companyCode, setCompanyCode] = useState(
    (params.get('code') || '').toUpperCase()
  );
  const [company, setCompany] = useState<CompanyInfo | null>(null);
  const [codeCheck, setCodeCheck] = useState<Check>({ state: 'idle' });
  const [idCheck, setIdCheck] = useState<Check>({ state: 'idle' });
  const [form, setForm] = useState({
    userId: '',
    flnm: '',
    eml: '',
    clph_NO: '',
    dvsn_CD: '',
    jbcl_NM: '',
    emp_NO: ''
  });
  // email verification
  const [codeSentTo, setCodeSentTo] = useState('');
  const [otp, setOtp] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [emailToken, setEmailToken] = useState('');
  const [verifiedEmail, setVerifiedEmail] = useState('');

  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const terms = useDisclosure();

  // --- company code, checked as it is typed (or at once with the Check button). Only the answer
  // to the latest lookup is used.
  const lookupSeq = useRef(0);
  const runLookup = useCallback(
    (code: string) => {
      const seq = ++lookupSeq.current;
      setCodeCheck({ state: 'checking' });
      lookupCompanyCode(code)
        .then((res) => {
          if (seq !== lookupSeq.current) return;
          setCompany(res.data.payload);
          setCodeCheck({ state: 'ok' });
        })
        .catch((e) => {
          if (seq !== lookupSeq.current) return;
          setCompany(null);
          setCodeCheck({
            state: 'bad',
            message: errorMessage(e, t('employeeSignup.unknownCode'))
          });
        });
    },
    [t]
  );
  const debouncedCode = useDebounced(companyCode.trim(), 450);
  useEffect(() => {
    if (debouncedCode.length < 3) {
      lookupSeq.current++;
      setCompany(null);
      setCodeCheck({ state: 'idle' });
      return;
    }
    runLookup(debouncedCode);
    return () => {
      lookupSeq.current++;
    };
  }, [debouncedCode, runLookup]);

  // a different company: department list and email proof no longer apply
  useEffect(() => {
    setForm((f) => ({ ...f, dvsn_CD: '' }));
    setEmailToken('');
    setVerifiedEmail('');
    setCodeSentTo('');
    setOtp('');
  }, [company?.code]);

  // --- ID, checked as it is typed
  const debouncedId = useDebounced(form.userId.trim(), 450);
  useEffect(() => {
    if (!debouncedId) {
      setIdCheck({ state: 'idle' });
      return;
    }
    if (!ID_PATTERN.test(debouncedId)) {
      setIdCheck({ state: 'bad', message: t('employeeSignup.idHint') });
      return;
    }
    let live = true;
    setIdCheck({ state: 'checking' });
    checkSignupId(debouncedId, company?.code)
      .then((res) => {
        if (!live) return;
        const p = res.data.payload || {};
        setIdCheck(
          p.available
            ? { state: 'ok' }
            : {
                state: 'bad',
                message: p.message || t('employeeSignup.idTaken')
              }
        );
      })
      .catch(() => live && setIdCheck({ state: 'idle' }));
    return () => {
      live = false;
    };
  }, [debouncedId, company?.code, t]);

  // --- resend countdown
  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((n) => n - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const email = form.eml.trim().toLowerCase();
  const emailOk = EMAIL_PATTERN.test(email);
  const emailVerified = !!emailToken && verifiedEmail === email;
  const otpRef = useRef<HTMLInputElement>(null);

  const sendCode = async () => {
    if (!company || !emailOk) return;
    setSending(true);
    try {
      await sendSignupEmailCode({
        companyCode: company.code,
        eml: email,
        flnm: form.flnm.trim()
      });
      setCodeSentTo(email);
      setOtp('');
      setCooldown(RESEND_SECONDS);
      toast.success(t('employeeSignup.codeSent', { email }));
      setTimeout(() => otpRef.current?.focus(), 50);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSending(false);
    }
  };

  const verify = async (code = otp) => {
    if (!company || code.length !== 6) return;
    setVerifying(true);
    try {
      const res = await verifySignupEmail({
        companyCode: company.code,
        eml: email,
        code
      });
      setEmailToken(res.data.payload.emailToken);
      setVerifiedEmail(email);
      setCodeSentTo('');
      setOtp('');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setVerifying(false);
    }
  };

  const setField = (key: keyof typeof form) => (value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const canSubmit =
    !!company &&
    idCheck.state === 'ok' &&
    !!form.flnm.trim() &&
    emailVerified &&
    !!form.dvsn_CD &&
    agreed &&
    !saving;

  const submit = async () => {
    if (!canSubmit || !company) return;
    setSaving(true);
    try {
      const res = await registerEmployee({
        companyCode: company.code,
        userId: form.userId.trim(),
        flnm: form.flnm.trim(),
        eml: email,
        clph_NO: form.clph_NO.trim(),
        dvsn_CD: form.dvsn_CD,
        jbcl_NM: form.jbcl_NM.trim(),
        emp_NO: form.emp_NO.trim(),
        emailToken
      });
      toast.success(
        t('employeeSignup.requestSent', {
          company: company.name,
          email: res.data.payload.eml
        }),
        { duration: 6000 }
      );
      router.push('/approval');
    } catch (e) {
      const msg = errorMessage(e, t('employeeSignup.failed'));
      if (/verif/i.test(msg)) {
        setEmailToken('');
        setVerifiedEmail('');
      }
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const field = { classNames: authInputClassNames };
  const status = (c: Check) =>
    c.state === 'checking' ? (
      <Spinner size="sm" aria-label={t('employeeSignup.checking')} />
    ) : c.state === 'ok' ? (
      <TickCircle
        size="20"
        variant="Bold"
        color="currentColor"
        aria-hidden
        className="shrink-0 text-success-text"
      />
    ) : c.state === 'bad' ? (
      <CloseCircle
        size="20"
        variant="Bold"
        color="currentColor"
        aria-hidden
        className="shrink-0 text-danger-text"
      />
    ) : null;

  // the same elements on every render, so the resend countdown (a render a second) does not rebuild
  // the department list while it is open
  const departmentItems = useMemo(
    () =>
      (company?.departments || []).map((d) => (
        <SelectItem key={d.code} value={d.code}>
          {d.name}
        </SelectItem>
      )),
    [company]
  );

  // progress: company code → verify email → details (4 = everything filled in)
  const step = !company ? 1 : !emailVerified ? 2 : canSubmit || saving ? 4 : 3;
  const missing = [
    { ok: !!company, label: t('employeeSignup.missingCompany') },
    { ok: !!form.flnm.trim(), label: t('employeeSignup.missingName') },
    { ok: emailVerified, label: t('employeeSignup.missingEmail') },
    { ok: idCheck.state === 'ok', label: t('employeeSignup.missingId') },
    { ok: !!form.dvsn_CD, label: t('employeeSignup.missingDepartment') },
    { ok: agreed, label: t('employeeSignup.missingTerms') }
  ];

  return (
    <>
      <AuthShell
        wide
        backHref="/signup"
        eyebrow={
          <AuthSteps
            current={step}
            steps={[
              t('employeeSignup.stepCompany'),
              t('employeeSignup.stepVerify'),
              t('employeeSignup.stepDetails')
            ]}
          />
        }
        title={t('signup.employeeTitle')}
        subtitle={t('employeeSignup.askCode')}
        footer={
          <>
            {t('signup.haveAccount')}{' '}
            <Link href="/signin" className={authLinkClass}>
              {t('common.signIn')}
            </Link>
          </>
        }
      >
        <form
          className="flex flex-col gap-8"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {/* 1. company */}
          <AuthFormStep
            n={1}
            done={!!company}
            title={t('employeeSignup.stepCompany')}
            hint={t('employeeSignup.companyHint')}
          >
            <div className="flex items-start gap-2">
              <Input
                isRequired
                label={t('employeeSignup.companyCode')}
                placeholder={t('employeeSignup.codePlaceholder')}
                value={companyCode}
                onValueChange={(v) => setCompanyCode(v.toUpperCase())}
                classNames={{
                  ...authInputClassNames,
                  input: `${authInputClassNames.input} font-mono tracking-wider`
                }}
                endContent={status(codeCheck)}
                isInvalid={codeCheck.state === 'bad'}
                errorMessage={codeCheck.message}
                className="min-w-0 flex-1"
              />
              <Button
                type="button"
                className={authSecondaryButton}
                isDisabled={
                  companyCode.trim().length < 3 ||
                  codeCheck.state === 'checking'
                }
                onPress={() => runLookup(companyCode.trim())}
              >
                {t('employeeSignup.check')}
              </Button>
            </div>
            {company && (
              <div
                role="status"
                className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-success-soft p-3 dark:border-emerald-500/30"
              >
                <span
                  aria-hidden
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-background font-bold text-success-text"
                >
                  {company.name.trim().charAt(0).toUpperCase()}
                </span>
                <p className="min-w-0 text-sm font-semibold leading-6 text-success-text">
                  {t('employeeSignup.codeFound', { company: company.name })}
                </p>
              </div>
            )}
          </AuthFormStep>

          {/* 2. name, email and its code */}
          <AuthFormStep
            n={2}
            done={emailVerified}
            title={t('employeeSignup.stepVerify')}
            hint={t('employeeSignup.verifyHint')}
          >
            <Input
              {...field}
              isRequired
              label={t('employeeSignup.fullName')}
              value={form.flnm}
              onValueChange={setField('flnm')}
              autoComplete="name"
            />
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
              <Input
                {...field}
                isRequired
                type="email"
                label={t('employeeSignup.email')}
                autoComplete="email"
                value={form.eml}
                onValueChange={setField('eml')}
                isReadOnly={emailVerified}
                isInvalid={!!form.eml && !emailOk}
                errorMessage={t('common.emailInvalid')}
                className="min-w-0 flex-1"
                endContent={
                  emailVerified ? (
                    <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-success-text">
                      <TickCircle
                        size="18"
                        variant="Bold"
                        color="currentColor"
                        aria-hidden
                      />{' '}
                      {t('employeeSignup.verified')}
                    </span>
                  ) : null
                }
              />
              {emailVerified ? (
                <Button
                  type="button"
                  variant="light"
                  className={`${authSecondaryButton} w-full sm:w-auto`}
                  onPress={() => {
                    setEmailToken('');
                    setVerifiedEmail('');
                  }}
                >
                  {t('employeeSignup.changeEmail')}
                </Button>
              ) : (
                <Button
                  type="button"
                  className={`${authSecondaryButton} w-full sm:w-auto`}
                  isLoading={sending}
                  isDisabled={!company || !emailOk || cooldown > 0}
                  onPress={sendCode}
                >
                  {/* codeSentTo is '' until a code is sent: never 'Resend' before that */}
                  {cooldown > 0 && !!codeSentTo && codeSentTo === email
                    ? t('employeeSignup.resendIn', { n: cooldown })
                    : !!codeSentTo && codeSentTo === email
                    ? t('employeeSignup.resend')
                    : t('employeeSignup.sendCode')}
                </Button>
              )}
            </div>
            {!emailVerified && codeSentTo && codeSentTo === email && (
              <div className="flex flex-col gap-4 rounded-2xl border border-indigo-100 bg-primary-soft p-4 dark:border-indigo-500/30">
                <p
                  aria-live="polite"
                  className="text-sm leading-6 text-secondary-fg"
                >
                  {t('employeeSignup.codeSent', { email })}
                </p>
                <CodeInput
                  ref={otpRef}
                  label={t('employeeSignup.otp')}
                  value={otp}
                  onChange={(digits) => {
                    setOtp(digits);
                    if (digits.length === 6) verify(digits);
                  }}
                  description={verifying ? t('signin.verifying') : undefined}
                />
                <Button
                  type="button"
                  className={authPrimaryButton}
                  isLoading={verifying}
                  isDisabled={otp.length !== 6}
                  onPress={() => verify()}
                >
                  {t('employeeSignup.verify')}
                </Button>
              </div>
            )}
            {emailVerified && (
              <p
                role="status"
                className="flex items-center gap-2 rounded-xl bg-success-soft px-3 py-2.5 text-sm font-medium leading-6 text-success-text"
              >
                <TickCircle
                  size="18"
                  variant="Bold"
                  color="currentColor"
                  aria-hidden
                  className="shrink-0"
                />
                <span className="min-w-0 break-words">
                  {t('employeeSignup.verifiedNote', { email })}
                </span>
              </p>
            )}
          </AuthFormStep>

          {/* 3. sign-in ID and job */}
          <AuthFormStep
            n={3}
            done={step === 4}
            title={t('employeeSignup.stepDetails')}
            hint={t('employeeSignup.detailsHint')}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                {...field}
                isRequired
                label={t('employeeSignup.id')}
                autoComplete="username"
                value={form.userId}
                onValueChange={setField('userId')}
                endContent={status(idCheck)}
                isInvalid={idCheck.state === 'bad'}
                errorMessage={idCheck.message}
                description={
                  idCheck.state === 'ok' ? (
                    <span className="font-medium text-success-text">
                      {t('employeeSignup.idAvailable')}
                    </span>
                  ) : (
                    t('employeeSignup.idHint')
                  )
                }
              />
              <Input
                {...field}
                type="tel"
                label={t('employeeSignup.phone')}
                value={form.clph_NO}
                onValueChange={setField('clph_NO')}
                autoComplete="tel"
              />
            </div>
            <Select
              isRequired
              isDisabled={!company}
              label={t('employeeSignup.department')}
              placeholder={
                company ? undefined : t('employeeSignup.departmentFirst')
              }
              selectedKeys={form.dvsn_CD ? [form.dvsn_CD] : []}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, dvsn_CD: e.target.value }))
              }
              // on phones, opening the list near the bottom scrolls the page: keep it open
              popoverProps={{ shouldCloseOnScroll: false }}
              classNames={{
                trigger: authInputClassNames.inputWrapper,
                label: authInputClassNames.label
              }}
            >
              {departmentItems}
            </Select>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                {...field}
                label={t('employeeSignup.position')}
                value={form.jbcl_NM}
                onValueChange={setField('jbcl_NM')}
              />
              <Input
                {...field}
                label={t('employeeSignup.employeeNo')}
                value={form.emp_NO}
                onValueChange={setField('emp_NO')}
              />
            </div>
          </AuthFormStep>

          <div className="flex flex-col gap-4 border-t border-border pt-6">
            <Checkbox
              size="sm"
              isSelected={agreed}
              onValueChange={setAgreed}
              color="primary"
              classNames={{ base: 'min-h-10' }}
            >
              <span className="text-sm leading-6 text-secondary-fg">
                {t('common.agreeTo')}{' '}
                <button
                  type="button"
                  onClick={terms.onOpen}
                  className={authLinkClass}
                >
                  {t('common.terms')}
                </button>
              </span>
            </Checkbox>
            <Button
              type="submit"
              className={authPrimaryButton}
              isDisabled={!canSubmit}
              isLoading={saving}
            >
              {t('employeeSignup.sendRequest')}
            </Button>
            {!canSubmit && !saving && (
              <div className="rounded-xl bg-gray-50 p-3 dark:bg-white/[0.03]">
                <p className="text-xs font-medium text-secondary-fg">
                  {t('employeeSignup.missingTitle')}
                </p>
                <ul className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1.5 min-[400px]:grid-cols-2">
                  {missing.map((m) => (
                    <li
                      key={m.label}
                      className={`flex items-start gap-2 text-xs leading-5 ${
                        m.ok ? 'text-success-text' : 'text-muted-foreground'
                      }`}
                    >
                      <span
                        aria-hidden
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                          m.ok
                            ? 'bg-emerald-500 text-white'
                            : 'border border-gray-300 dark:border-gray-600'
                        }`}
                      >
                        {m.ok ? '✓' : ''}
                      </span>
                      <span>
                        {m.ok && (
                          <span className="sr-only">
                            {t('companySignup.ruleOk')}:{' '}
                          </span>
                        )}
                        {m.label}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </form>
      </AuthShell>
      <TermsModal isOpen={terms.isOpen} onOpenChange={terms.onOpenChange} />
    </>
  );
}

export default function EmployeeSignupPage() {
  return (
    <Suspense>
      <EmployeeSignup />
    </Suspense>
  );
}
