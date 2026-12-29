'use client';
import { setUsers } from '@/app/service/Redux/listUserManagementSlice';
import { getUseManage } from '@/features/employees/api/userManage';
import { getLockAccount } from '@/features/auth/api/signin';
import { UserClient } from '@/features/summary/components/details/client';
import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { getListUsers } from '@/lib/api/ihttp';
import { invalidateShared, sharedRequest } from '@/lib/sharedRequest';
import { useUserSession } from '@/features/auth/api/UserSession';
/** Accounts: sign-up requests, account approvals and locked accounts (was the User Management page). */
const UserAccountsPanel = () => {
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
      position: position || '', // shown as "—" when missing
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
      position: jbcl_NM || '', // shown as "—"; approval still sends 'Staff'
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
  // Keep the store's user list in step with the fetched list (was dispatched during render).
  useEffect(() => {
    dispatch(setUsers(totalElements));
  }, [dispatch, totalElements]);

  useEffect(() => {
    if (isReload) {
      handleUsersManage(true);
      setIsReload(false);
    }
  }, [isReload]);

  // Shares the sidebar badge's requests on first load; a reload (after a change) asks again.
  const handleUsersManage = async (fresh = false) => {
    if (fresh) {
      invalidateShared('badge:users');
      invalidateShared('badge:locked');
    }
    try {
      setIsisLoadingFetchData(true);
      const resUsersApproval = await getUseManage();
      const resNewUsers: any = await sharedRequest('badge:users', () =>
        getListUsers()
      );

      const resultMapDataUsersApproval =
        resUsersApproval?.data.payload.map(mapDataUsersApproval);
      setDataUsersApproval(resultMapDataUsersApproval);

      // Build locked users list via single API call
      try {
        const approvalRaw = resUsersApproval?.data?.payload || [];
        const resLocked: any = await sharedRequest('badge:locked', () =>
          getLockAccount()
        );
        const payload = resLocked?.data?.payload || [];
        const locked = payload
          .map((entry: any) => {
            const userId =
              entry?.userId || entry?.loginId || entry?.id || entry?.appUserId;
            const count =
              entry?.count ??
              entry?.lockCount ??
              entry?.attempts ??
              entry?.value;
            const user =
              approvalRaw.find(
                (u: any) =>
                  u?.loginId === userId ||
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
  );
};

export default UserAccountsPanel;
