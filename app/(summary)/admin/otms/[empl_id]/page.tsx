'use client';

import React from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import BreadCrumb from '@/components/breadcrumb';
import OtmsDetail from '@/features/overtime/components/OtmsDetail';

function page({ params }: { params: any }) {
  const breadcrumbItems = [
    { title: 'Overtime Management', link: '/admin/otms' }
  ];

  // const uid = params?.empl_id;
  return (
    <ScrollArea className="h-full">
      <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
        {/* <div className="flex items-center justify-between space-y-2">
          <h2 className="mb-3 text-center text-2xl font-bold sm:text-3xl">
            <span className="gradient-text mr-2">
              <span className="flex items-center gap-2 text-[#596AF4] dark:text-white">
                <Note variant="Bold" size="32" />
                {params.empl_id}
              </span>
            </span>
          </h2>
        </div> */}
        <BreadCrumb items={breadcrumbItems} />

        {/* ----- Overtime management detail ----- */}
        <OtmsDetail param={params} />
      </div>
    </ScrollArea>
  );
}

export default page;
