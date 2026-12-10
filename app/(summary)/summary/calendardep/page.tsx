'use client';

import { ScrollArea } from '@/components/ui/scroll-area';
import { useState, useEffect } from 'react';
import { getLoggedInUserSummary } from '@/backend/login';
import { useUserSession } from '@/backend/BizWeb/UserSession';
import CalendarDepartment from '@/components/caldep/CalendarDepartment';
import { showToast } from '@/backend/leaveManage';

export default function Page() {
  const [departmentName, setDepartmentName] = useState('');
  const { userSessionCustom } = useUserSession();

  let user_token = userSessionCustom?.token;

  const fetchLoggedInUserData = async () => {
    try {
      const response = await getLoggedInUserSummary(user_token);
      const department = response?.data?.payload?.department?.name;

      setDepartmentName(department);
    } catch (error) {
      showToast(`Error fetching user department: ${error}`);
      // console.error('Error fetching user department:', error);
    }
  };

  useEffect(() => {
    fetchLoggedInUserData();
  });

  return (
    <ScrollArea className="h-full">
      <div className="flex-1 space-y-4 p-4 pt-6 md:px-8 md:py-3">
        {/* <div className="flex items-center justify-between space-y-2">
          <h2 className="text-center text-2xl font-bold sm:text-3xl">
            <span className="gradient-text mr-2">
              <span className="flex items-center gap-2 text-[#596AF4] dark:text-white">
                {departmentName}
              </span>
            </span>
          </h2>
        </div>

        <p className="text-sm">
          Calendar of employees working in my department
        </p>
        <div className="mb-5 mt-5 flex items-center justify-center">
          <div className="flex w-full flex-row items-center">
            <hr className="flex-grow" />
          </div>
        </div>

        <div className="flex flex-wrap pb-2 pt-4">
          <div className="w-1/4">
            <span className="rounded bg-[#e6f3ec] px-1 py-1 text-[13px] font-[500]  text-[#00BA34]">
              Accepted
            </span>
          </div>
          <div className="w-1/4">
            <span className="rounded bg-[#fff4e8] px-1 py-1 text-[13px] font-[500] text-[#FF9F2D]">
              Requested
            </span>
          </div>
          <div className="w-1/4">
            <span className="rounded bg-[#E6F3FF] px-1 py-1 text-[13px] font-[500] text-[#0085FF]">
              In Progress
            </span>
          </div>
          <div className="w-1/4">
            <span className="rounded bg-[#FFEBEB] px-1 py-1 text-[13px] font-[500] text-[#E92C2C]">
              Rejected
            </span>
          </div>
        </div> */}

        <CalendarDepartment />
      </div>
    </ScrollArea>
  );
}
