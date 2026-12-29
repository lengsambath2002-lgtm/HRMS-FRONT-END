'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { Button } from '@nextui-org/react';
import { Clock, Sms, TickCircle } from 'iconsax-react';
import AuthShell, {
  authPrimaryButton
} from '@/features/auth/components/AuthShell';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { Loading, SkeletonLines } from '@/components/ui/skeletons';

/** Shown after an employee's sign-up request: HR still has to approve it. */
const Approval = () => {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const { t } = useI18n();

  useEffect(() => {
    // already signed in: nothing to wait for (replace, so Back does not return here)
    if (localStorage.getItem('tid')) router.replace('/');
    else setChecking(false);
  }, [router]);

  if (checking)
    return (
      <Loading className="mx-auto max-w-md p-8">
        <SkeletonLines />
      </Loading>
    );

  const steps = [
    {
      icon: TickCircle,
      tone: 'bg-success-soft text-success-text',
      text: t('approval.sent')
    },
    {
      icon: Clock,
      tone: 'bg-warning-soft text-warning-text',
      text: t('approval.next')
    }
  ];

  return (
    <AuthShell title={t('approval.title')}>
      <div className="flex flex-col gap-3">
        <ol className="flex flex-col gap-3">
          {steps.map(({ icon: Icon, tone, text }) => (
            <li
              key={text}
              className="flex items-start gap-3 rounded-2xl border border-border bg-background p-4"
            >
              <span
                aria-hidden
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${tone}`}
              >
                <Icon size="20" variant="Bold" color="currentColor" />
              </span>
              <p className="text-sm leading-6 text-secondary-fg">{text}</p>
            </li>
          ))}
        </ol>
        <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
          <Sms size="16" color="currentColor" aria-hidden />{' '}
          {t('approval.checkSpam')}
        </p>
        <Button
          as={Link}
          href="/signin"
          className={`mt-4 ${authPrimaryButton}`}
        >
          {t('companySignup.goSignIn')}
        </Button>
      </div>
    </AuthShell>
  );
};

export default Approval;
