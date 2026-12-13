'use client';
import React, { Suspense, useEffect, useRef, useState } from 'react';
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
import TermsModal from '@/features/auth/components/TermsModal';
import AuthShell, {
  AuthSection,
  authInputClassNames,
  authPrimaryButton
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

  // --- company code, checked as it is typed
  const debouncedCode = useDebounced(companyCode.trim(), 450);
  useEffect(() => {
    if (debouncedCode.length < 3) {
      setCompany(null);
      setCodeCheck({ state: 'idle' });
      return;
    }
    let live = true;
    setCodeCheck({ state: 'checking' });
    lookupCompanyCode(debouncedCode)
      .then((res) => {
        if (!live) return;
        setCompany(res.data.payload);
        setCodeCheck({ state: 'ok' });
      })
      .catch((e) => {
        if (!live) return;
        setCompany(null);
        setCodeCheck({
          state: 'bad',
          message: errorMessage(e, t('employeeSignup.unknownCode'))
        });
      });
    return () => {
      live = false;
    };
  }, [debouncedCode, t]);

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
      <Spinner size="sm" />
    ) : c.state === 'ok' ? (
      <TickCircle size="20" variant="Bold" color="#059669" />
    ) : c.state === 'bad' ? (
      <CloseCircle size="20" variant="Bold" color="#DC2626" />
    ) : null;

  return (
    <>
      <AuthShell
        wide
        title={t('signup.employeeTitle')}
        subtitle={t('employeeSignup.askCode')}
        footer={
          <>
            <Link
              href="/signup"
              className="font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300"
            >
              ← {t('common.back')}
            </Link>
            <span className="mx-3 text-gray-300">|</span>
            {t('signup.haveAccount')}{' '}
            <Link
              href="/signin"
              className="font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              {t('common.signIn')}
            </Link>
          </>
        }
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          {/* company */}
          <AuthSection>{t('employeeSignup.company')}</AuthSection>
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
            description={
              company ? (
                <span className="font-medium text-emerald-700 dark:text-emerald-300">
                  {t('employeeSignup.codeFound', { company: company.name })}
                </span>
              ) : undefined
            }
          />

          {/* person */}
          <AuthSection>{t('employeeSignup.yourDetails')}</AuthSection>
          <Input
            {...field}
            isRequired
            label={t('employeeSignup.fullName')}
            value={form.flnm}
            onValueChange={setField('flnm')}
            autoComplete="name"
          />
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
                idCheck.state === 'ok'
                  ? t('employeeSignup.idAvailable')
                  : t('employeeSignup.idHint')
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

          {/* email + code */}
          <div className="flex items-start gap-2">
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
              endContent={
                emailVerified ? (
                  <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-700">
                    <TickCircle size="18" variant="Bold" color="#059669" />{' '}
                    {t('employeeSignup.verified')}
                  </span>
                ) : null
              }
            />
            {emailVerified ? (
              <Button
                type="button"
                variant="light"
                className="h-12 rounded-xl px-4 font-medium text-gray-600"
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
                className="h-12 shrink-0 rounded-xl bg-indigo-50 px-5 font-semibold text-indigo-700 hover:bg-indigo-100"
                isLoading={sending}
                isDisabled={!company || !emailOk || cooldown > 0}
                onPress={sendCode}
              >
                {cooldown > 0 && codeSentTo === email
                  ? t('employeeSignup.resendIn', { n: cooldown })
                  : codeSentTo === email
                  ? t('employeeSignup.resend')
                  : t('employeeSignup.sendCode')}
              </Button>
            )}
          </div>
          {!emailVerified && codeSentTo && codeSentTo === email && (
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 dark:border-indigo-900 dark:bg-indigo-950/30">
              <p className="mb-2 text-xs text-gray-600 dark:text-gray-300">
                {t('employeeSignup.codeSent', { email })}
              </p>
              <div className="flex items-start gap-2">
                <Input
                  ref={otpRef}
                  {...field}
                  label={t('employeeSignup.otp')}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otp}
                  onValueChange={(v) => {
                    const digits = v.replace(/\D/g, '').slice(0, 6);
                    setOtp(digits);
                    if (digits.length === 6) verify(digits);
                  }}
                  classNames={{
                    ...authInputClassNames,
                    input: `${authInputClassNames.input} font-mono tracking-[0.4em]`
                  }}
                />
                <Button
                  type="button"
                  className="h-12 shrink-0 rounded-xl bg-indigo-600 px-5 font-semibold text-white"
                  isLoading={verifying}
                  isDisabled={otp.length !== 6}
                  onPress={() => verify()}
                >
                  {t('employeeSignup.verify')}
                </Button>
              </div>
            </div>
          )}

          {/* job */}
          <AuthSection>{t('employeeSignup.job')}</AuthSection>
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
            classNames={{
              trigger: authInputClassNames.inputWrapper,
              label: authInputClassNames.label
            }}
          >
            {(company?.departments || []).map((d) => (
              <SelectItem key={d.code} value={d.code}>
                {d.name}
              </SelectItem>
            ))}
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

          <Checkbox
            size="sm"
            isSelected={agreed}
            onValueChange={setAgreed}
            color="primary"
          >
            <span className="text-sm text-gray-600 dark:text-gray-300">
              {t('common.agreeTo')}{' '}
              <button
                type="button"
                onClick={terms.onOpen}
                className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                {t('common.terms')}
              </button>
            </span>
          </Checkbox>
          <Button
            type="submit"
            className={`mt-1 ${authPrimaryButton}`}
            isDisabled={!canSubmit}
            isLoading={saving}
          >
            {t('employeeSignup.sendRequest')}
          </Button>
          {!emailVerified && company && (
            <p className="-mt-2 text-center text-xs text-gray-500">
              {t('employeeSignup.verifyFirst')}
            </p>
          )}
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
