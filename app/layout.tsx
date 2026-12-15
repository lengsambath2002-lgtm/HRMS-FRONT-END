import Providers from '@/components/layout/providers';
import { UserSessionProvider } from '@/features/auth/api/UserSession';
import { Toaster } from 'react-hot-toast';
import type { Metadata, Viewport } from 'next';
import './globals.css';
import Header from '@/components/layout/header';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/authOptions';
import ConditionalHeader from '../components/layout/ConditionalHeader';
import NextTopLoader from 'nextjs-toploader';
import { ConfirmHost } from '@/components/ui/confirm';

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
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers session={session}>
          <UserSessionProvider>
            <ConditionalHeader />
            {/* thin progress bar while a page loads */}
            <NextTopLoader color="#596AF4" height={3} showSpinner={false} />
            <Toaster position="top-right" />
            <ConfirmHost />
            <main className="flex-grow">{children}</main>
          </UserSessionProvider>
        </Providers>
      </body>
    </html>
  );
}
