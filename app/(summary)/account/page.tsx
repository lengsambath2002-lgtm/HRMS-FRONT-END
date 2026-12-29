'use client';
import React from 'react';
import Link from 'next/link';
import { Avatar } from '@nextui-org/react';
import {
  ArrowRight2,
  Building,
  DocumentText,
  HambergerMenu,
  Key,
  LanguageSquare,
  Logout,
  Mobile,
  Moon,
  Profile,
  RotateLeft,
  User
} from 'iconsax-react';
import PageShell from '@/components/layout/PageShell';
import PageHeader from '@/components/management/PageHeader';
import { SettingsRow, SettingsSection } from '@/components/ui/settings-section';
import { Button } from '@/components/ui/button';
import { ProfileCardSkeleton } from '@/features/profile/components/AccountSkeleton';
import LanguageSwitcher from '@/components/layout/LanguageSwitcher';
import ThemeSwitcher from '@/components/layout/ThemeSwitcher';
import { confirmAction } from '@/components/ui/confirm';
import { useAccountMenu } from '@/features/profile/hooks/useAccountMenu';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { useSidebar } from '@/hooks/useSidebar';

const icon = (I: React.ComponentType<any>) => (
  <I size={20} color="currentColor" aria-hidden />
);

/**
 * Settings, as a page: on phones the avatar opens this instead of a dropdown (the usual pattern in
 * mobile apps). The actions themselves live in the header (features/profile/hooks/useAccountMenu).
 * Layout: docs/UI_REVIEW.md §4.5 (profile card, then SettingsSection groups).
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
    // the layout's <main> does not scroll; PageShell scrolls the page
    <PageShell width="narrow" className="pb-8 sm:pb-8">
      <PageHeader
        icon={<User size={20} color="currentColor" aria-hidden />}
        title={t('profile.settingsTitle')}
      />

      {/* Who is signed in; the whole card opens the profile. Skeleton until the header has loaded it. */}
      {!menu ? (
        <ProfileCardSkeleton />
      ) : (
        <Link
          href="/profile"
          className="flex items-center gap-4 rounded-2xl border border-border bg-background p-4 transition-colors duration-150 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:bg-gray-50 dark:hover:bg-white/5"
        >
          <Avatar
            className="h-14 w-14 flex-shrink-0"
            src={menu?.photo || '/default_profile.png'}
            name={menu?.name?.charAt(0)?.toUpperCase() || 'U'}
          />
          <div className="min-w-0 flex-1">
            <p className="break-words text-lg font-semibold text-foreground">
              {menu?.name || '…'}
            </p>
            {menu?.email && (
              <p className="truncate text-sm text-muted-foreground">
                {menu.email}
              </p>
            )}
            <p className="mt-0.5 text-sm font-medium text-primary-text">
              {t('profile.viewProfile')}
            </p>
          </div>
          <ArrowRight2
            size={20}
            color="currentColor"
            aria-hidden
            className="flex-shrink-0 text-gray-400"
          />
        </Link>
      )}

      <SettingsSection title={t('profile.sectionAccount')}>
        <SettingsRow
          icon={icon(Profile)}
          label={t('profile.title')}
          href="/profile"
        />
        <SettingsRow
          icon={icon(Key)}
          label={t('profile.passwordAccount')}
          onClick={() => menu?.openAccount?.()}
        />
        {/* HR: company details (the Settings menu is hidden on phones) */}
        {allowed?.has('snp') && (
          <SettingsRow
            icon={icon(Building)}
            label={t('companyInfo.title')}
            href="/admin/company"
          />
        )}
      </SettingsSection>

      <SettingsSection title={t('profile.sectionPreferences')}>
        <SettingsRow
          icon={icon(LanguageSquare)}
          label={t('common.language')}
          control={<LanguageSwitcher />}
        />
        <SettingsRow
          icon={icon(Moon)}
          label={t('common.theme')}
          control={<ThemeSwitcher />}
        />
      </SettingsSection>

      <SettingsSection title={t('profile.sectionMore')}>
        {menu?.openAllMenus && (
          <SettingsRow
            icon={icon(HambergerMenu)}
            label={t('nav.allMenus')}
            onClick={menu.openAllMenus}
          />
        )}
        {menu?.openMobileApp && (
          <SettingsRow
            icon={icon(Mobile)}
            label={t('common.mobileApp')}
            onClick={menu.openMobileApp}
          />
        )}
        <SettingsRow
          icon={icon(DocumentText)}
          label={t('common.terms')}
          href="/term_and_conditions"
        />
        {menu?.resetDemo && (
          <SettingsRow
            icon={icon(RotateLeft)}
            label={t('demo.reset')}
            onClick={menu.resetDemo}
          />
        )}
      </SettingsSection>

      <Button
        type="button"
        variant="danger-outline"
        size="lg"
        onClick={logOut}
        className="w-full rounded-2xl"
      >
        <Logout size={20} color="currentColor" aria-hidden />
        {t('profile.logOut')}
      </Button>
    </PageShell>
  );
}
