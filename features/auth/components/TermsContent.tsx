'use client';
/**
 * TermsContent: the one Terms & Privacy text (termsModal.* keys, EN + KM), used by the sign-up
 * TermsModal and the public /term_and_conditions page, so both always say the same thing.
 */
import * as React from 'react';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { cn } from '@/lib/utils';

const SECTIONS = [1, 2, 3, 4, 5, 6] as const;

export default function TermsContent({
  headingLevel = 'h3',
  className
}: {
  /** heading element for each section (h2 on the page, h3 inside the dialog) */
  headingLevel?: 'h2' | 'h3';
  className?: string;
}) {
  const { t } = useI18n();
  const Heading = headingLevel;
  return (
    <ol
      className={cn('space-y-5 text-sm leading-6 text-secondary-fg', className)}
    >
      {SECTIONS.map((n) => (
        <li key={n}>
          <Heading className="mb-1.5 text-base font-semibold text-foreground">
            <span className="tabular-nums">{n}.</span> {t(`termsModal.s${n}`)}
          </Heading>
          <p>{t(`termsModal.p${n}`)}</p>
        </li>
      ))}
    </ol>
  );
}

export { TermsContent };
