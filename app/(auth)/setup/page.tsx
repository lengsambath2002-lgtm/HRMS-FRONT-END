'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button, Input } from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Code1 } from 'iconsax-react';
import AuthShell, {
  AuthSection,
  AuthSuccess,
  PasswordRules,
  authInputClassNames,
  authPrimaryButton,
  passwordMeetsRules
} from '@/features/auth/components/AuthShell';
import PasswordField from '@/features/auth/components/PasswordField';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { PageSkeleton } from '@/components/ui/skeletons';
import {
  completeSetup,
  errorMessage,
  getSetupStatus
} from '@/features/employees/api/management';

/**
 * First-run setup: shown only while E-HRMS has no platform admin. Creates the platform's own company and
 * its first platform admin. The setup code is printed in the backend's log, so only the person running
 * the server can finish it.
 */
export default function SetupPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [checking, setChecking] = useState(true);
  const [done, setDone] = useState<{
    userId: string;
    companyName: string;
    companyCode: string;
  } | null>(null);
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  // set by a submit attempt: from then on, unmet password rules are shown in red
  const [tried, setTried] = useState(false);
  const [form, setForm] = useState({
    setupCode: '',
    companyName: '',
    flnm: '',
    userId: '',
    eml: '',
    password: '',
    confirm: ''
  });
  const set = (k: keyof typeof form) => (v: string) =>
    setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    getSetupStatus()
      .then((r) => {
        if (!r.data?.payload?.setupRequired) router.replace('/signin');
        else setChecking(false);
      })
      .catch(() => setChecking(false));
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!passwordMeetsRules(form.password))
      return toast.error(t('setup.passwordWeak'));
    if (form.password !== form.confirm)
      return toast.error(t('common.passwordsMismatch'));
    setBusy(true);
    try {
      const { confirm, ...body } = form;
      const res = await completeSetup(body);
      setDone(res.data.payload);
    } catch (err) {
      toast.error(errorMessage(err, t('setup.failed')));
    } finally {
      setBusy(false);
    }
  };

  if (checking) {
    return (
      <section className="flex min-h-screen items-center justify-center">
        <PageSkeleton kind="auth" />
      </section>
    );
  }

  const field = { classNames: authInputClassNames };

  return (
    <AuthShell
      wide
      title={
        done
          ? t('setup.doneTitle', { company: done.companyName })
          : t('setup.title')
      }
      subtitle={
        done
          ? t('setup.doneSubtitle', { id: done.userId })
          : t('setup.subtitle')
      }
    >
      {done ? (
        <AuthSuccess codeLabel={t('setup.companyCode')} code={done.companyCode}>
          <Button as={Link} href="/signin" className={authPrimaryButton}>
            {t('companySignup.goSignIn')}
          </Button>
        </AuthSuccess>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-indigo-100 bg-primary-soft p-4 dark:border-indigo-500/30">
            <div className="flex items-start gap-3">
              <span
                aria-hidden
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-background text-primary-text"
              >
                <Code1 size={20} color="currentColor" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-6 text-foreground">
                  {t('setup.whereTitle')}
                </p>
                <p className="text-sm leading-6 text-secondary-fg">
                  {t('setup.whereBody')}
                </p>
              </div>
            </div>
            <Input
              {...field}
              isRequired
              label={t('setup.setupCode')}
              placeholder={t('setup.codePlaceholder')}
              value={form.setupCode}
              onValueChange={set('setupCode')}
              autoComplete="off"
              spellCheck={false}
              classNames={{
                ...authInputClassNames,
                input: `${authInputClassNames.input} font-mono uppercase tracking-widest`
              }}
            />
          </div>
          <AuthSection>{t('setup.company')}</AuthSection>
          <Input
            {...field}
            isRequired
            label={t('setup.companyName')}
            value={form.companyName}
            onValueChange={set('companyName')}
          />
          <AuthSection>{t('setup.platformAdmin')}</AuthSection>
          <Input
            {...field}
            isRequired
            label={t('setup.fullName')}
            autoComplete="name"
            value={form.flnm}
            onValueChange={set('flnm')}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              {...field}
              isRequired
              label={t('setup.loginId')}
              description={t('setup.loginIdHint')}
              autoComplete="username"
              value={form.userId}
              onValueChange={set('userId')}
            />
            <Input
              {...field}
              isRequired
              type="email"
              label={t('setup.email')}
              description={t('setup.emailHint')}
              autoComplete="email"
              value={form.eml}
              onValueChange={set('eml')}
            />
          </div>
          <PasswordField
            isRequired
            label={t('signin.password')}
            autoComplete="new-password"
            value={form.password}
            onValueChange={set('password')}
            visible={showPw}
            onVisibleChange={setShowPw}
            isInvalid={tried && !passwordMeetsRules(form.password)}
          />
          <PasswordRules password={form.password} showMissing={tried} />
          <PasswordField
            isRequired
            noToggle
            label={t('signin.confirmPassword')}
            autoComplete="new-password"
            value={form.confirm}
            onValueChange={set('confirm')}
            visible={showPw}
            isInvalid={!!form.confirm && form.confirm !== form.password}
            errorMessage={t('common.passwordsMismatch')}
          />
          <Button
            type="submit"
            isLoading={busy}
            className={`mt-2 ${authPrimaryButton}`}
          >
            {t('setup.submit')}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
