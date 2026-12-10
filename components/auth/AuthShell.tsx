'use client';
import React from 'react';
import { Calendar2, Clock, Global, ShieldTick } from 'iconsax-react';
import { ProductWordmark } from '@/components/brand/AppLogo';
import { useI18n } from '@/lib/i18n/LanguageProvider';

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
 * form on the right. It fills the window exactly under the app's fixed top bar (logo, mobile app,
 * language); the panel never moves and only the form column scrolls when a form is long.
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
  const features = [
    { icon: Clock, text: t('auth.f1') },
    { icon: Calendar2, text: t('auth.f2') },
    { icon: ShieldTick, text: t('auth.f3') },
    { icon: Global, text: t('auth.f4') }
  ];

  return (
    <section className="grid h-[100dvh] pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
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
        <svg
          aria-hidden
          className="pointer-events-none absolute -bottom-16 -right-16 h-[26rem] w-[26rem] opacity-[0.06]"
          viewBox="0 0 64 64"
        >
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

        <span className="relative inline-flex w-fit items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-indigo-50 ring-1 ring-white/20">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
          {t('auth.badge')}
        </span>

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

      {/* Form */}
      <main className="flex h-full min-h-0 overflow-y-auto bg-gray-50 px-5 py-10 dark:bg-background sm:px-8">
        {/* m-auto centres the form, and still lets a long form scroll from its top */}
        <div className={`m-auto w-full ${wide ? 'max-w-lg' : 'max-w-[420px]'}`}>
          <div className="mb-8 lg:hidden">
            <ProductWordmark size={36} />
          </div>
          {eyebrow && <div className="mb-3">{eyebrow}</div>}
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-gray-900 dark:text-white">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-2 text-sm leading-6 text-gray-500 dark:text-gray-400">
              {subtitle}
            </p>
          )}
          <div className="mt-8">{children}</div>
          {footer && (
            <div className="mt-8 text-center text-sm text-gray-500 dark:text-gray-400">
              {footer}
            </div>
          )}
        </div>
      </main>
    </section>
  );
}

/** Shared look for inputs on the public pages. */
export const authInputClassNames = {
  inputWrapper:
    'h-12 bg-white shadow-none border border-gray-200 data-[hover=true]:border-gray-300 group-data-[focus=true]:border-indigo-500 group-data-[focus=true]:ring-2 group-data-[focus=true]:ring-indigo-100 dark:bg-gray-900 dark:border-gray-700',
  label: 'text-gray-500'
};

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
