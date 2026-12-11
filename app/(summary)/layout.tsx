'use client';

import Sidebar from '@/components/layout/sidebar';
import RouteAccessGuard from '@/components/layout/RouteAccessGuard';
import ProtectedRoute from '@/components/ProtectPage/ProtectedRoute';

/** Home page */
const DashboardLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <>
      {/* The top bar is rendered once by the root layout (ConditionalHeader); rendering it here too made two copies */}
      <div className="flex h-screen overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-hidden pt-16">
          <RouteAccessGuard>{children}</RouteAccessGuard>
        </main>
      </div>
    </>
  );
};

// Use with protected route
export default ProtectedRoute(DashboardLayout);
