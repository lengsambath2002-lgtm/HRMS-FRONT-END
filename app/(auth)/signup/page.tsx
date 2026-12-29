'use client';
import Link from 'next/link';
import {
  Buildings2,
  Profile2User,
  ArrowRight2,
  InfoCircle
} from 'iconsax-react';
import AuthShell, { authLinkClass } from '@/features/auth/components/AuthShell';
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
          <Link href="/signin" className={authLinkClass}>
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
            className="group flex items-start gap-4 rounded-2xl border border-border bg-background p-4 transition-[border-color,box-shadow,background-color] duration-150 hover:border-indigo-300 hover:bg-primary-soft hover:shadow-md hover:shadow-indigo-600/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:hover:border-indigo-500/50 sm:p-5"
          >
            <span
              aria-hidden
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-text transition-colors duration-150 group-hover:bg-primary group-hover:text-primary-foreground"
            >
              <Icon size="24" variant="Bold" color="currentColor" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold leading-7 text-foreground">
                {title}
              </span>
              <span className="mt-1 block text-sm leading-6 text-muted-foreground">
                {text}
              </span>
            </span>
            <ArrowRight2
              size="18"
              color="currentColor"
              aria-hidden
              className="mt-3.5 shrink-0 text-gray-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-primary-text motion-reduce:transform-none"
            />
          </Link>
        ))}
        <p className="mt-2 flex items-start gap-2.5 rounded-xl bg-gray-50 p-3.5 text-sm leading-6 text-secondary-fg dark:bg-white/[0.03]">
          <InfoCircle
            size={18}
            color="currentColor"
            aria-hidden
            className="mt-0.5 shrink-0 text-muted-foreground"
          />
          {t('employeeSignup.askCode')}
        </p>
      </div>
    </AuthShell>
  );
};

export default SignupChoicePage;
