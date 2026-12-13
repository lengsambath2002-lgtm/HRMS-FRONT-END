'use client';

import { usePathname } from 'next/navigation';
import Header from './header';
import { useTabTitle } from '@/hooks/useTabTitle';
import { useI18n } from '@/lib/i18n/LanguageProvider';

/** Sign in, sign up, set-up and "waiting for approval": full-screen pages with their own logo and language switch (AuthShell). */
export function isAuthPage(pathname: string) {
  return (
    pathname.startsWith('/signin') ||
    pathname.startsWith('/signup') ||
    pathname === '/setup' ||
    pathname === '/approval'
  );
}

export default function ConditionalHeader() {
  const pathname = usePathname() || '/';

  // no top bar: terms, the old scan address, the offline page (the server is down), and sign-in / sign-up
  if (
    pathname === '/term_and_conditions' ||
    pathname === '/attendance-scan' ||
    pathname === '/offline'
  )
    return null;
  if (isAuthPage(pathname)) return <AuthTabTitle pathname={pathname} />;

  return <Header />;
}

/** The browser tab title the header would have set ("Sign in · CO-HR"). */
function AuthTabTitle({ pathname }: { pathname: string }) {
  const { t } = useI18n();
  const title = pathname.startsWith('/signin')
    ? t('common.signIn')
    : pathname === '/signup/company'
    ? t('signup.companyTitle')
    : pathname === '/signup/employee'
    ? t('signup.employeeTitle')
    : pathname.startsWith('/signup')
    ? t('common.signUp')
    : '';
  useTabTitle(title);
  return null;
}
