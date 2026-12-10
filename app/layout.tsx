import Providers from '@/components/layout/providers';
import { UserSessionProvider } from '@/backend/BizWeb/UserSession';
import { Toaster } from 'react-hot-toast';
import '@uploadthing/react/styles.css';
import type { Metadata } from 'next';
import './globals.css';
import '../app/styles/index.css';
import Header from '@/components/layout/header';
import { getServerSession } from 'next-auth/next';
import { authOptions } from './api/auth/[...nextauth]/route';
import ConditionalHeader from '../components/layout/ConditionalHeader';

export const metadata: Metadata = {
  title: 'WE-HR',
  description: 'WE-HR',
  keywords: 'WE-HR'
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
            <Toaster position="top-right" />
            <main className="flex-grow">{children}</main>
          </UserSessionProvider>
        </Providers>
      </body>
    </html>
  );
}
