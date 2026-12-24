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
      color: '#059669',
      bg: 'bg-emerald-50',
      text: t('approval.sent')
    },
    {
      icon: Clock,
      color: '#D97706',
      bg: 'bg-amber-50',
      text: t('approval.next')
    }
  ];

  return (
    <AuthShell title={t('approval.title')}>
      <div className="flex flex-col gap-3">
        {steps.map(({ icon: Icon, color, bg, text }) => (
          <div
            key={text}
            className="flex items-start gap-3 rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900"
          >
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${bg}`}
            >
              <Icon size="18" variant="Bold" color={color} />
            </span>
            <p className="text-sm leading-6 text-gray-600 dark:text-gray-300">
              {text}
            </p>
          </div>
        ))}
        <p className="mt-1 flex items-center gap-2 text-xs text-gray-400">
          <Sms size="14" color="currentColor" /> {t('approval.checkSpam')}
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
