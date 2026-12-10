'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import {
  Input,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  useDisclosure
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Eye, EyeSlash, TickCircle } from 'iconsax-react';
import TermsModal from '@/components/auth/TermsModal';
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
  { test: (p: string) => /[!@#$%^&*]/.test(p), label: 'companySignup.ruleSymbol' }
];

/**
 * Company sign-up:
 * 1. company + admin details, 2. email code, 3. done (waiting for platform approval).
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
  const [result, setResult] = useState<{ companyName: string; companyCode: string } | null>(null);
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
      const res = await sendCompanySignupCode(form.eml.trim(), form.flnm.trim());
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

  return (
    <section className="flex min-h-screen items-center justify-center px-4 py-8">
      <Card className="w-full max-w-lg rounded-3xl shadow-sm">
        <CardHeader className="flex-col items-center px-4 pb-0 pt-6">
          <p className="text-center text-2xl font-extrabold text-gray-800 dark:text-white">
            {t('signup.companyTitle')}
          </p>
          <div className="mt-3 flex items-center gap-2 text-xs text-gray-500">
            {[t('companySignup.stepDetails'), t('companySignup.stepVerify'), t('companySignup.stepDone')].map((s, i) => (
              <React.Fragment key={s}>
                {i > 0 && <span className="h-px w-6 bg-gray-300" />}
                <span
                  className={
                    step === i + 1 ? 'font-semibold text-blue-600' : undefined
                  }
                >
                  {i + 1}. {s}
                </span>
              </React.Fragment>
            ))}
          </div>
        </CardHeader>
        <CardBody className="px-8 pb-8 pt-6">
          {step === 1 && (
            <form
              className="flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                sendCode();
              }}
            >
              <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">{t('companySignup.company')}</p>
              <Input
                isRequired
                label={t('companySignup.companyName')}
                value={form.companyName}
                onChange={setField('companyName')}
              />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  type="tel"
                  label={t('companySignup.companyPhone')}
                  value={form.companyPhone}
                  onChange={setField('companyPhone')}
                />
                <Input
                  label={t('companySignup.address')}
                  value={form.companyAddress}
                  onChange={setField('companyAddress')}
                />
              </div>

              <p className="mt-2 text-sm font-semibold text-gray-700 dark:text-gray-300">
                {t('companySignup.adminAccount')}
              </p>
              <Input
                isRequired
                label={t('employeeSignup.fullName')}
                value={form.flnm}
                onChange={setField('flnm')}
              />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  isRequired
                  label={t('employeeSignup.id')}
                  description={t('companySignup.idHint')}
                  value={form.userId}
                  onChange={setField('userId')}
                />
                <Input
                  type="tel"
                  label={t('employeeSignup.phone')}
                  value={form.clph_NO}
                  onChange={setField('clph_NO')}
                />
              </div>
              <Input
                isRequired
                type="email"
                label={t('companySignup.workEmail')}
                description={t('companySignup.workEmailHint')}
                value={form.eml}
                onChange={setField('eml')}
                isInvalid={!!form.eml && !emailOk}
                errorMessage={t('common.emailInvalid')}
              />
              <Input
                isRequired
                label={t('signin.password')}
                type={showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={setField('password')}
                endContent={
                  <button
                    type="button"
                    aria-label={showPassword ? t('common.hidePassword') : t('common.showPassword')}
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
              {form.password && (
                <div className="-mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  {PASSWORD_RULES.map((r) => (
                    <span
                      key={r.label}
                      className={
                        r.test(form.password) ? 'text-green-600' : 'text-gray-400'
                      }
                    >
                      {r.test(form.password) ? '✓' : '•'} {t(r.label)}
                    </span>
                  ))}
                </div>
              )}
              <Input
                isRequired
                label={t('signin.confirmPassword')}
                type={showPassword ? 'text' : 'password'}
                value={form.confirm}
                onChange={setField('confirm')}
                isInvalid={!!form.confirm && form.confirm !== form.password}
                errorMessage={t('common.passwordsMismatch')}
              />
              <div className="flex items-start gap-2">
                <Checkbox isSelected={agreed} onValueChange={setAgreed} />
                <span className="text-sm text-gray-600">
                  {t('common.agreeTo')}{' '}
                  <button
                    type="button"
                    onClick={terms.onOpen}
                    className="text-blue-500 hover:underline"
                  >
                    {t('common.terms')}
                  </button>
                </span>
              </div>
              <Button
                type="submit"
                color="primary"
                size="lg"
                className="mt-2 rounded-lg"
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
              <p className="text-sm text-gray-600">
                {t('companySignup.enterCode', { email: maskedEmail })}
              </p>
              <Input
                autoFocus
                label={t('companySignup.verificationCode')}
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              />
              <Button
                type="submit"
                color="primary"
                size="lg"
                className="rounded-lg"
                isDisabled={code.length !== 6}
                isLoading={busy}
              >
                {t('companySignup.register')}
              </Button>
              <div className="flex justify-between text-sm">
                <button
                  type="button"
                  className="text-blue-600 hover:underline"
                  onClick={() => setStep(1)}
                >
                  {t('companySignup.editDetails')}
                </button>
                <button
                  type="button"
                  className="text-blue-600 hover:underline disabled:text-gray-400"
                  disabled={busy}
                  onClick={sendCode}
                >
                  {t('companySignup.newCode')}
                </button>
              </div>
            </form>
          )}

          {step === 3 && result && (
            <div className="flex flex-col items-center gap-3 text-center">
              <TickCircle size="48" variant="Bold" color="#16A34A" />
              <p className="text-lg font-semibold text-gray-800 dark:text-white">
                {t('companySignup.registered', { company: result.companyName })}
              </p>
              <p className="text-sm text-gray-600">
                {t('companySignup.reviewNote', { email: maskedEmail, id: form.userId.trim() })}
              </p>
              <div className="mt-2 w-full rounded-xl bg-[#E5F2FF] p-4">
                <p className="text-xs text-gray-500">
                  {t('companySignup.yourCode')}
                </p>
                <p className="mt-1 font-mono text-xl font-bold tracking-wider text-blue-700">
                  {result.companyCode}
                </p>
              </div>
              <Button as={Link} href="/signin" color="primary" className="mt-2">
                {t('companySignup.goSignIn')}
              </Button>
            </div>
          )}

          {step !== 3 && (
            <p className="mt-6 text-center text-sm text-gray-500">
              <Link href="/signup" className="text-blue-600 hover:underline">
                {t('common.back')}
              </Link>
              {' · '}
              <Link href="/signin" className="text-blue-600 hover:underline">
                {t('common.signIn')}
              </Link>
            </p>
          )}
        </CardBody>
      </Card>
      <TermsModal isOpen={terms.isOpen} onOpenChange={terms.onOpenChange} />
    </section>
  );
};

export default CompanySignupPage;
