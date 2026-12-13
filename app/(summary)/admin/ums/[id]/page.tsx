'use client';

import React from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
// import BreadCrumb from '@/components/breadcrumb';
import UserManagementDetail from '@/features/employees/components/userManagementDetail';
import { useSearchParams } from 'next/navigation';

function Page({ params }: { params: any }) {
  // const breadcrumbItems = [{ title: 'User Management', link: '/admin/ums' }];
  const searchParams = useSearchParams();
  const userType = searchParams.get('user_type'); // Get the query param

  return (
    <ScrollArea className="h-full">
      <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
        {/* <BreadCrumb items={breadcrumbItems} /> */}
        <UserManagementDetail param={{ ...params, userType }} />
      </div>
    </ScrollArea>
  );
}

export default Page;
