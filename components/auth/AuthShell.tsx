'use client';
import React from 'react';
import { Calendar2, Clock, Global, ShieldTick } from 'iconsax-react';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { ProductWordmark } from '@/components/brand/AppLogo';
import LanguageSwitcher from '@/components/layout/LanguageSwitcher';
import MobileAppDialog from '@/components/layout/MobileAppDialog';
import { Smartphone } from 'lucide-react';
import { useInApp } from '@/lib/device';

type Props = {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Shown above the title (e.g. a step indicator). */
  eyebrow?: React.ReactNode;
  /** Shown under the form (e.g. "Don't have an account?"). */
  footer?: React.ReactNode;
  /** Wider form column for longer forms. */
  wide?: boolean;
  children: React.ReactNode;
};

/**
 * Layout of the public pages (sign in, sign up, setup): a CO-HR brand panel on large screens and the
 * form on the right. These pages have no app top bar (ConditionalHeader): the logo and the language
 * switch are part of this layout. It fills the window; the panel never moves and only the form
 * column scrolls when a form is long.
 */
export default function AuthShell({
  title,
  subtitle,
  eyebrow,
  footer,
  wide,
  children
}: Props) {
  const { t } = useI18n();
  const inApp = useInApp();
  const [appOpen, setAppOpen] = React.useState(false);
  const maxWidth = wide ? 'max-w-lg' : 'max-w-[420px]';
  const features = [
    { icon: Clock, text: t('auth.f1') },
    { icon: Calendar2, text: t('auth.f2') },
    { icon: ShieldTick, text: t('auth.f3') },
    { icon: Global, text: t('auth.f4') }
  ];

  return (
    <section className="grid h-[100dvh] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* Brand panel */}
      <aside className="relative hidden h-full min-h-0 overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-700 px-12 py-12 text-white lg:flex lg:flex-col lg:justify-between xl:px-16">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-2xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-violet-400/20 blur-3xl"
        />
        <BrandRing className="pointer-events-none absolute -bottom-16 -right-16 h-[26rem] w-[26rem] opacity-[0.06]" />

        <div className="relative flex flex-col items-start gap-6">
          <ProductWordmark size={36} light />
          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-indigo-50 ring-1 ring-white/20">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
            {t('auth.badge')}
          </span>
        </div>

        <div className="relative max-w-md">
          <h2 className="text-4xl font-extrabold leading-tight tracking-tight xl:text-[2.6rem]">
            {t('auth.headline')}
          </h2>
          <p className="mt-4 text-base leading-7 text-indigo-100">
            {t('auth.lead')}
          </p>
          <ul className="mt-8 space-y-4">
            {features.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
                  <Icon size="18" variant="Bold" color="#fff" />
                </span>
                <span className="text-sm text-indigo-50">{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-indigo-200">
          © {new Date().getFullYear()} CO-HR. {t('auth.rights')}
        </p>
      </aside>

      {/* Form. Phones and tablets: a brand header with the title, then the form on a sheet over it.
          Large screens: the form centred next to the brand panel. */}
      <main className="relative flex h-full min-h-0 flex-col overflow-y-auto bg-gray-50 dark:bg-background lg:px-8 lg:py-10">
        {/* large screens: the language switch at the top right of the form side */}
        <div className="absolute right-8 top-6 hidden lg:block">
          <LanguageSwitcher />
        </div>
        {/* the purple runs up under the phone's status bar (no app top bar here) */}
        <header className="relative shrink-0 overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-700 px-6 pb-14 pt-[calc(1rem+env(safe-area-inset-top))] text-white sm:px-8 lg:hidden">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/10 blur-2xl"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-violet-400/30 blur-3xl"
          />
          <BrandRing className="pointer-events-none absolute -bottom-10 -right-8 h-44 w-44 opacity-[0.08]" />
          <div className={`relative mx-auto ${maxWidth}`}>
            {/* phones and tablets: logo and language on the purple, where the top bar was */}
            <div className="mb-7 flex items-center justify-between gap-3">
              <ProductWordmark size={30} light />
              <LanguageSwitcher />
            </div>
            <h1 className="text-[26px] font-bold leading-tight tracking-tight">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-2 text-sm leading-6 text-indigo-100">
                {subtitle}
              </p>
            )}
          </div>
        </header>

        {/* lg:m-auto centres the form, and still lets a long form scroll from its top */}
        <div className="relative -mt-7 flex flex-1 flex-col rounded-t-[28px] bg-white px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-7 shadow-[0_-12px_32px_-16px_rgba(67,56,202,0.35)] dark:bg-background sm:px-8 lg:m-auto lg:w-full lg:flex-none lg:rounded-none lg:bg-transparent lg:p-0 lg:shadow-none">
          <div className={`mx-auto flex w-full flex-1 flex-col ${maxWidth}`}>
            {eyebrow && <div className="mb-6 lg:mb-3">{eyebrow}</div>}
            <div className="mb-8 hidden lg:block">
              <h1 className="text-[28px] font-bold leading-tight tracking-tight text-gray-900 dark:text-white">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-2 text-sm leading-6 text-gray-500 dark:text-gray-400">
                  {subtitle}
                </p>
              )}
            </div>
            {children}
            {footer && (
              <div className="mt-8 text-center text-sm text-gray-500 dark:text-gray-400">
                {footer}
              </div>
            )}
            {/* in a browser only (not inside the app): get the app; it used to be in the top bar */}
            {!inApp && (
              <div className="mt-6 flex justify-center">
                <button
                  type="button"
                  onClick={() => setAppOpen(true)}
                  className="inline-flex items-center gap-2 rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-gray-600 transition-colors hover:border-indigo-200 hover:text-indigo-700 dark:border-white/10 dark:text-gray-300 dark:hover:text-white"
                >
                  <Smartphone className="h-4 w-4" />
                  {t('common.mobileApp')}
                </button>
              </div>
            )}
            <MobileAppDialog open={appOpen} onOpenChange={setAppOpen} />
          </div>
        </div>
      </main>
    </section>
  );
}

/** The CO-HR ring mark, drawn as a large decoration on the brand surfaces. */
function BrandRing({ className }: { className?: string }) {
  return (
    <svg aria-hidden className={className} viewBox="0 0 64 64">
      <circle
        cx="40"
        cy="32"
        r="10.5"
        fill="none"
        stroke="#fff"
        strokeWidth="5"
      />
      <path
        d="M31.5 23.5 A12 12 0 1 0 31.5 40.5"
        fill="none"
        stroke="#fff"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Shared look for inputs on the public pages. 16px text on phones, so iOS does not zoom into a field. */
export const authInputClassNames = {
  inputWrapper:
    'h-12 bg-white shadow-none border border-gray-200 data-[hover=true]:border-gray-300 group-data-[focus=true]:border-indigo-500 group-data-[focus=true]:ring-2 group-data-[focus=true]:ring-indigo-100 dark:bg-white/[0.04] dark:border-white/10 dark:data-[hover=true]:border-white/20',
  label: 'text-gray-500',
  input: 'text-base lg:text-sm'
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
 * The password rules as chips that turn green as each one is met. With showMissing (after a save
 * attempt), the rules still missing turn red, so it is clear why the password was not accepted.
 */
export function PasswordRules({
  password,
  showMissing = false
}: {
  password: string;
  showMissing?: boolean;
}) {
  const { t } = useI18n();
  return (
    <ul className="flex flex-wrap gap-1.5" aria-live="polite">
      {PASSWORD_RULES.map((r) => {
        const ok = r.test(password);
        return (
          <li
            key={r.label}
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
              ok
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                : showMissing
                ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300'
                : 'bg-gray-100 text-gray-500 dark:bg-white/[0.06] dark:text-gray-400'
            }`}
          >
            {ok ? '✓' : '•'} {t(r.label)}
          </li>
        );
      })}
    </ul>
  );
}

/** Primary button style for the public pages. */
export const authPrimaryButton =
  'h-12 w-full rounded-xl bg-indigo-600 text-[15px] font-semibold text-white shadow-sm shadow-indigo-600/20 hover:bg-indigo-700 data-[disabled=true]:bg-indigo-300 data-[disabled=true]:text-white data-[disabled=true]:opacity-100 data-[disabled=true]:shadow-none dark:data-[disabled=true]:bg-indigo-900';

/** "1 Details — 2 Verify — 3 Done" indicator for multi-step forms. */
export function AuthSteps({
  steps,
  current
}: {
  steps: string[];
  current: number;
}) {
  return (
    <ol className="flex items-center gap-2 text-xs font-medium">
      {steps.map((label, i) => {
        const n = i + 1;
        const done = n < current;
        const active = n === current;
        return (
          <li key={label} className="flex items-center gap-2">
            {i > 0 && (
              <span
                className={`h-px w-5 ${
                  done || active ? 'bg-indigo-400' : 'bg-gray-300'
                }`}
              />
            )}
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] ${
                done
                  ? 'bg-indigo-600 text-white'
                  : active
                  ? 'bg-indigo-100 text-indigo-700 ring-1 ring-indigo-300'
                  : 'bg-gray-100 text-gray-400'
              }`}
            >
              {done ? '✓' : n}
            </span>
            <span
              className={
                active ? 'text-gray-900 dark:text-white' : 'text-gray-400'
              }
            >
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Small section heading inside a form. */
export function AuthSection({ children }: { children: React.ReactNode }) {
  return (
    <p className="pt-1 text-xs font-semibold uppercase tracking-wider text-gray-400">
      {children}
    </p>
  );
}
