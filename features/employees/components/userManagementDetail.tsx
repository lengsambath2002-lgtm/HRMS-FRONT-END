'use client';
import { tx } from '@/lib/i18n/tableKm';
import { confirmAction } from '@/components/ui/confirm';
import Image from 'next/image';
import { Button } from '@nextui-org/react';
import { DetailSkeleton } from '@/components/ui/skeletons';
import React, { useEffect, useState } from 'react';
import { listUserMoreDetail } from '@/features/employees/api/userManage';
import { errorMessage as apiErrorMessage } from '@/features/employees/api/management';
import toast from 'react-hot-toast';
import debounce from 'lodash.debounce';
import { Profile2User } from 'iconsax-react';
import { Card } from '@/components/ui/card';
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell
} from '@/components/ui/table';
import UpdateUserDialog from '@/features/employees/components/update-user-info';
import { findAllDepartment } from '@/features/org/api/department';
import { getAllContract } from '@/features/employees/api/contract';
import {
  approveSignupRequest,
  getUserRequestById,
  notifyTemporaryPassword,
  resetUserPassword
} from '@/lib/api/ihttp';
import { useRouter } from 'next/navigation';
import { listAllUsers } from '@/features/employees/api/listsAllUsers';
import { showToast } from '@/features/leave/api/leaveManage';
import Link from 'next/link';
import { ChevronRightIcon } from '@radix-ui/react-icons';
import BreadCrumb from '@/components/breadcrumb';
import { Separator } from '@/components/ui/separator';
import { getAssetPath } from '@/lib/utils';
import { refreshUmsPendingCount } from '@/lib/deviceRefresh';
import { PencilIcon } from 'lucide-react';
import no_data from '@/public/no_data.svg';

export default function UserManagementDetail({ param: { id, userType } }: any) {
  const [userInfo, setUserInfo] = useState<any>({});
  const [leaveBalance, setLeaveBalance] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [manager, setManager] = useState<any[]>([]);
  const [departments, setDepartments] = useState([]); // Store fetched departments
  const [allManagers, setAllManagers] = useState([]); // Store fetched managers
  // Static role
  const roleAssign = ['USER', 'MANAGER_ADMIN'];
  const roleLabels: Record<string, string> = {
    HR_ADMIN: 'HR',
    USER: 'User',
    MANAGER_ADMIN: 'Manager'
  };
  const [contracts, setcontracts] = useState<any>({}); // Store fetched contracts
  const [userTypes, setUserType] = useState(userType || 'user_approval');
  const router = useRouter();
  const [isExpanded, setIsExpanded] = useState(false);
  let globalUserId = id;

  const showErrorToast = debounce((message) => {
    // Handle both string messages and error objects
    const errorMessage =
      typeof message === 'string'
        ? message
        : message?.response?.data?.message ||
          message?.message ||
          'An error occurred';
    toast.error(errorMessage);
  }, 100);

  const showSuccessToast = debounce((message) => {
    toast.success(message);
  }, 2000);

  interface NewUserData {
    id?: string;
    userId?: string;
    companyName?: string; // signed-in company's display name
    flnm?: string; // full name
    eml?: string; // email
    clph_NO?: string; // phone
    jbcl_NM?: string; // position
    isMember?: 'Y' | 'N';
    isUsed?: 'Y' | 'R' | 'N';
    dvsn_CD?: string; // department ID
    dvsn_NM?: string; // department name
    prfl_PHTG?: string; // profile photo
    use_INTT_ID?: string; // internal ID
  }

  interface UserApprovalData {
    id?: string;
    loginId?: string;
    fullName?: string;
    email?: string;
    phone?: string;
    position?: string;
    profilePhoto?: string;
    department?: {
      id?: string;
      name?: string;
      organization?: {
        id?: string;
        name?: string;
      };
    };
    contract?: {
      id?: number;
      name?: string;
    };
    default_work_hour: {
      id: string;
      startWorkTime: string;
      endWorkTime: string;
      workHourSet: string;
    };
    remark?: string;
    koreanName: string;
    khmerName: string;
    gender: string;
    edu: string;
    topikLevel: string;
    internalId: string;

    roles?: string[];
    hiredDate?: string;
    dateOfBirth?: string;
    startDate?: string;
    endDate?: string;
    attExceptions?: Array<{
      id?: number;
      startDate?: string;
      endDate?: string;
      reason?: string;
      delete?: boolean;
    }>;
  }

  interface NormalizedUser {
    id: string;
    userId: string;
    fullName: string;
    email: string;
    phone: string;
    position: string;
    profilePhoto: string;
    isMember: boolean;
    isUsed: boolean;
    department: {
      id: string;
      name: string;
      organization: {
        id: string;
        name: string;
      };
    };
    contract?: {
      id?: number;
      name?: string;
    };
    default_work_hour: {
      id: string;
      startWorkTime: string;
      endWorkTime: string;
      workHourSet: string;
    };
    remark?: string;
    koreanName: string;
    khmerName: string;
    gender: string;
    edu: string;
    topikLevel: string;
    internalId: string;
    roles?: string[];
    hiredDate?: string;
    dateOfBirth?: string;
    startDate?: string;
    endDate?: string;
    attExceptions?: Array<{
      id?: number;
      startDate?: string;
      endDate?: string;
      reason?: string;
      delete?: boolean;
    }>;
  }

  const normalizeUserData = (
    data: UserApprovalData | NewUserData,
    userTypes: 'user_approval' | 'user_request'
  ): NormalizedUser => {
    if (userTypes === 'user_request') {
      const user = data as NewUserData; // Type assertion
      const formattedPhoneNumber = user.clph_NO?.startsWith('0')
        ? user.clph_NO
        : `0${user.clph_NO}`;
      return {
        id: user.id || '',
        userId: user.userId || '',
        fullName: user.flnm || '',
        email: user.eml || '',
        phone: formattedPhoneNumber || '',
        position: user.jbcl_NM || '',
        profilePhoto: user.prfl_PHTG || '',
        isMember: user.isMember === 'Y',
        isUsed: user.isUsed === 'Y',
        department: {
          id: user.dvsn_CD || '',
          name: user.dvsn_NM || '',
          organization: {
            id: user.use_INTT_ID || '',
            name: user.companyName || ''
          }
        },
        default_work_hour: {
          id: '',
          startWorkTime: '',
          endWorkTime: '',
          workHourSet: ''
        },
        roles: ['USER'],
        remark: '',
        koreanName: '',
        khmerName: '',
        gender: '',
        edu: '',
        topikLevel: '',
        internalId: '',
        dateOfBirth: '',
        attExceptions: []
      };
    } else {
      const user = data as UserApprovalData; // Type assertion
      const formattedPhoneNumber = user.phone?.startsWith('0')
        ? user.phone
        : `0${user.phone}`;
      return {
        id: user.id || '',
        userId: user.loginId || '',
        fullName: user.fullName || '',
        email: user.email || '',
        phone: formattedPhoneNumber || '',
        position: user.position || '',
        profilePhoto: user.profilePhoto || '',
        isMember: true, // Assuming new users are always members
        isUsed: true,
        department: {
          id: user.department?.id || '',
          name: user.department?.name || '',
          organization: {
            id: user.department?.organization?.id || '',
            name: user.department?.organization?.name || ''
          }
        },
        default_work_hour: {
          id: user.default_work_hour.id || '',
          startWorkTime: user.default_work_hour.startWorkTime || '',
          endWorkTime: user.default_work_hour.endWorkTime || '',
          workHourSet: user.default_work_hour.workHourSet || ''
        },
        contract: user.contract || {},
        roles: user.roles || [],
        remark: user.remark,
        koreanName: user.koreanName,
        khmerName: user.khmerName,
        gender: user.gender,
        edu: user.edu,
        topikLevel: user.topikLevel,
        internalId: user.internalId,
        hiredDate: user.hiredDate,
        dateOfBirth: user.dateOfBirth,
        startDate: user.startDate,
        endDate: user.endDate,
        attExceptions: user.attExceptions || []
      };
    }
  };

  const refreshUserData = () => {
    userApprovalInfo();
  };

  useEffect(() => {
    const handleUserApprovalInfo = async () => {
      try {
        await userApprovalInfo();
      } catch (error) {
        showToast(`Error fetching user approval info: ${error}`);
        // console.error(error);
      } finally {
        setLoading(false);
      }
    };

    const handleNewUserInfo = async () => {
      try {
        await newUserInfo();
      } catch (error) {
        showToast(`Error fetching new user info: ${error}`);
        // console.error(error);
      } finally {
        setLoading(false);
      }
    };
    const action =
      userTypes === 'user_approval'
        ? handleUserApprovalInfo
        : handleNewUserInfo;
    action();
  }, [globalUserId, userTypes]);

  const userApprovalInfo = async () => {
    try {
      const response = await listUserMoreDetail(globalUserId);
      // console.log('listUserMoreDetail', response?.data);
      const { payload } = response?.data || {};

      if (payload) {
        const normalizedUser = normalizeUserData(payload.user, 'user_approval');
        setUserInfo(normalizedUser);

        const leaveData = payload.leaveType || {};
        setLeaveBalance({
          annual_leave_available: leaveData.annual_leave_available || 0,
          maternity_leave_available: leaveData.maternity_leave_available || 0,
          sick_leave_available: leaveData.sick_leave_available || 0,
          special_leave_available: leaveData.special_leave_available || 0,
          work_related_leave_available:
            leaveData.work_related_leave_available || 0
        });

        setManager(payload.managers || {});
      }
    } catch (error) {
      showErrorToast(error);
    }
  };

  const newUserInfo = async () => {
    try {
      const response = await getUserRequestById(globalUserId);
      const { payload } = response?.data || {};

      if (payload) {
        const normalizedUser = normalizeUserData(payload, 'user_request');

        setUserInfo(normalizedUser);

        setLeaveBalance({
          annual_leave_available: 0,
          maternity_leave_available: 0,
          sick_leave_available: 0,
          special_leave_available: 0,
          work_related_leave_available: 0
        });
      }
    } catch (error) {
      showErrorToast(error);
    }
  };

  // const handleApproveUser = async () => {
  //   try {
  //     const response = await approveUser(globalUserId);
  //     // console.log('response', response);
  //     if (response.status === 200) {
  //       showSuccessToast('User approved successfully');
  //       setTimeout(() => {
  //         router.push('/admin/ums');
  //       }, 2000); // 2-second delay
  //     }
  //   } catch (error) {
  //     showErrorToast(error);
  //   }
  // };
  const handleApproveUser = async () => {
    try {
      const userData = {
        // the sign-up request's login ID
        userId: globalUserId || userInfo.userId,
        status: 'Y',
        activeStatus: 'Y',
        use_INTT_ID: userInfo.department?.organization?.id || '',
        eml: userInfo.email,
        dvsn_NM: userInfo.department?.name || '',
        prfl_PHTG: userInfo.profilePhoto,
        jbcl_NM: userInfo.position,
        clph_NO: userInfo.phone,
        flnm: userInfo.fullName,
        dvsn_CD: userInfo.department?.id || '',
        clph_NTNL_CD: '+855',
        emp_NO: userInfo.internalId || '',
        etr_DT: new Date().toISOString().slice(0, 10).replace(/-/g, '')
      };
      const response = await approveSignupRequest(userData);
      if (response.status === 200) {
        showSuccessToast('User approved successfully');
        notifyTemporaryPassword(response.data?.payload, userInfo.fullName);
        // Refresh UMS pending count after approval
        refreshUmsPendingCount();
        setTimeout(() => {
          router.push('/admin/ums');
        }, 2000); // 2-second delay
      }
    } catch (error: any) {
      showErrorToast(apiErrorMessage(error, 'Failed to approve user'));
    }
  };

  interface InfoRowProps {
    label: string;
    value: string | React.ReactNode;
  }

  const InfoRow = ({ label, value }: InfoRowProps) => {
    return (
      <div className="mb-6">
        <p className="font-regular mb-1 text-sm text-gray-500">{label}</p>
        <p className="text-black-200 font-regular max-w-[250px] truncate">
          {String(value).trim() ? value : <>&nbsp;</>}
        </p>
      </div>
    );
  };

  // Converts date to mm/dd/yyyy format
  function formatDate(date: any) {
    // Handle null, undefined, or empty values
    if (!date || date === null || date === undefined || date === '') {
      return '';
    }

    if (!(date instanceof Date)) {
      date = new Date(date); // Convert to Date object if it's not already
    }

    // Check if the date is valid (not Invalid Date)
    if (isNaN(date.getTime())) {
      return '';
    }

    return date.toLocaleDateString('en-US', {
      month: '2-digit',
      day: '2-digit',
      year: 'numeric'
    });
  }

  // Initialize user role key and value (using the static roleLabels defined above)

  // Map user role key and value
  const listAllRole =
    userInfo.roles?.map((role: string) => ({
      key: role,
      label: roleLabels[role] || role
    })) || [];

  // Handle Update button click
  const handleUpdateClick = async () => {
    try {
      const responseAllDepartment = await findAllDepartment();
      const responseAllManager = await listAllUsers('MANAGER_ADMIN');
      const responseAllContracts = await getAllContract();

      setDepartments(responseAllDepartment.data.payload);
      setAllManagers(responseAllManager.data.payload);
      setcontracts(responseAllContracts.data.payload);

      setIsDialogOpen(true); // Open the dialog after fetching
    } catch (error) {
      showErrorToast(error);
    }
  };

  // HR: issue a temporary password for this employee
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const handleResetPasswordClick = async () => {
    if (!userInfo?.userId) return;
    if (
      !(await confirmAction(
        `Issue a new temporary password for ${
          userInfo.fullName || userInfo.userId
        }? Their current password will stop working.`
      ))
    ) {
      return;
    }
    setIsResettingPassword(true);
    try {
      const res = await resetUserPassword(userInfo.userId);
      notifyTemporaryPassword(res.data?.payload, userInfo.fullName);
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message || 'Failed to reset the password'
      );
    } finally {
      setIsResettingPassword(false);
    }
  };

  // Handle Approve button click
  const handleApproveClick = async () => {
    handleApproveUser();
  };

  const getOrdinal = (n: number) => {
    const ordinals = [
      'Second',
      'Third',
      'Fourth',
      'Fifth',
      'Sixth',
      'Seventh',
      'Eighth',
      'Ninth',
      'Tenth'
    ];
    return ordinals[n] || `${n + 1}th`;
  };
  // Accounts live in Employee Management → Accounts; /admin/ums/profile does not exist
  const accountsLink = '/admin/employees?tab=accounts';
  const breadcrumbItems = [{ title: 'Profile', link: accountsLink }];
  return (
    <>
      {loading ? (
        <DetailSkeleton lines={8} />
      ) : (
        <div className="">
          {/* Header */}
          <div className="flex items-center justify-between space-y-2">
            <h2 className="text-center">
              <span className="gradient-text mr-2">
                <span className="flex items-center gap-2 text-[#596AF4] ">
                  <BreadCrumb
                    root={{ title: 'User Management', link: accountsLink }}
                    items={breadcrumbItems}
                  />
                </span>
              </span>
            </h2>
          </div>

          <div className="flex items-center justify-between">
            {/* <h1 className="text-black-200 text-2xl font-bold text-[#596AF4] sm:text-3xl">
              Profile
            </h1> */}
            {/* <div className="flex space-x-2">
              {userTypes === 'user_approval' ? (
                <></>
              ) : (
                <>
                  <button
                    className="flex items-center space-x-2 rounded-lg bg-green-500 px-4 py-2 text-white"
                    onClick={handleApproveClick}
                  >
                    <span>{tx('Approve')}</span>
                    <Image
                      src="/tick.svg"
                      alt="approve"
                      className="h-5 w-5"
                      width={20}
                      height={20}
                    />
                  </button>
                </>
              )}

              <UpdateUserDialog
                isOpen={isDialogOpen}
                onClose={() => setIsDialogOpen(false)}
                userInfo={userInfo}
                leaveBalance={leaveBalance}
                departments={departments}
                managers={manager}
                allManagers={allManagers}
                allRole={roleAssign}
                allContract={contracts}
                onSuccess={refreshUserData}
                userType={userType}
              />
            </div> */}
          </div>
          <div className="mx-auto flex w-[60%] items-start justify-between rounded-lg border p-6 shadow-[0px_0px_10px_0px_rgba(0,0,0,0.1)]">
            <div className="flex items-center space-x-4">
              {userInfo.profilePhoto ? (
                // <Image
                //   alt="User Profile"
                //   className="h-24 w-24 rounded-full object-cover"
                //   src={userInfo.profilePhoto}
                //   style={{ objectFit: 'cover' }}
                // />
                <Image
                  alt="User Profile"
                  className="h-24 w-24  rounded-full"
                  width={192} // same as w-24
                  height={192} // same as h-24
                  src={userInfo.profilePhoto}
                  style={{ objectFit: 'cover' }}
                  unoptimized
                />
              ) : (
                // <img
                //   className="h-24 w-24 rounded-full object-cover"
                //   alt="Default Profile"
                //   src="/default_profile.png"
                // />
                <Image
                  className="h-24 w-24 rounded-full object-cover"
                  alt="Default Profile"
                  src="/default_profile.png"
                  width={96} // same as w-24
                  height={96} // same as h-24
                />
              )}
              <div>
                <h2 className="text-lg font-semibold">{userInfo.fullName}</h2>
                <p className="text-sm text-gray-500">
                  {(() => {
                    try {
                      return (
                        JSON.parse(localStorage.getItem('access') || '{}')
                          ?.companyName || ''
                      );
                    } catch {
                      return '';
                    }
                  })()}
                </p>
                <p className="text-sm text-gray-500">
                  {userInfo.department?.name}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between">
              {/* <h1 className="text-black-200 text-2xl font-bold text-[#596AF4] sm:text-3xl">
              Profile
            </h1> */}
              <div className="flex space-x-2">
                {userTypes === 'user_approval' ? (
                  <button
                    className="flex h-8 items-center space-x-2 rounded-lg bg-blue-500 px-3 py-2 text-white dark:bg-white dark:text-black"
                    onClick={handleUpdateClick}
                  >
                    <span className="text-sm">{tx('Update')}</span>
                  </button>
                ) : (
                  <></>
                )}
                {userTypes === 'user_approval' ? (
                  <button
                    className="flex h-8 items-center space-x-2 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 disabled:opacity-50 dark:text-white"
                    onClick={handleResetPasswordClick}
                    disabled={isResettingPassword}
                  >
                    {isResettingPassword ? 'Resetting...' : 'Reset password'}
                  </button>
                ) : (
                  <>
                    <button
                      className="flex items-center space-x-2 rounded-lg bg-green-500 px-4 py-2 text-white"
                      onClick={handleApproveClick}
                    >
                      <span>{tx('Approve')}</span>
                      <Image
                        src={getAssetPath('/tick.svg')}
                        alt="approve"
                        className="h-5 w-5"
                        width={20}
                        height={20}
                      />
                    </button>
                  </>
                )}

                <UpdateUserDialog
                  isOpen={isDialogOpen}
                  onClose={() => setIsDialogOpen(false)}
                  userInfo={userInfo}
                  leaveBalance={leaveBalance}
                  departments={departments}
                  managers={manager}
                  allManagers={allManagers}
                  allRole={roleAssign}
                  allContract={contracts}
                  onSuccess={refreshUserData}
                  userType={userType}
                />
              </div>
            </div>
          </div>

          {/* User Information & Additional Information */}
          <div className="mx-auto mt-1 w-[60%] gap-6">
            {/* User Information Card */}
            <Card className="rounded-lg p-8 shadow-lg dark:border">
              <div className="grid grid-cols-1 gap-x-8 md:grid-cols-3">
                <div>
                  <InfoRow label={tx('Full Name')} value={userInfo.fullName} />
                  <InfoRow label={tx('Email Address')} value={userInfo.email} />
                  <InfoRow label={tx('Phone Number')} value={userInfo.phone} />
                  <InfoRow
                    key="roles"
                    label={tx('Role')}
                    value={
                      listAllRole
                        ?.map(
                          (role: { key: string; label: string }) => role.label
                        )
                        .join(', ') || 'No roles'
                    }
                  />
                  <InfoRow
                    label={tx('Date hired/started')}
                    value={formatDate(userInfo.hiredDate) || ''}
                  />
                </div>
                <div>
                  <InfoRow label={tx('Position')} value={userInfo.position} />
                  <InfoRow
                    label={tx('Department')}
                    value={userInfo.department?.name}
                  />
                  <InfoRow
                    label={manager.length > 1 ? 'First Manager' : 'Manager'}
                    value={
                      <>
                        {manager[0]?.managerName || ''}
                        {manager.length > 1 && (
                          <Button
                            size="sm"
                            color="default"
                            className="h-8 min-w-5 bg-white text-black dark:bg-background dark:text-white"
                            onClick={() => setIsExpanded(!isExpanded)}
                          >
                            {isExpanded
                              ? `-${manager.length - 1}`
                              : `+ ${manager.length - 1}`}
                          </Button>
                        )}
                      </>
                    }
                  />
                  {/* Expanded list of additional managers */}
                  {isExpanded &&
                    manager
                      .slice(1)
                      .map((manager, index) => (
                        <InfoRow
                          key={manager.managerId}
                          label={`${getOrdinal(index)} Manager`}
                          value={manager.managerName || ''}
                        />
                      ))}
                  {/* <InfoRow
                    label={tx('Second Manager')}
                    value={manager[1]?.managerName || ''}
                  /> */}
                  {/* {manager.map((m, index) => (
                    <InfoRow
                      key={m.managerId}
                      label={`${getOrdinal(index)} Manager`}
                      value={m.managerName || ''}
                    />
                  ))} */}
                  <InfoRow
                    label={tx('Annual Leave available')}
                    value={leaveBalance?.annual_leave_available || ''}
                  />
                </div>
                <div>
                  <InfoRow
                    label={tx('Korean Name')}
                    value={userInfo.koreanName || ''}
                  />
                  <InfoRow
                    label={tx('Khmer Name')}
                    value={userInfo.khmerName || ''}
                  />
                  <InfoRow label={tx('Gender')} value={userInfo.gender || ''} />
                  <InfoRow
                    label={tx('Date of birth')}
                    value={formatDate(userInfo.dateOfBirth) || ''}
                  />
                </div>
              </div>

              <div className="mb-8 flex items-center gap-3">
                <h2 className="whitespace-nowrap text-2xl font-medium">
                  {tx('Additional Information')}
                </h2>
                <Separator className="flex-1" />
              </div>
              <div className="grid grid-cols-1 gap-x-8 md:grid-cols-12">
                <div className="md:col-span-4">
                  <InfoRow
                    label={tx('Contract')}
                    value={userInfo.contract?.name || ''}
                  />
                  <InfoRow
                    label={tx('Internal/Company ID')}
                    value={userInfo?.internalId || ''}
                  />
                  <InfoRow
                    label={tx('Work Hour')}
                    value={
                      userInfo?.default_work_hour
                        ? `${userInfo.default_work_hour.startWorkTime}-${userInfo.default_work_hour.endWorkTime}`
                        : ''
                    }
                  />
                  <InfoRow label={tx('Education')} value={userInfo.edu || ''} />
                  <InfoRow
                    label={tx('Topik Level')}
                    value={userInfo?.topikLevel || ''}
                  />
                </div>
                <div className="md:col-span-8">
                  {/* Attendance Exception Subsection */}
                  <div className="mb-6">
                    {/* <div className="mb-4 flex items-center gap-2">
                      <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                        {tx('Attendance Exception')}
                      </h3>
                    </div> */}

                    {Array.isArray(userInfo.attExceptions) &&
                    userInfo.attExceptions.length > 0 ? (
                      <div className="custom-scroll max-h-64 pr-2 ">
                        <Table className="relative text-sm">
                          <TableHeader>
                            <TableRow>
                              <TableHead className="text-xs tracking-wide">
                                {tx('Start Date')}
                              </TableHead>
                              <TableHead className="text-xs tracking-wide">
                                {tx('End Date')}
                              </TableHead>
                              <TableHead className="text-xs tracking-wide">
                                {tx('Attendance Exception Reason')}
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {userInfo.attExceptions.map(
                              (ex: any, idx: number) => (
                                <TableRow key={ex.id ?? idx}>
                                  <TableCell className="text-sm font-medium text-gray-900 dark:text-white">
                                    {formatDate(ex.startDate) || ''}
                                  </TableCell>
                                  <TableCell className="text-sm font-medium text-gray-900 dark:text-white">
                                    {formatDate(ex.endDate) || ''}
                                  </TableCell>
                                  <TableCell className="text-sm font-medium text-gray-900 dark:text-white">
                                    {ex.reason || ''}
                                  </TableCell>
                                </TableRow>
                              )
                            )}
                          </TableBody>
                        </Table>
                      </div>
                    ) : (
                      <div className="max-h-50 overflow-y-auto rounded-lg border border-gray-200 bg-gray-50 pr-2 shadow-sm dark:bg-background">
                        <Table className="relative text-sm">
                          <TableHeader>
                            <TableRow>
                              <TableHead className="text-xs uppercase tracking-wide">
                                {tx('Start Date')}
                              </TableHead>
                              <TableHead className="text-xs uppercase tracking-wide">
                                {tx('End Date')}
                              </TableHead>
                              <TableHead className="text-xs uppercase tracking-wide">
                                {tx('Attendance Exception Reason')}
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            <TableRow>
                              <TableCell colSpan={3} className="p-0 align-top">
                                <div className="flex min-h-[180px] flex-col items-center justify-center gap-2 p-6">
                                  <Image
                                    src={no_data}
                                    alt="No attendance exceptions"
                                    width={100}
                                    height={100}
                                  />
                                  <p className="text-sm text-gray-500">
                                    {tx('No attendance exceptions found')}
                                  </p>
                                </div>
                              </TableCell>
                            </TableRow>
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </Card>

            {/* Additional Information Card */}
          </div>
          {/* Profile Section */}

          {/* Leave Balances */}
          {/* <div className="mt-6 rounded-lg border p-6 shadow-lg">
            <h3 className="mb-4 text-lg font-semibold">{tx('Leave Balances')}</h3>
            <div className="grid grid-cols-2 gap-6">
              <p className="text-black-200 font-regular">
                Annual Leave Available: {leaveBalance?.annual_leave_available}
              </p>
              <p className="text-black-200 font-regular">
                Sick Leave: {leaveBalance?.sick_leave_available}
              </p>
              <p className="text-black-200 font-regular">
                Maternity Leave: {leaveBalance?.maternity_leave_available}
              </p>
              <p className="text-black-200 font-regular">
                Special Leave: {leaveBalance?.special_leave_available}
              </p>
            </div>
          </div> */}
        </div>
      )}
    </>
  );
}
