'use client';

import React from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';

import BreadCrumb from '@/components/breadcrumb';

function page({ params }: { params: any }) {
  const breadcrumbItems = [
    { title: 'Leave Management', link: '/admin/leavems' }
  ];
  // const uid = params?.empl_id;
  return (
    <ScrollArea className="h-full">
      <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
        <h1></h1>
        {/* <div className="flex items-center justify-between space-y-2">
          <h2 className="mb-3 text-center text-2xl font-bold sm:text-3xl">
            <span className="gradient-text mr-2">
              <span className="flex items-center gap-2 text-[#596AF4] dark:text-white">
                <User variant="Bold" size="32" />
                {params.id}
              </span>
            </span>
          </h2>
        </div> */}
        <BreadCrumb items={breadcrumbItems} />
        {/* <UserProfile /> */}
        {/* <LeaveMsDetail param={params} /> */}
        {/* <LeaveMsDetail /> */}
      </div>
    </ScrollArea>
  );
}

export default page;
