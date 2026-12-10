'use client';

import Header from '@/components/layout/header';
import Sidebar from '@/components/layout/sidebar';
import ProtectedRoute from '@/components/ProtectPage/ProtectedRoute';

/** Home page */
const DashboardLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <>
      {/* Header */}
      <Header />
      <div className="flex h-screen overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-hidden pt-16">{children}</main>
      </div>
    </>
  );
};

// Use with protected route
export default ProtectedRoute(DashboardLayout);

// Not use with protected route
// export default DashboardLayout;
