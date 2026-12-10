'use client';
import Link from 'next/link';
import { Card, CardBody } from '@nextui-org/react';
import { Buildings2, Profile2User, ArrowRight2 } from 'iconsax-react';
import { useI18n } from '@/lib/i18n/LanguageProvider';

/** Sign-up: choose between registering a company and joining one as an employee. */
const SignupChoicePage = () => {
  const { t } = useI18n();
  const options = [
    {
      href: '/signup/company',
      icon: <Buildings2 size="28" variant="Bold" color="#596AF4" />,
      title: t('signup.companyTitle'),
      text: t('signup.companyText')
    },
    {
      href: '/signup/employee',
      icon: <Profile2User size="28" variant="Bold" color="#596AF4" />,
      title: t('signup.employeeTitle'),
      text: t('signup.employeeText')
    }
  ];

  return (
    <section className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md">
        <p className="mb-2 text-center text-2xl font-extrabold text-gray-800 dark:text-white">
          {t('signup.title')} <span className="text-blue-600">WEHR</span>
        </p>
        <p className="mb-6 text-center text-sm text-gray-500">
          {t('signup.howStart')}
        </p>
        <div className="flex flex-col gap-4">
          {options.map((o) => (
            <Link key={o.href} href={o.href} className="group">
              <Card className="rounded-2xl shadow-sm transition group-hover:shadow-md">
                <CardBody className="flex flex-row items-center gap-4 p-5">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#E5F2FF]">
                    {o.icon}
                  </div>
                  <div className="flex-1">
                    <p className="font-semibold text-gray-800 dark:text-white">
                      {o.title}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-gray-500">
                      {o.text}
                    </p>
                  </div>
                  <ArrowRight2 size="18" color="#9CA3AF" />
                </CardBody>
              </Card>
            </Link>
          ))}
        </div>
        <p className="mt-6 text-center text-sm text-gray-500">
          {t('signup.haveAccount')}{' '}
          <Link href="/signin" className="text-blue-600 hover:underline">
            {t('common.signIn')}
          </Link>
        </p>
      </div>
    </section>
  );
};

export default SignupChoicePage;
