import Providers from '@/components/layout/providers';
import { UserSessionProvider } from '@/features/auth/api/UserSession';
import type { Metadata, Viewport } from 'next';
import { Inter, Kantumruy_Pro } from 'next/font/google';
import './globals.css';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/authOptions';
import ConditionalHeader from '../components/layout/ConditionalHeader';
import NextTopLoader from 'nextjs-toploader';
import { ConfirmHost } from '@/components/ui/confirm';
import { AppToaster } from '@/components/ui/toast';

// Self-hosted at build time (no request to Google at run time, works offline in the app).
// tailwind.config.js puts both variables in font-sans; Inter has no Khmer glyphs, so Khmer
// text falls back to Kantumruy Pro glyph by glyph.
const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap'
});
const khmer = Kantumruy_Pro({
  subsets: ['khmer', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-khmer',
  display: 'swap',
  fallback: ['Noto Sans Khmer', 'system-ui', 'sans-serif']
});

export const metadata: Metadata = {
  title: { default: 'E-HRMS', template: '%s · E-HRMS' },
  description:
    'E-HRMS, the electric HR management system: attendance, leave, overtime and approvals for every company, in one place.',
  keywords:
    'E-HRMS, electric HR, HRMS, HR, attendance, leave, overtime, payroll',
  applicationName: 'E-HRMS'
};

// viewport-fit=cover lets env(safe-area-inset-*) report the notch and home-bar
// sizes, so the top bar and bottom tabs stay clear of them on iPhone and in the app.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover'
};

export default async function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${khmer.variable}`}
    >
      <body className="font-sans antialiased">
        <Providers session={session}>
          <UserSessionProvider>
            <ConditionalHeader />
            {/* thin progress bar while a page loads (brand colour: decoration only) */}
            <NextTopLoader color="#596AF4" height={3} showSpinner={false} />
            <AppToaster />
            <ConfirmHost />
            <main className="flex-grow">{children}</main>
          </UserSessionProvider>
        </Providers>
      </body>
    </html>
  );
}
