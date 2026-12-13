'use client';

import Sidebar from '@/components/layout/sidebar';
import BottomNav from '@/components/layout/BottomNav';
import RouteAccessGuard from '@/components/layout/RouteAccessGuard';
import ProtectedRoute from '@/features/auth/components/ProtectedRoute';
import { usePhone } from '@/lib/device';
import { cn } from '@/lib/utils';

/** Home page */
const DashboardLayout = ({ children }: { children: React.ReactNode }) => {
  const phone = usePhone();
  return (
    <>
      {/* The top bar is rendered once by the root layout (ConditionalHeader); rendering it here too made two copies */}
      <div className="flex h-screen overflow-hidden">
        <Sidebar />
        <main
          className={cn(
            'flex-1 overflow-hidden pt-[calc(4rem+env(safe-area-inset-top))]',
            // phones: leave room for the bottom tab bar
            phone && 'pb-[calc(4rem+env(safe-area-inset-bottom))]'
          )}
        >
          <RouteAccessGuard>{children}</RouteAccessGuard>
        </main>
      </div>
      {phone && <BottomNav />}
    </>
  );
};

// Use with protected route
export default ProtectedRoute(DashboardLayout);
