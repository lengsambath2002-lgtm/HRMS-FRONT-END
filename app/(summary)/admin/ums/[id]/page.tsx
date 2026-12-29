'use client';

import React from 'react';
import PageShell from '@/components/layout/PageShell';
import UserManagementDetail from '@/features/employees/components/userManagementDetail';
import { useSearchParams } from 'next/navigation';

function Page({ params }: { params: any }) {
  const searchParams = useSearchParams();
  const userType = searchParams.get('user_type'); // Get the query param

  return (
    <PageShell width="wide">
      <UserManagementDetail param={{ ...params, userType }} />
    </PageShell>
  );
}

export default Page;
