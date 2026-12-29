'use client';
/**
 * Phone filters (docs/UI_REVIEW.md §4.1): a "Filters" button (with the number of filters that differ
 * from the default) that opens a bottom sheet holding the selects and chips. Computers show the same
 * controls inline, so render this inside a `md:hidden` wrapper.
 */
import { useState } from 'react';
import { Setting4 } from 'iconsax-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle
} from '@/components/ui/sheet';
import { useI18n } from '@/lib/i18n/LanguageProvider';

export default function FilterSheet({
  active,
  children
}: {
  /** filters that differ from their default */
  active: number;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="secondary"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="shrink-0"
      >
        <Setting4 size={18} color="currentColor" aria-hidden />
        {t('req.filters')}
        {active > 0 && (
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold tabular-nums text-primary-foreground">
            {active}
            <span className="sr-only"> {t('req.filtersActive')}</span>
          </span>
        )}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="gap-5">
          <SheetHeader>
            <SheetTitle>{t('req.filters')}</SheetTitle>
            <SheetDescription>{t('req.filtersHint')}</SheetDescription>
          </SheetHeader>
          <div className="space-y-5">{children}</div>
          <SheetFooter>
            <Button size="lg" className="w-full" onClick={() => setOpen(false)}>
              {t('req.showResults')}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
}

/** A labelled block inside the sheet (chips or a select under a small heading). */
export function FilterGroup({
  label,
  children
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-secondary-fg">{label}</p>
      {children}
    </div>
  );
}
