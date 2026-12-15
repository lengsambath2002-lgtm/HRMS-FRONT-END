'use client';
import React from 'react';
import Link from 'next/link';
import { Avatar } from '@nextui-org/react';
import {
  Building2,
  ChevronRight,
  FileText,
  KeyRound,
  LogOut,
  Menu,
  RotateCcw,
  Smartphone,
  User as UserIcon
} from 'lucide-react';
import PageHeader from '@/components/management/PageHeader';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ProfileCardSkeleton } from '@/features/profile/components/AccountSkeleton';
import LanguageSwitcher from '@/components/layout/LanguageSwitcher';
import ThemeSwitcher from '@/components/layout/ThemeSwitcher';
import { confirmAction } from '@/components/ui/confirm';
import { useAccountMenu } from '@/features/profile/hooks/useAccountMenu';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { useSidebar } from '@/hooks/useSidebar';

/**
 * Settings, as a page: on phones the avatar opens this instead of a dropdown (the usual pattern in
 * mobile apps). The actions themselves live in the header (features/profile/hooks/useAccountMenu).
 */
export default function AccountPage() {
  const { t } = useI18n();
  const menu = useAccountMenu((s) => s.menu);
  const allowed = useSidebar((s) => s.allowedLabels);

  const logOut = async () => {
    if (
      await confirmAction(t('profile.logOutConfirm'), {
        confirmLabel: t('profile.logOut')
      })
    )
      menu?.logout();
  };

  return (
    // the layout's <main> does not scroll; each page scrolls itself (as Summary does)
    <ScrollArea className="h-full w-full">
      <div className="mx-auto w-full max-w-xl px-4 pb-8 pt-4">
        <PageHeader
          icon={<UserIcon className="h-5 w-5" />}
          title={t('profile.settingsTitle')}
        />

        {/* Who is signed in; the whole card opens the profile. Skeleton until the header has loaded it. */}
        {!menu ? (
          <ProfileCardSkeleton />
        ) : (
          <Link
            href="/profile"
            className="flex items-center gap-4 rounded-2xl border border-gray-200 bg-white p-4 transition-colors active:bg-gray-50 dark:border-gray-800 dark:bg-gray-900"
          >
            <Avatar
              className="h-14 w-14 flex-shrink-0"
              src={menu?.photo || '/default_profile.png'}
              name={menu?.name?.charAt(0)?.toUpperCase() || 'U'}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-semibold text-gray-900 dark:text-white">
                {menu?.name || '…'}
              </p>
              {menu?.email && (
                <p className="truncate text-sm text-gray-500 dark:text-gray-400">
                  {menu.email}
                </p>
              )}
              <p className="mt-0.5 text-sm font-medium text-[#4F46E5] dark:text-indigo-300">
                {t('profile.viewProfile')}
              </p>
            </div>
            <ChevronRight className="h-5 w-5 flex-shrink-0 text-gray-400" />
          </Link>
        )}

        <Section title={t('profile.sectionAccount')}>
          <Row icon={UserIcon} label={t('profile.title')} href="/profile" />
          <Row
            icon={KeyRound}
            label={t('profile.passwordAccount')}
            onClick={menu?.openAccount}
          />
          {/* HR: company details (the Settings menu is hidden on phones) */}
          {allowed?.has('snp') && (
            <Row
              icon={Building2}
              label={t('companyInfo.title')}
              href="/admin/company"
            />
          )}
        </Section>

        <Section title={t('profile.sectionPreferences')}>
          <div className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-2">
            <span className="text-[15px] text-gray-900 dark:text-white">
              {t('common.language')}
            </span>
            <LanguageSwitcher />
          </div>
          <div className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-2">
            <span className="text-[15px] text-gray-900 dark:text-white">
              {t('common.theme')}
            </span>
            <ThemeSwitcher />
          </div>
        </Section>

        <Section title={t('profile.sectionMore')}>
          {menu?.openAllMenus && (
            <Row
              icon={Menu}
              label={t('nav.allMenus')}
              onClick={menu.openAllMenus}
            />
          )}
          {menu?.openMobileApp && (
            <Row
              icon={Smartphone}
              label={t('common.mobileApp')}
              onClick={menu.openMobileApp}
            />
          )}
          <Row
            icon={FileText}
            label={t('common.terms')}
            href="/term_and_conditions"
          />
          {menu?.resetDemo && (
            <Row
              icon={RotateCcw}
              label={t('demo.reset')}
              onClick={menu.resetDemo}
            />
          )}
        </Section>

        <button
          type="button"
          onClick={logOut}
          className="mt-6 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-gray-200 bg-white text-[15px] font-medium text-red-600 transition-colors active:bg-red-50 dark:border-gray-800 dark:bg-gray-900 dark:text-red-400"
        >
          <LogOut className="h-5 w-5" />
          {t('profile.logOut')}
        </button>
      </div>
    </ScrollArea>
  );
}

function Section({
  title,
  children
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-6">
      <h2 className="mb-2 px-1 text-sm font-medium text-gray-500 dark:text-gray-400">
        {title}
      </h2>
      <div className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-900">
        {children}
      </div>
    </section>
  );
}

function Row({
  icon: Icon,
  label,
  href,
  onClick
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  href?: string;
  onClick?: () => void;
}) {
  const body = (
    <>
      <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-[#4F46E5] dark:bg-indigo-500/15 dark:text-indigo-300">
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <span className="flex-1 text-left text-[15px] text-gray-900 dark:text-white">
        {label}
      </span>
      <ChevronRight className="h-5 w-5 text-gray-400" />
    </>
  );
  const cls =
    'flex min-h-[56px] w-full items-center gap-3 px-4 py-2 transition-colors active:bg-gray-50 dark:active:bg-gray-800';
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  );
}
