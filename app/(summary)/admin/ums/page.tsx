'use client';
import { setUsers } from '@/app/service/Redux/listUserManagementSlice';
import { getUseManage } from '@/backend/userManage';
import { getLockAccount } from '@/backend/BizWeb/signin';
import { UserClient } from '@/components/tables/user-tables/client';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Profile2User } from 'iconsax-react';
import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { getListUsers } from '@/backend/ihttp';
import toast from 'react-hot-toast';
import debounce from 'lodash.debounce';
import { useUserSession } from '@/backend/BizWeb/UserSession';
const Page = () => {
  const attendance = {
    annual_leave_available: 19,
    sick_leave_taken: null,
    sick_leave_available: 7,
    special_leave_available: 7,
    annual_leave_taken: null,
    special_leave_taken: null,
    overtime_total: 40,
    overtime_available: 25
  };

  function formatAnnualLeave(annualLeave: any) {
    const leaveAvailable = annualLeave ?? 0;
    const isNegative = leaveAvailable < 0;
    const colorClass = isNegative ? 'text-red-500' : 'text-[#596AF4]';
    const sign = isNegative ? '-' : '+';
    const absoluteValue = Math.abs(leaveAvailable);

    return { colorClass, sign, absoluteValue };
  }
  const showToast = debounce((message) => {
    toast.error(message);
  }, 100);
  // For users approval
  function mapDataUsersApproval(apiResponse: any) {
    const {
      id,
      position,
      department,
      phone,
      managerUserDto,
      organization,
      role
    } = apiResponse;

    // Check if phone number starts with '0'
    const formattedPhoneNumber = phone?.startsWith('0') ? phone : `0${phone}`;
    const managerName = managerUserDto?.managers?.[0]?.managerName || '';
    // const secondManagerName = managerUserDto?.managers?.[1]?.managerName;
    const companyName = organization?.name;
    // Normalize work time from either camelCase or snake_case payload
    const defaultWorkHour =
      apiResponse?.defaultWorkHour || apiResponse?.default_work_hour || {};
    const workHourSet = defaultWorkHour?.workHourSet || '';
    const startWorkTime =
      defaultWorkHour?.startWorkTime || defaultWorkHour?.start_work_time || '';
    const endWorkTime =
      defaultWorkHour?.endWorkTime || defaultWorkHour?.end_work_time || '';
    const workTime =
      startWorkTime && endWorkTime ? `${startWorkTime} - ${endWorkTime}` : '';
    return {
      id: apiResponse || '',
      internalId: apiResponse?.internal_id || '-',
      department: department || '',
      position: position || 'Staff',
      role: role,
      manager: managerName || '-',
      // secondManager: secondManagerName || '-',
      // phoneNumber: formattedPhoneNumber
      workTime: workTime,
      updatedBy: apiResponse?.updatedBy || '',
      updatedAt: apiResponse?.updatedAd || ''
    };
  }

  // For new users
  function mapDataNewUser(apiResponse: any) {
    const {
      id,
      jbcl_NM,
      dvsn_NM,
      clph_NO,
      manager,
      // secondManager,
      emp_NO,
      role
    } = apiResponse;
    // Normalize work time from either camelCase or snake_case payload
    const defaultWorkHour =
      apiResponse?.defaultWorkHour || apiResponse?.default_work_hour || {};
    const workHourSet = defaultWorkHour?.workHourSet || '';
    const startWorkTime =
      defaultWorkHour?.startWorkTime || defaultWorkHour?.start_work_time || '';
    const endWorkTime =
      defaultWorkHour?.endWorkTime || defaultWorkHour?.end_work_time || '';
    const workTime =
      workHourSet ||
      (startWorkTime && endWorkTime ? `${startWorkTime} - ${endWorkTime}` : '');
    const formattedPhoneNumber = clph_NO?.startsWith('0')
      ? clph_NO
      : `0${clph_NO}`;

    return {
      id: apiResponse || '',
      internalId: emp_NO || '-',
      department: dvsn_NM || '',
      position: jbcl_NM || 'Staff',
      role: role,
      manager: manager || '',
      // secondManager: secondManager || '',
      // phoneNumber: formattedPhoneNumber
      workTime: workTime,
      updatedBy: apiResponse?.updatedBy || '',
      updatedAt: apiResponse?.updatedAd || ''
    };
  }

  const dispatch = useDispatch();
  const [isReload, setIsReload] = useState<boolean>(false);
  const [isLoadingFetchData, setIsisLoadingFetchData] = useState<boolean>(true);
  const [totalElements, setTotalElement] = useState<any>([]);
  const [dataUsersApproval, setDataUsersApproval] = useState<any>([]);
  const [dataNewUsers, setDataNewUsers] = useState<any>([]);
  const [dataLockedUsers, setDataLockedUsers] = useState<any>([]);
  const { userSessionCustom, setUserSession } = useUserSession();
  const useInttId = userSessionCustom?.use_intt_id;
  // console.log('useInttId', useInttId);
  dispatch(setUsers(totalElements));

  useEffect(() => {
    if (isReload) {
      handleUsersManage();
      setIsReload(false);
    }
  }, [isReload]);

  const handleUsersManage = async () => {
    try {
      setIsisLoadingFetchData(true);
      const resUsersApproval = await getUseManage(useInttId);
      const resNewUsers = await getListUsers();

      const resultMapDataUsersApproval =
        resUsersApproval?.data.payload.map(mapDataUsersApproval);
      setDataUsersApproval(resultMapDataUsersApproval);

      // Build locked users list via single API call
      try {
        const approvalRaw = resUsersApproval?.data?.payload || [];
        const useInttId = approvalRaw?.[0]?.organization?.id || 'UTLZ_590';
        const appID = '666121c2bf39f079789ff754';
        const resLocked = await getLockAccount(appID, useInttId);
        const payload = resLocked?.data?.payload || [];
        const locked = payload
          .map((entry: any) => {
            const userId =
              entry?.userId ||
              entry?.bizplayId ||
              entry?.id ||
              entry?.appUserId;
            const count =
              entry?.count ??
              entry?.lockCount ??
              entry?.attempts ??
              entry?.value;
            const user =
              approvalRaw.find(
                (u: any) =>
                  u?.bizplayId === userId ||
                  u?.userId === userId ||
                  u?.id === userId
              ) || null;
            if (!user) return null;
            const mapped = mapDataUsersApproval(user);
            return count && count > 0 ? { ...mapped, lockCount: count } : null;
          })
          .filter(Boolean);
        setDataLockedUsers(locked as any);
      } catch (e) {
        setDataLockedUsers([]);
      }
      const filteredUsersRequest = resNewUsers.data.payload.filter(
        (user: any) => user.isUsed === 'N'
      );
      const resultMapDataNewUsers = filteredUsersRequest.map(mapDataNewUser);
      setDataNewUsers(resultMapDataNewUsers);
      return resUsersApproval;
    } catch (error) {
      return error;
    } finally {
      setIsisLoadingFetchData(false);
    }
  };

  //handle userManagement
  useEffect(() => {
    handleUsersManage();
  }, []);

  return (
    <div className="custom-scroll h-full overflow-y-auto">
      <div className="h-full flex-1 px-5 pt-5">
        <div className="z-1 sticky top-0 bg-white dark:bg-background">
          {/* <div className="flex items-center justify-between space-y-2">
          <h2 className="mb-3 text-center text-2xl font-bold sm:text-3xl">
            <span className="gradient-text mr-2">
              <span className="flex items-center gap-2 text-[#596AF4] dark:text-white">
                <Profile2User variant="Bold" size="32" />
                User Management
              </span>
            </span>
          </h2>
        </div> */}
          <UserClient
            listType={{
              uid: dataUsersApproval,
              newUsersInfo: dataNewUsers,
              lockedUsersInfo: dataLockedUsers,
              type: 'ums'
            }}
            setIsReload={setIsReload}
            isLoadingFetchData={isLoadingFetchData}
          />
        </div>
      </div>
    </div>
  );
};

export default Page;
