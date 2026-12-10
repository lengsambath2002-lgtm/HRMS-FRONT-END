'use client';

import React from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import BreadCrumb from '@/components/breadcrumb';

function page({ params }: { params: any }) {
  const breadcrumbItems = [
    { title: 'Leave Balance', link: '/admin/leavebalances' }
  ];
  const uid = params?.empl_id;
  return <></>;
}

export default page;
