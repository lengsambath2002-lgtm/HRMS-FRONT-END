'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, DocumentText } from 'iconsax-react';
import { ProductWordmark } from '@/components/brand/AppLogo';
import LanguageSwitcher from '@/components/layout/LanguageSwitcher';
import TermsContent from '@/features/auth/components/TermsContent';
import { useI18n } from '@/lib/i18n/LanguageProvider';

/** Public Terms & Privacy page: the same text as the sign-up TermsModal, in English and Khmer. */
export default function TermsAndConditionsPage() {
  const { t } = useI18n();
  // this page has no top bar, which sets the tab title elsewhere
  React.useEffect(() => {
    document.title = `${t('termsModal.title')} · E-HRMS`;
  }, [t]);
  return (
    <div className="min-h-[100dvh] overflow-y-auto bg-canvas">
      <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-8">
        <header className="flex items-center justify-between gap-3">
          <ProductWordmark size={28} />
          <LanguageSwitcher />
        </header>
        <article className="overflow-hidden rounded-2xl border border-border bg-background shadow-sm">
          <div className="flex items-center gap-3 border-b border-border bg-gradient-to-br from-indigo-600 to-violet-700 px-5 py-6 text-white sm:px-8 sm:py-8">
            <span
              aria-hidden
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25"
            >
              <DocumentText size={22} variant="Bold" color="currentColor" />
            </span>
            <h1 className="text-xl font-bold leading-snug sm:text-2xl">
              {t('termsModal.title')}
            </h1>
          </div>
          <div className="p-5 sm:p-8">
            <TermsContent headingLevel="h2" />
          </div>
        </article>
        <Link
          href="/signin"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-sm text-sm font-medium text-secondary-fg hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft size={16} color="currentColor" aria-hidden />
          {t('terms.backToSignIn')}
        </Link>
      </div>
    </div>
  );
}
