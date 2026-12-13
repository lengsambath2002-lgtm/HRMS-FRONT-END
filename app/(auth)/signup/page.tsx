'use client';
import Link from 'next/link';
import { Buildings2, Profile2User, ArrowRight2 } from 'iconsax-react';
import AuthShell from '@/features/auth/components/AuthShell';
import { useI18n } from '@/lib/i18n/LanguageProvider';

/** Sign-up: choose between registering a company and joining one as an employee. */
const SignupChoicePage = () => {
  const { t } = useI18n();
  const options = [
    {
      href: '/signup/company',
      icon: Buildings2,
      title: t('signup.companyTitle'),
      text: t('signup.companyText')
    },
    {
      href: '/signup/employee',
      icon: Profile2User,
      title: t('signup.employeeTitle'),
      text: t('signup.employeeText')
    }
  ];

  return (
    <AuthShell
      title={t('signup.title')}
      subtitle={t('signup.howStart')}
      footer={
        <>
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
      <div className="flex flex-col gap-3">
        {options.map(({ href, icon: Icon, title, text }) => (
          <Link
            key={href}
            href={href}
            className="group flex items-start gap-4 rounded-2xl border border-gray-200 bg-white p-5 transition hover:border-indigo-300 hover:shadow-lg hover:shadow-indigo-600/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-white/10 dark:bg-white/[0.04]"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-50 transition group-hover:bg-indigo-600 dark:bg-indigo-950">
              <Icon
                size="24"
                variant="Bold"
                className="text-indigo-600 transition group-hover:text-white"
                color="currentColor"
              />
            </span>
            <span className="flex-1">
              <span className="block font-semibold text-gray-900 dark:text-white">
                {title}
              </span>
              <span className="mt-1 block text-[13px] leading-5 text-gray-500 dark:text-gray-400">
                {text}
              </span>
            </span>
            <ArrowRight2
              size="18"
              color="currentColor"
              className="mt-3 shrink-0 text-gray-300 transition group-hover:translate-x-0.5 group-hover:text-indigo-600"
            />
          </Link>
        ))}
      </div>
    </AuthShell>
  );
};

export default SignupChoicePage;
