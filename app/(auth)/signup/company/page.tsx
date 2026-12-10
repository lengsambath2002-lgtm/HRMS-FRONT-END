'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { Input, Button, Checkbox, useDisclosure } from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Eye, EyeSlash, TickCircle } from 'iconsax-react';
import TermsModal from '@/components/auth/TermsModal';
import AuthShell, {
  AuthSection,
  AuthSteps,
  authInputClassNames,
  authPrimaryButton
} from '@/components/auth/AuthShell';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import {
  errorMessage,
  registerCompany,
  sendCompanySignupCode
} from '@/backend/management';

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PASSWORD_RULES = [
  { test: (p: string) => p.length >= 6, label: 'companySignup.ruleLength' },
  { test: (p: string) => /[A-Z]/.test(p), label: 'companySignup.ruleUpper' },
  { test: (p: string) => /[a-z]/.test(p), label: 'companySignup.ruleLower' },
  { test: (p: string) => /\d/.test(p), label: 'companySignup.ruleNumber' },
  {
    test: (p: string) => /[!@#$%^&*]/.test(p),
    label: 'companySignup.ruleSymbol'
  }
];

/**
 * Company sign-up:
 * 1. company + admin details, 2. email code, 3. done (waiting for platform approval, or active
 * at once for the platform admin's own company).
 */
const CompanySignupPage = () => {
  const { t } = useI18n();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [form, setForm] = useState({
    companyName: '',
    companyPhone: '',
    companyAddress: '',
    flnm: '',
    userId: '',
    eml: '',
    clph_NO: '',
    password: '',
    confirm: ''
  });
  const [code, setCode] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    companyName: string;
    companyCode: string;
    status?: string;
  } | null>(null);
  const terms = useDisclosure();

  const setField =
    (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const emailOk = EMAIL_PATTERN.test(form.eml.trim());
  const passwordOk = PASSWORD_RULES.every((r) => r.test(form.password));
  const step1Ok =
    !!form.companyName.trim() &&
    !!form.flnm.trim() &&
    !!form.userId.trim() &&
    emailOk &&
    passwordOk &&
    form.password === form.confirm &&
    agreed;

  const sendCode = async () => {
    if (!step1Ok) return;
    setBusy(true);
    try {
      const res = await sendCompanySignupCode(
        form.eml.trim(),
        form.flnm.trim()
      );
      setMaskedEmail(res.data.payload.eml);
      setStep(2);
      toast.success(t('companySignup.codeSent'));
    } catch (e) {
      toast.error(errorMessage(e, t('companySignup.codeFailed')));
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (code.trim().length !== 6) return;
    setBusy(true);
    try {
      const res = await registerCompany({
        companyName: form.companyName.trim(),
        companyPhone: form.companyPhone.trim(),
        companyAddress: form.companyAddress.trim(),
        flnm: form.flnm.trim(),
        userId: form.userId.trim(),
        eml: form.eml.trim(),
        clph_NO: form.clph_NO.trim(),
        password: form.password,
        otpCode: code.trim()
      });
      setResult(res.data.payload);
      setStep(3);
    } catch (e) {
      const msg = errorMessage(e, t('companySignup.failed'));
      toast.error(msg);
      // Field problems (ID taken, ...) are fixed on step 1; the code must then be sent again.
      if (!/code/i.test(msg)) {
        setStep(1);
        setCode('');
      }
    } finally {
      setBusy(false);
    }
  };

  const field = { classNames: authInputClassNames };

  return (
    <>
      <AuthShell
        wide
        eyebrow={
          <AuthSteps
            current={step}
            steps={[
              t('companySignup.stepDetails'),
              t('companySignup.stepVerify'),
              t('companySignup.stepDone')
            ]}
          />
        }
        title={
          step === 3
            ? t('companySignup.registered', {
                company: result?.companyName || ''
              })
            : t('signup.companyTitle')
        }
        subtitle={
          step === 1
            ? t('signup.companyText')
            : step === 2
            ? t('companySignup.enterCode', { email: maskedEmail })
            : result?.status === 'ACTIVE'
            ? t('companySignup.activeNote', { id: form.userId.trim() })
            : t('companySignup.reviewNote', {
                email: maskedEmail,
                id: form.userId.trim()
              })
        }
        footer={
          step !== 3 && (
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
                className="font-semibold text-indigo-600 hover:text-indigo-700"
              >
                {t('common.signIn')}
              </Link>
            </>
          )
        }
      >
        {step === 1 && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              sendCode();
            }}
          >
            <AuthSection>{t('companySignup.company')}</AuthSection>
            <Input
              {...field}
              isRequired
              label={t('companySignup.companyName')}
              value={form.companyName}
              onChange={setField('companyName')}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                {...field}
                type="tel"
                label={t('companySignup.companyPhone')}
                value={form.companyPhone}
                onChange={setField('companyPhone')}
              />
              <Input
                {...field}
                label={t('companySignup.address')}
                value={form.companyAddress}
                onChange={setField('companyAddress')}
              />
            </div>

            <AuthSection>{t('companySignup.adminAccount')}</AuthSection>
            <Input
              {...field}
              isRequired
              label={t('employeeSignup.fullName')}
              value={form.flnm}
              onChange={setField('flnm')}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                {...field}
                isRequired
                label={t('employeeSignup.id')}
                description={t('companySignup.idHint')}
                autoComplete="username"
                value={form.userId}
                onChange={setField('userId')}
              />
              <Input
                {...field}
                type="tel"
                label={t('employeeSignup.phone')}
                value={form.clph_NO}
                onChange={setField('clph_NO')}
              />
            </div>
            <Input
              {...field}
              isRequired
              type="email"
              label={t('companySignup.workEmail')}
              description={t('companySignup.workEmailHint')}
              autoComplete="email"
              value={form.eml}
              onChange={setField('eml')}
              isInvalid={!!form.eml && !emailOk}
              errorMessage={t('common.emailInvalid')}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                {...field}
                isRequired
                label={t('signin.password')}
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={form.password}
                onChange={setField('password')}
                endContent={
                  <button
                    type="button"
                    aria-label={
                      showPassword
                        ? t('common.hidePassword')
                        : t('common.showPassword')
                    }
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? (
                      <EyeSlash size="18" color="#9CA3AF" />
                    ) : (
                      <Eye size="18" color="#9CA3AF" />
                    )}
                  </button>
                }
              />
              <Input
                {...field}
                isRequired
                label={t('signin.confirmPassword')}
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={form.confirm}
                onChange={setField('confirm')}
                isInvalid={!!form.confirm && form.confirm !== form.password}
                errorMessage={t('common.passwordsMismatch')}
              />
            </div>
            {form.password && (
              <div className="-mt-1 flex flex-wrap gap-1.5">
                {PASSWORD_RULES.map((r) => {
                  const ok = r.test(form.password);
                  return (
                    <span
                      key={r.label}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                        ok
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-gray-100 text-gray-500'
                      }`}
                    >
                      {ok ? '✓' : '•'} {t(r.label)}
                    </span>
                  );
                })}
              </div>
            )}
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
                  className="font-medium text-indigo-600 hover:underline"
                >
                  {t('common.terms')}
                </button>
              </span>
            </Checkbox>
            <Button
              type="submit"
              className={`mt-1 ${authPrimaryButton}`}
              isDisabled={!step1Ok}
              isLoading={busy}
            >
              {t('common.continue')}
            </Button>
          </form>
        )}

        {step === 2 && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <Input
              {...field}
              autoFocus
              label={t('companySignup.verificationCode')}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              classNames={{
                ...authInputClassNames,
                input: 'font-mono text-lg tracking-[0.5em]'
              }}
            />
            <Button
              type="submit"
              className={authPrimaryButton}
              isDisabled={code.length !== 6}
              isLoading={busy}
            >
              {t('companySignup.register')}
            </Button>
            <div className="flex justify-between text-sm">
              <button
                type="button"
                className="font-medium text-gray-600 hover:text-gray-900"
                onClick={() => setStep(1)}
              >
                {t('companySignup.editDetails')}
              </button>
              <button
                type="button"
                className="font-medium text-indigo-600 hover:text-indigo-700 disabled:text-gray-400"
                disabled={busy}
                onClick={sendCode}
              >
                {t('companySignup.newCode')}
              </button>
            </div>
          </form>
        )}

        {step === 3 && result && (
          <div className="flex flex-col gap-5">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50">
              <TickCircle size="32" variant="Bold" color="#059669" />
            </div>
            <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-5 dark:border-indigo-900 dark:bg-indigo-950/40">
              <p className="text-xs font-medium text-indigo-700/80 dark:text-indigo-300">
                {t('companySignup.yourCode')}
              </p>
              <p className="mt-1 font-mono text-2xl font-bold tracking-wider text-indigo-700 dark:text-indigo-300">
                {result.companyCode}
              </p>
            </div>
            <Button as={Link} href="/signin" className={authPrimaryButton}>
              {t('companySignup.goSignIn')}
            </Button>
          </div>
        )}
      </AuthShell>
      <TermsModal isOpen={terms.isOpen} onOpenChange={terms.onOpenChange} />
    </>
  );
};

export default CompanySignupPage;
