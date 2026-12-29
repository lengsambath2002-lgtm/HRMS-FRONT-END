'use client';
import React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Calendar2,
  Clock,
  Global,
  Mobile,
  ShieldTick,
  TickCircle
} from 'iconsax-react';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { PRODUCT_MARK, ProductWordmark } from '@/components/brand/AppLogo';
import LanguageSwitcher from '@/components/layout/LanguageSwitcher';
import MobileAppDialog from '@/components/layout/MobileAppDialog';
import { useInApp } from '@/lib/device';
import { cn } from '@/lib/utils';

type Props = {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Shown above the title (e.g. a step indicator). */
  eyebrow?: React.ReactNode;
  /** Shown under the form (e.g. "Don't have an account?"). */
  footer?: React.ReactNode;
  /** A "Back" link above the title (sign-up sub pages). */
  backHref?: string;
  /** Wider form column for longer forms. */
  wide?: boolean;
  children: React.ReactNode;
};

/**
 * Layout of the public pages (sign in, sign up, setup).
 *
 * - Phones and tablets: a short brand header (logo, language, page title) and the form on a sheet
 *   that overlaps it. Only the page scrolls.
 * - Large screens: an E-HRMS brand panel on the left that never moves, and the form on a card on the
 *   right; only the form column scrolls when a form is long.
 *
 * These pages have no app top bar (ConditionalHeader): the logo and the language switch are part of
 * this layout. Colours come from the tokens (docs/UI_REVIEW.md §3.1). The brand gradient is
 * decoration; all text on it is white or indigo-50/100 (≥ 4.5:1 on indigo-600). Headings use
 * leading-snug, never leading-tight, so Khmer vowels above and below the line are not clipped.
 */
export default function AuthShell({
  title,
  subtitle,
  eyebrow,
  footer,
  backHref,
  wide,
  children
}: Props) {
  const { t } = useI18n();
  const inApp = useInApp();
  const [appOpen, setAppOpen] = React.useState(false);
  const maxWidth = wide ? 'max-w-xl' : 'max-w-md';
  const features = [
    { icon: Clock, text: t('auth.f1') },
    { icon: Calendar2, text: t('auth.f2') },
    { icon: ShieldTick, text: t('auth.f3') },
    { icon: Global, text: t('auth.f4') }
  ];

  return (
    <section className="grid h-[100dvh] lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      {/* Brand panel (large screens) */}
      <aside className="relative hidden h-full min-h-0 overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-700 px-12 py-10 text-white lg:flex lg:flex-col lg:justify-between xl:px-14">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-2xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-violet-400/20 blur-3xl"
        />
        <BrandRing className="pointer-events-none absolute -bottom-20 -right-20 h-[26rem] w-[26rem] opacity-[0.06]" />

        <div className="relative flex items-center justify-between gap-4">
          <ProductWordmark size={34} light />
        </div>

        <div className="relative max-w-md">
          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-indigo-50 ring-1 ring-white/20">
            <span
              aria-hidden
              className="h-1.5 w-1.5 rounded-full bg-emerald-300"
            />
            {t('auth.badge')}
          </span>
          <h2 className="mt-5 text-[2.5rem] font-extrabold leading-snug tracking-tight">
            {t('auth.headline')}
          </h2>
          <p className="mt-3 text-base leading-7 text-indigo-100">
            {t('auth.lead')}
          </p>

          <BrandPreview />

          <ul className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4">
            {features.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white ring-1 ring-white/20">
                  <Icon
                    size="16"
                    variant="Bold"
                    color="currentColor"
                    aria-hidden
                  />
                </span>
                <span className="pt-1 text-sm leading-6 text-indigo-50">
                  {text}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-indigo-100">
          © {new Date().getFullYear()} E-HRMS. {t('auth.rights')}
        </p>
      </aside>

      {/* Form side */}
      <main className="relative flex h-full min-h-0 flex-col overflow-y-auto bg-canvas lg:px-10 lg:py-8">
        {/* large screens: the language switch at the top right of the form side (scrolls with a
            long form, so it never sits on top of the card) */}
        <div className="hidden shrink-0 justify-end pb-4 lg:-mt-4 lg:flex">
          <LanguageSwitcher />
        </div>

        {/* phones and tablets: brand header; the purple runs up under the status bar */}
        <header className="relative shrink-0 overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-700 px-6 pb-12 pt-[calc(1rem+env(safe-area-inset-top))] text-white sm:px-8 lg:hidden">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/10 blur-2xl"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-violet-400/30 blur-3xl"
          />
          <BrandRing className="pointer-events-none absolute -bottom-10 -right-8 h-40 w-40 opacity-[0.08]" />
          <div className={cn('relative mx-auto', maxWidth)}>
            <div className="mb-6 flex items-center justify-between gap-3">
              <ProductWordmark size={28} light />
              <LanguageSwitcher />
            </div>
            <h1 className="text-2xl font-bold leading-snug tracking-tight">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1.5 text-sm leading-6 text-indigo-100">
                {subtitle}
              </p>
            )}
          </div>
        </header>

        {/* the sheet (phones) / the card (large screens); lg:my-auto centres it and still lets a
            long form scroll from its top */}
        <div className="relative -mt-6 flex flex-1 flex-col rounded-t-3xl bg-background px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-6 shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.25)] sm:px-8 lg:mx-auto lg:my-auto lg:w-full lg:flex-none lg:bg-transparent lg:p-0 lg:shadow-none">
          <div className={cn('mx-auto flex w-full flex-1 flex-col', maxWidth)}>
            <div className="lg:rounded-2xl lg:border lg:border-border lg:bg-background lg:p-9 lg:shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-12px_rgba(15,23,42,0.12)] dark:lg:shadow-none">
              {backHref && (
                <Link
                  href={backHref}
                  className="-ml-1 mb-4 inline-flex min-h-10 items-center gap-1.5 rounded-lg px-1 text-sm font-medium text-secondary-fg transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ArrowLeft size={16} color="currentColor" aria-hidden />
                  {t('common.back')}
                </Link>
              )}
              {eyebrow && <div className="mb-6">{eyebrow}</div>}
              <div className="mb-7 hidden lg:block">
                <h1 className="text-[1.75rem] font-bold leading-snug tracking-tight text-foreground">
                  {title}
                </h1>
                {subtitle && (
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    {subtitle}
                  </p>
                )}
              </div>
              {children}
            </div>
            {footer && (
              <div className="mt-7 text-center text-sm leading-6 text-muted-foreground">
                {footer}
              </div>
            )}
            <div className="mt-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-2 pt-6 text-xs text-muted-foreground">
              {/* in a browser only (not inside the app): get the app */}
              {!inApp && (
                <button
                  type="button"
                  onClick={() => setAppOpen(true)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium text-secondary-fg transition-colors duration-150 hover:border-indigo-200 hover:text-primary-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:hover:border-white/20"
                >
                  <Mobile size={14} color="currentColor" aria-hidden />
                  {t('common.mobileApp')}
                </button>
              )}
              <Link
                href="/term_and_conditions"
                className="inline-flex min-h-10 items-center rounded-sm hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t('termsModal.title')}
              </Link>
            </div>
            <MobileAppDialog open={appOpen} onOpenChange={setAppOpen} />
          </div>
        </div>
      </main>
    </section>
  );
}

/** The E-HRMS people mark as a white silhouette, drawn large on the brand surfaces. */
function BrandRing({ className }: { className?: string }) {
  const mask = `url(${PRODUCT_MARK}) center / contain no-repeat`;
  return (
    <span
      aria-hidden
      className={cn('block bg-white', className)}
      style={{ mask, WebkitMask: mask }}
    />
  );
}

/** Decorative glimpse of the app on the brand panel: a check-in and an approved leave. */
function BrandPreview() {
  const { t } = useI18n();
  return (
    <div aria-hidden className="relative mt-8 h-[8.5rem] select-none">
      <div className="absolute left-0 top-0 w-[17rem] rounded-2xl bg-white p-4 text-slate-900 shadow-2xl shadow-indigo-950/30">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <TickCircle size={22} variant="Bold" color="currentColor" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-6">
              {t('auth.previewCheckIn')}
            </p>
            <p className="truncate text-xs leading-5 text-slate-500">
              08:02 · {t('auth.previewOnTime')}
            </p>
          </div>
        </div>
      </div>
      <div className="absolute left-24 top-[4.5rem] w-[17rem] rounded-2xl bg-white/95 p-4 text-slate-900 shadow-2xl shadow-indigo-950/30 ring-1 ring-white/40 backdrop-blur">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Calendar2 size={20} variant="Bold" color="currentColor" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold leading-6">
              {t('auth.previewLeave')}
            </p>
            <p className="truncate text-xs leading-5 text-slate-500">
              {t('auth.previewApproved')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Shared look for NextUI inputs on the public pages (token colours, visible focus ring).
 * 16px text on phones, so iOS does not zoom into a field.
 */
export const authInputClassNames = {
  inputWrapper:
    'h-14 rounded-xl bg-background data-[hover=true]:bg-background group-data-[focus=true]:bg-background shadow-none border border-input transition-[border-color,box-shadow] duration-150 data-[hover=true]:border-gray-400 group-data-[focus=true]:border-primary group-data-[focus=true]:ring-4 group-data-[focus=true]:ring-ring/20 group-data-[invalid=true]:border-red-600 group-data-[invalid=true]:ring-red-500/15 dark:data-[hover=true]:border-gray-500 dark:group-data-[invalid=true]:border-red-400',
  label: 'text-secondary-fg',
  input: 'text-base lg:text-sm',
  description: 'text-muted-foreground leading-5',
  errorMessage: 'text-danger-text leading-5',
  helperWrapper: 'pt-1.5'
};

/** Password rules, the same as the backend's. Labels are i18n keys. */
export const PASSWORD_RULES = [
  { test: (p: string) => p.length >= 6, label: 'companySignup.ruleLength' },
  { test: (p: string) => /[A-Z]/.test(p), label: 'companySignup.ruleUpper' },
  { test: (p: string) => /[a-z]/.test(p), label: 'companySignup.ruleLower' },
  { test: (p: string) => /\d/.test(p), label: 'companySignup.ruleNumber' },
  {
    test: (p: string) => /[!@#$%^&*]/.test(p),
    label: 'companySignup.ruleSymbol'
  }
];

export const passwordMeetsRules = (p: string) =>
  PASSWORD_RULES.every((r) => r.test(p));

/**
 * The password rules as a checklist under the password field, with a strength bar. Each rule turns
 * green as it is met. With showMissing (after a save attempt), the rules still missing turn red, so
 * it is clear why the password was not accepted. An icon goes with each colour, so the state never
 * depends on colour alone.
 */
export function PasswordRules({
  password,
  showMissing = false
}: {
  password: string;
  showMissing?: boolean;
}) {
  const { t } = useI18n();
  const met = PASSWORD_RULES.filter((r) => r.test(password)).length;
  const total = PASSWORD_RULES.length;
  const tone =
    met === total ? 'bg-emerald-500' : met >= 3 ? 'bg-amber-500' : 'bg-red-500';
  return (
    <div className="rounded-xl border border-border bg-gray-50/70 p-3 dark:bg-white/[0.03]">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-secondary-fg">
          {t('companySignup.rulesTitle')}
        </p>
        <p className="text-xs tabular-nums text-muted-foreground">
          {t('companySignup.rulesMet', { n: met, total })}
        </p>
      </div>
      <div aria-hidden className="mt-2 grid grid-cols-5 gap-1">
        {PASSWORD_RULES.map((r, i) => (
          <span
            key={r.label}
            className={cn(
              'h-1 rounded-full transition-colors duration-200',
              i < met ? tone : 'bg-gray-200 dark:bg-white/10'
            )}
          />
        ))}
      </div>
      <ul
        className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1.5 min-[400px]:grid-cols-2"
        aria-live="polite"
      >
        {PASSWORD_RULES.map((r) => {
          const ok = r.test(password);
          const bad = !ok && showMissing;
          return (
            <li
              key={r.label}
              className={cn(
                'flex items-start gap-2 text-xs leading-5',
                ok
                  ? 'text-success-text'
                  : bad
                  ? 'text-danger-text'
                  : 'text-muted-foreground'
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
                  ok
                    ? 'bg-emerald-500 text-white'
                    : bad
                    ? 'bg-red-500 text-white'
                    : 'border border-gray-300 dark:border-gray-600'
                )}
              >
                {ok ? '✓' : bad ? '✕' : ''}
              </span>
              <span>
                <span className="sr-only">
                  {ok ? t('companySignup.ruleOk') : t('companySignup.ruleNo')}:{' '}
                </span>
                {t(r.label)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Primary button style for NextUI buttons on the public pages (same look as Button variant primary, size lg). */
export const authPrimaryButton =
  'h-12 w-full rounded-xl bg-primary text-base font-semibold text-primary-foreground shadow-sm shadow-indigo-600/20 transition-colors hover:bg-primary-hover data-[disabled=true]:opacity-50 data-[disabled=true]:shadow-none data-[focus-visible=true]:ring-2 data-[focus-visible=true]:ring-ring data-[focus-visible=true]:ring-offset-2 data-[focus-visible=true]:ring-offset-background';

/** Secondary (outline) button style for NextUI buttons on the public pages (Send code, Verify). */
export const authSecondaryButton =
  'h-14 min-w-24 shrink-0 rounded-xl border border-input bg-background px-4 text-sm font-semibold text-foreground hover:bg-gray-50 data-[disabled=true]:opacity-50 data-[focus-visible=true]:ring-2 data-[focus-visible=true]:ring-ring data-[focus-visible=true]:ring-offset-2 data-[focus-visible=true]:ring-offset-background dark:hover:bg-white/5';

/** Text link look on the public pages (inline links and link-like buttons). */
export const authLinkClass =
  'rounded-sm py-1 font-semibold text-primary-text underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-60';

/**
 * Step progress for multi-step forms: one bar per step with its number and name under it. Labels
 * wrap (Khmer names are long), so it never needs to scroll on a phone.
 */
export function AuthSteps({
  steps,
  current
}: {
  steps: string[];
  /** 1-based; steps before it are done. steps.length + 1 = all done. */
  current: number;
}) {
  const { t } = useI18n();
  return (
    <ol
      aria-label={t('auth.stepOf', {
        n: Math.min(current, steps.length),
        total: steps.length
      })}
      className="grid gap-2"
      style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
    >
      {steps.map((label, i) => {
        const n = i + 1;
        const done = n < current;
        const active = n === current;
        return (
          <li
            key={label}
            aria-current={active ? 'step' : undefined}
            className="flex min-w-0 flex-col gap-2"
          >
            <span
              aria-hidden
              className={cn(
                'h-1.5 rounded-full transition-colors duration-300',
                done
                  ? 'bg-primary'
                  : active
                  ? 'bg-indigo-300 dark:bg-indigo-400/60'
                  : 'bg-gray-200 dark:bg-white/10'
              )}
            />
            <span className="flex items-start gap-1.5 text-xs leading-5">
              <span
                aria-hidden
                className={cn(
                  'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums',
                  done
                    ? 'bg-primary text-primary-foreground'
                    : active
                    ? 'bg-primary-soft text-primary-text ring-1 ring-indigo-300 dark:ring-indigo-400/50'
                    : 'bg-neutral-soft text-muted-foreground'
                )}
              >
                {done ? '✓' : n}
              </span>
              <span
                className={cn(
                  'min-w-0 break-words',
                  active
                    ? 'font-semibold text-foreground'
                    : done
                    ? 'font-medium text-secondary-fg'
                    : 'text-muted-foreground'
                )}
              >
                {done && (
                  <span className="sr-only">{t('auth.stepDone')}: </span>
                )}
                {label}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Small section heading inside a form (uppercase in English only; see globals.css :lang(km)). */
export function AuthSection({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-3 pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground after:h-px after:flex-1 after:bg-border">
      {children}
    </h2>
  );
}

/**
 * A numbered block of a longer form (employee sign-up): number (or ✓ when done), title, optional
 * hint, then its fields.
 */
export function AuthFormStep({
  n,
  title,
  hint,
  done,
  children
}: {
  n: number;
  title: React.ReactNode;
  hint?: React.ReactNode;
  done?: boolean;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className={cn(
            'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums transition-colors duration-200',
            done
              ? 'bg-primary text-primary-foreground'
              : 'bg-primary-soft text-primary-text'
          )}
        >
          {done ? '✓' : n}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold leading-7 text-foreground">
            {done && <span className="sr-only">{t('auth.stepDone')}: </span>}
            {title}
          </h2>
          {hint && (
            <p className="text-sm leading-6 text-muted-foreground">{hint}</p>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-4 sm:pl-10">{children}</div>
    </section>
  );
}

/** Success panel used when a flow is finished (company registered, setup done). */
export function AuthSuccess({
  codeLabel,
  code,
  children
}: {
  codeLabel: React.ReactNode;
  code: string;
  children?: React.ReactNode;
}) {
  const { t } = useI18n();
  const [copied, setCopied] = React.useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the code is still on screen to copy by hand */
    }
  };
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3 rounded-xl bg-success-soft p-4 text-success-text">
        <TickCircle
          size="28"
          variant="Bold"
          color="currentColor"
          aria-hidden
          className="shrink-0"
        />
        <p className="text-sm font-medium leading-6">{t('auth.allSet')}</p>
      </div>
      <div className="rounded-2xl border border-indigo-100 bg-primary-soft p-5 dark:border-indigo-500/30">
        <p className="text-xs font-medium leading-5 text-primary-text">
          {codeLabel}
        </p>
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="min-w-0 break-all font-mono text-2xl font-bold tracking-wider text-primary-text">
            {code}
          </p>
          <button
            type="button"
            onClick={copy}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-indigo-200 bg-background px-3 text-sm font-medium text-primary-text transition-colors hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-indigo-500/30 dark:hover:bg-white/5"
          >
            <span aria-live="polite">
              {copied ? t('auth.copied') : t('auth.copy')}
            </span>
          </button>
        </div>
      </div>
      {children}
    </div>
  );
}
