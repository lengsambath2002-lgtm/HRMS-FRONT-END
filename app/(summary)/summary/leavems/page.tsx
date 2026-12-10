'use client';
import { getleaveManage } from '@/backend/leaveManage';
import { UserClient } from '@/components/tables/user-tables/client';
import React, { useEffect, useState } from 'react';

const Page = () => {
  const [test, setTest] = useState<any>([]);
  useEffect(() => {
    const handleMyleaveList = async () => {
      try {
        const response = await getleaveManage();
        return response;
      } catch (error) {
        return error;
      }
    };
    handleMyleaveList();
  }, []);

  return (
    <div className="flex-1 space-y-4 p-4 pt-6 md:p-8">
      {/*<UserClient listType={{ uid: test, type: 'leavems' }} />*/}
    </div>
  );
};

export default Page;
