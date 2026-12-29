/** @type {import('tailwindcss').Config} */
const { nextui } = require('@nextui-org/react');

/*
 * Design tokens (docs/UI_REVIEW.md §3). The values live once, as CSS variables in app/globals.css
 * (light in :root, dark in .dark). This file maps them to Tailwind colours, and gives the NextUI
 * plugin the same hex values, so `bg-primary` (shadcn) and NextUI `color="primary"` are both
 * indigo-600 #4F46E5 in light and dark.
 *
 * HSL-triplet variables use `hsl(var(--x) / <alpha-value>)` so opacity modifiers work
 * (`ring-ring/30`, `bg-primary/90`). The `*-soft` backgrounds are full colours (they are
 * translucent in dark mode), so they take no opacity modifier.
 */
const hsl = (name) => `hsl(var(--${name}) / <alpha-value>)`;

module.exports = {
  darkMode: ['class'],
  content: [
    // NextUI theme file, so its component classes are generated
    './node_modules/@nextui-org/theme/dist/**/*.{js,ts,jsx,tsx}',
    './pages/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './features/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
    './hooks/**/*.{ts,tsx}',
    './constants/**/*.{ts,tsx}',
    './app/**/*.{ts,tsx}',
    './src/**/*.{ts,tsx}'
  ],
  theme: {
    container: {
      center: true,
      padding: '2rem',
      screens: {
        '2xl': '1400px'
      }
    },
    extend: {
      fontFamily: {
        // Inter has no Khmer glyphs: the browser falls back to Kantumruy Pro per glyph.
        // The variables come from next/font in app/layout.tsx.
        sans: [
          'var(--font-inter)',
          'var(--font-khmer)',
          'Inter',
          'Kantumruy Pro',
          'Noto Sans Khmer',
          'system-ui',
          'sans-serif'
        ]
      },
      colors: {
        border: hsl('border'),
        input: hsl('input'),
        ring: hsl('ring'),
        background: hsl('background'),
        foreground: hsl('foreground'),
        // page background behind cards
        canvas: hsl('canvas'),
        // secondary text (gray-600 / gray-300): labels, table cells
        'secondary-fg': hsl('text-secondary'),
        primary: {
          DEFAULT: hsl('primary'),
          foreground: hsl('primary-foreground'),
          hover: hsl('primary-hover'),
          soft: 'var(--primary-soft)',
          text: hsl('primary-text')
        },
        // decoration only (logo mark, loader, illustrations): never text or a button fill
        brand: {
          DEFAULT: 'var(--brand)'
        },
        secondary: {
          DEFAULT: hsl('secondary'),
          foreground: hsl('secondary-foreground')
        },
        destructive: {
          DEFAULT: hsl('destructive'),
          foreground: hsl('destructive-foreground')
        },
        muted: {
          DEFAULT: hsl('muted'),
          foreground: hsl('muted-foreground')
        },
        accent: {
          DEFAULT: hsl('accent'),
          foreground: hsl('accent-foreground')
        },
        popover: {
          DEFAULT: hsl('popover'),
          foreground: hsl('popover-foreground')
        },
        card: {
          DEFAULT: hsl('card'),
          foreground: hsl('card-foreground')
        },
        // tone pairs: bg-{tone}-soft + text-{tone}-text (status chips, banners, field errors)
        danger: { soft: 'var(--danger-soft)', text: hsl('danger-text') },
        success: { soft: 'var(--success-soft)', text: hsl('success-text') },
        warning: { soft: 'var(--warning-soft)', text: hsl('warning-text') },
        info: { soft: 'var(--info-soft)', text: hsl('info-text') },
        neutral: { soft: 'var(--neutral-soft)', text: hsl('neutral-text') },
        must: { soft: 'var(--must-soft)', text: hsl('must-text') }
      },
      // --radius is 0.625rem: rounded-lg 10px (controls), md 8px, sm 6px. Surfaces use rounded-2xl.
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)'
      },
      // one z-index scale (UI_REVIEW §3.3): z-sidebar, z-header, z-sticky, z-dropdown, z-overlay,
      // z-dialog, z-popover (portalled menus/selects/tooltips, above a dialog), z-toast
      zIndex: {
        sidebar: '10',
        header: '20',
        sticky: '30',
        dropdown: '50',
        overlay: '60',
        dialog: '70',
        popover: '75',
        toast: '80'
      },
      keyframes: {
        'accordion-down': {
          from: { height: 0 },
          to: { height: 'var(--radix-accordion-content-height)' }
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: 0 }
        }
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out'
      }
    }
  },
  plugins: [
    require('tailwindcss-animate'),
    nextui({
      themes: {
        light: {
          colors: {
            background: '#FFFFFF',
            foreground: '#111827',
            primary: { DEFAULT: '#4F46E5', foreground: '#FFFFFF' },
            focus: '#6366F1',
            danger: { DEFAULT: '#DC2626', foreground: '#FFFFFF' },
            success: { DEFAULT: '#047857', foreground: '#FFFFFF' },
            warning: { DEFAULT: '#B45309', foreground: '#FFFFFF' }
          }
        },
        dark: {
          colors: {
            background: '#111827',
            foreground: '#F9FAFB',
            content1: '#111827',
            primary: { DEFAULT: '#4F46E5', foreground: '#FFFFFF' },
            focus: '#818CF8',
            danger: { DEFAULT: '#DC2626', foreground: '#FFFFFF' },
            success: { DEFAULT: '#047857', foreground: '#FFFFFF' },
            warning: { DEFAULT: '#B45309', foreground: '#FFFFFF' }
          }
        }
      },
      layout: {
        radius: { small: '6px', medium: '10px', large: '16px' },
        disabledOpacity: '0.5'
      }
    })
  ],

  safelist: [
    {
      pattern: /bg-green-700/
    },
    {
      pattern: /text-white/
    },
    {
      pattern: /dark:border-none/
    },
    {
      pattern: /dark:border-transparent/
    }
  ]
};
