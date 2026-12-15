'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button, Input } from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Eye, EyeSlash, TickCircle } from 'iconsax-react';
import AuthShell, {
  AuthSection,
  authInputClassNames,
  authPrimaryButton
} from '@/features/auth/components/AuthShell';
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
  const [checking, setChecking] = useState(true);
  const [done, setDone] = useState<{
    userId: string;
    companyName: string;
    companyCode: string;
  } | null>(null);
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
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
    if (form.password !== form.confirm)
      return toast.error('The passwords do not match.');
    setBusy(true);
    try {
      const { confirm, ...body } = form;
      const res = await completeSetup(body);
      setDone(res.data.payload);
    } catch (err) {
      toast.error(errorMessage(err, 'Setup failed.'));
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
      title={done ? `${done.companyName} is ready` : 'Set up E-HRMS'}
      subtitle={
        done
          ? `Sign in with ${done.userId} and the password you chose.`
          : 'Create your company and the first platform admin, who approves and manages every company.'
      }
    >
      {done ? (
        <div className="flex flex-col gap-5">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50">
            <TickCircle size="32" variant="Bold" color="#059669" />
          </div>
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-5">
            <p className="text-xs font-medium text-indigo-700/80">
              Company code (share it with your employees so they can sign up)
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tracking-wider text-indigo-700">
              {done.companyCode}
            </p>
          </div>
          <Button as={Link} href="/signin" className={authPrimaryButton}>
            Go to sign in
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Input
            {...field}
            isRequired
            label="Setup code"
            description="Printed in the backend's log when it starts (E-HRMS first-run setup)."
            value={form.setupCode}
            onValueChange={set('setupCode')}
            classNames={{
              ...authInputClassNames,
              input: `${authInputClassNames.input} font-mono uppercase tracking-widest`
            }}
          />
          <AuthSection>Company</AuthSection>
          <Input
            {...field}
            isRequired
            label="Company name"
            value={form.companyName}
            onValueChange={set('companyName')}
          />
          <AuthSection>Platform admin</AuthSection>
          <Input
            {...field}
            isRequired
            label="Your full name"
            value={form.flnm}
            onValueChange={set('flnm')}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              {...field}
              isRequired
              label="Login ID"
              description="Letters, numbers, . _ - @"
              autoComplete="username"
              value={form.userId}
              onValueChange={set('userId')}
            />
            <Input
              {...field}
              isRequired
              type="email"
              label="Email"
              description="For password reset codes."
              autoComplete="email"
              value={form.eml}
              onValueChange={set('eml')}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              {...field}
              isRequired
              label="Password"
              type={showPw ? 'text' : 'password'}
              autoComplete="new-password"
              value={form.password}
              onValueChange={set('password')}
              endContent={
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  aria-label="Show password"
                >
                  {showPw ? (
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
              label="Confirm password"
              type={showPw ? 'text' : 'password'}
              autoComplete="new-password"
              value={form.confirm}
              onValueChange={set('confirm')}
            />
          </div>
          <Button
            type="submit"
            isLoading={busy}
            className={`mt-1 ${authPrimaryButton}`}
          >
            Create company and admin
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
