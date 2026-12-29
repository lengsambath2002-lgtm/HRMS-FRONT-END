'use client';
import { confirmAction } from '@/components/ui/confirm';
import Image from 'next/image';
import { DetailSkeleton } from '@/components/ui/skeletons';
import React, { useEffect, useState } from 'react';
import { listUserMoreDetail } from '@/features/employees/api/userManage';
import { errorMessage as apiErrorMessage } from '@/features/employees/api/management';
import toast from 'react-hot-toast';
import debounce from 'lodash.debounce';
import { CalendarRemove, Edit2, Key, TickCircle } from 'iconsax-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import PageHeader from '@/components/management/PageHeader';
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
import { refreshUmsPendingCount } from '@/lib/deviceRefresh';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDate as formatDateIn } from '@/lib/i18n/tableKm';

/** One field of the account detail: label above, value below (wraps, never cut off). */
function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  const empty =
    value === null ||
    value === undefined ||
    (typeof value === 'string' && !value.trim());
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words text-sm font-medium text-foreground">
        {empty ? '—' : value}
      </dd>
    </div>
  );
}

export default function UserManagementDetail({ param: { id, userType } }: any) {
  const { t, lang } = useI18n();
  const [userInfo, setUserInfo] = useState<any>({});
  const [leaveBalance, setLeaveBalance] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [manager, setManager] = useState<any[]>([]);
  const [departments, setDepartments] = useState([]); // Store fetched departments
  const [allManagers, setAllManagers] = useState([]); // Store fetched managers
  // Static role
  const roleAssign = ['USER', 'MANAGER_ADMIN'];
  const roleLabel = (role: string) =>
    ['HR_ADMIN', 'USER', 'MANAGER_ADMIN'].includes(role)
      ? t(`empxPeople.role.${role}`)
      : role;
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
          t('empxPeople.detail.genericError');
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
        showToast(t('empxPeople.detail.loadFailed'));
        // console.error(error);
      } finally {
        setLoading(false);
      }
    };

    const handleNewUserInfo = async () => {
      try {
        await newUserInfo();
      } catch (error) {
        showToast(t('empxPeople.detail.loadFailed'));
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
        showSuccessToast(t('empxPeople.detail.approved'));
        notifyTemporaryPassword(response.data?.payload, userInfo.fullName);
        // Refresh UMS pending count after approval
        refreshUmsPendingCount();
        setTimeout(() => {
          router.push('/admin/ums');
        }, 2000); // 2-second delay
      }
    } catch (error: any) {
      showErrorToast(
        apiErrorMessage(error, t('empxPeople.detail.approveFailed'))
      );
    }
  };

  // Converts a date to the app language ("12 Jan 2026" / Khmer month names)
  function formatDate(date: any) {
    if (!date) return '';
    const d = date instanceof Date ? date : new Date(date);
    if (isNaN(d.getTime())) return '';
    return formatDateIn(d, lang, {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  }

  const listAllRole =
    userInfo.roles?.map((role: string) => ({
      key: role,
      label: roleLabel(role)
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
        t('empxPeople.detail.resetConfirm', {
          name: userInfo.fullName || userInfo.userId
        })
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
        error?.response?.data?.message || t('empxPeople.detail.resetFailed')
      );
    } finally {
      setIsResettingPassword(false);
    }
  };

  // Handle Approve button click
  const handleApproveClick = async () => {
    handleApproveUser();
  };

  // Accounts live in Employee Management → Accounts; /admin/ums/profile does not exist
  const accountsLink = '/admin/employees?tab=accounts';
  const companyName = (() => {
    try {
      return (
        JSON.parse(localStorage.getItem('access') || '{}')?.companyName || ''
      );
    } catch {
      return '';
    }
  })();
  const back = { href: accountsLink, label: t('empxPeople.detail.back') };

  if (loading)
    return (
      <>
        <PageHeader title={t('empxPeople.detail.title')} back={back} />
        <DetailSkeleton lines={8} />
      </>
    );

  const exceptions: any[] = Array.isArray(userInfo.attExceptions)
    ? userInfo.attExceptions
    : [];

  return (
    <>
      <PageHeader
        title={userInfo.fullName || t('empxPeople.detail.title')}
        subtitle={
          [companyName, userInfo.department?.name]
            .filter(Boolean)
            .join(' · ') || undefined
        }
        back={back}
        actions={
          <div className="flex flex-col gap-2 sm:flex-row">
            {userTypes === 'user_approval' ? (
              <>
                <Button
                  onClick={handleUpdateClick}
                  className="w-full sm:w-auto"
                >
                  <Edit2 size={18} color="currentColor" aria-hidden />
                  {t('empxPeople.detail.update')}
                </Button>
                <Button
                  variant="secondary"
                  onClick={handleResetPasswordClick}
                  loading={isResettingPassword}
                  className="w-full sm:w-auto"
                >
                  {!isResettingPassword && (
                    <Key size={18} color="currentColor" aria-hidden />
                  )}
                  {isResettingPassword
                    ? t('empxPeople.detail.resetting')
                    : t('empxPeople.detail.resetPassword')}
                </Button>
              </>
            ) : (
              <Button onClick={handleApproveClick} className="w-full sm:w-auto">
                <TickCircle size={18} color="currentColor" aria-hidden />
                {t('empxPeople.detail.approve')}
              </Button>
            )}
          </div>
        }
      />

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

      <div className="mx-auto w-full max-w-4xl space-y-4 sm:space-y-6">
        {/* Who: photo, name, company, department */}
        <Card className="p-4 sm:p-5">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <Image
              alt={t('empxPeople.detail.photoAlt', {
                name: userInfo.fullName || ''
              })}
              className="h-20 w-20 shrink-0 rounded-full object-cover sm:h-24 sm:w-24"
              width={96}
              height={96}
              src={userInfo.profilePhoto || '/default_profile.png'}
              style={{ objectFit: 'cover' }}
              unoptimized={!!userInfo.profilePhoto}
            />
            <div className="min-w-0">
              <h2 className="break-words text-lg font-semibold text-foreground">
                {userInfo.fullName}
              </h2>
              {companyName && (
                <p className="break-words text-sm text-muted-foreground">
                  {companyName}
                </p>
              )}
              {userInfo.department?.name && (
                <p className="break-words text-sm text-muted-foreground">
                  {userInfo.department.name}
                </p>
              )}
            </div>
          </div>
        </Card>

        {/* Profile */}
        <Card>
          <CardHeader>
            <CardTitle>{t('empxPeople.detail.profile')}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
              <InfoRow
                label={t('empxPeople.detail.fullName')}
                value={userInfo.fullName}
              />
              <InfoRow
                label={t('empxPeople.detail.email')}
                value={userInfo.email}
              />
              <InfoRow
                label={t('empxPeople.detail.phone')}
                value={userInfo.phone}
              />
              <InfoRow
                label={t('empxPeople.detail.role')}
                value={
                  listAllRole
                    ?.map((role: { key: string; label: string }) => role.label)
                    .join(', ') || t('empxPeople.detail.noRoles')
                }
              />
              <InfoRow
                label={t('empxPeople.detail.hired')}
                value={formatDate(userInfo.hiredDate)}
              />
              <InfoRow
                label={t('empxPeople.detail.position')}
                value={userInfo.position}
              />
              <InfoRow
                label={t('empxPeople.detail.department')}
                value={userInfo.department?.name}
              />
              <div className="min-w-0">
                <InfoRow
                  label={
                    manager.length > 1
                      ? t('empxPeople.detail.managerN', { n: 1 })
                      : t('empxPeople.detail.manager')
                  }
                  value={manager[0]?.managerName || ''}
                />
                {manager.length > 1 && (
                  <Button
                    variant="link"
                    size="sm"
                    className="mt-1 h-auto px-0 py-1"
                    aria-expanded={isExpanded}
                    onClick={() => setIsExpanded(!isExpanded)}
                  >
                    {isExpanded
                      ? t('empxPeople.detail.hideManagers')
                      : t('empxPeople.detail.showManagers', {
                          n: manager.length - 1
                        })}
                  </Button>
                )}
              </div>
              {isExpanded &&
                manager
                  .slice(1)
                  .map((m, index) => (
                    <InfoRow
                      key={m.managerId ?? index}
                      label={t('empxPeople.detail.managerN', { n: index + 2 })}
                      value={m.managerName || ''}
                    />
                  ))}
              <InfoRow
                label={t('empxPeople.detail.annualLeft')}
                value={
                  leaveBalance?.annual_leave_available
                    ? String(leaveBalance.annual_leave_available)
                    : ''
                }
              />
              <InfoRow
                label={t('empxPeople.detail.koreanName')}
                value={userInfo.koreanName || ''}
              />
              <InfoRow
                label={t('empxPeople.detail.khmerName')}
                value={userInfo.khmerName || ''}
              />
              <InfoRow
                label={t('empxPeople.detail.gender')}
                value={userInfo.gender || ''}
              />
              <InfoRow
                label={t('empxPeople.detail.dateOfBirth')}
                value={formatDate(userInfo.dateOfBirth)}
              />
            </dl>
          </CardContent>
        </Card>

        {/* Additional information */}
        <Card>
          <CardHeader>
            <CardTitle>{t('empxPeople.detail.additional')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <dl className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
              <InfoRow
                label={t('empxPeople.detail.contract')}
                value={userInfo.contract?.name || ''}
              />
              <InfoRow
                label={t('empxPeople.detail.internalId')}
                value={userInfo?.internalId || ''}
              />
              <InfoRow
                label={t('empxPeople.detail.workHour')}
                value={
                  userInfo?.default_work_hour?.startWorkTime
                    ? `${userInfo.default_work_hour.startWorkTime}–${userInfo.default_work_hour.endWorkTime}`
                    : ''
                }
              />
              <InfoRow
                label={t('empxPeople.detail.education')}
                value={userInfo.edu || ''}
              />
              <InfoRow
                label={t('empxPeople.detail.topik')}
                value={userInfo?.topikLevel || ''}
              />
            </dl>

            <section aria-labelledby="ums-exceptions" className="space-y-3">
              <h3
                id="ums-exceptions"
                className="text-sm font-semibold text-foreground"
              >
                {t('empxPeople.detail.exceptions')}
              </h3>
              {exceptions.length === 0 ? (
                <EmptyState
                  compact
                  icon={<CalendarRemove size={32} color="currentColor" />}
                  title={t('empxPeople.detail.noExceptions')}
                  className="rounded-2xl border border-border"
                />
              ) : (
                <ul className="divide-y divide-border rounded-2xl border border-border">
                  {exceptions.map((ex: any, idx: number) => (
                    <li
                      key={ex.id ?? idx}
                      className="grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)] sm:gap-4"
                    >
                      <div>
                        <span className="text-xs text-muted-foreground sm:sr-only">
                          {t('empxPeople.detail.start')}:{' '}
                        </span>
                        <span className="text-sm tabular-nums text-foreground">
                          {formatDate(ex.startDate) || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-xs text-muted-foreground sm:sr-only">
                          {t('empxPeople.detail.end')}:{' '}
                        </span>
                        <span className="text-sm tabular-nums text-foreground">
                          {formatDate(ex.endDate) || '—'}
                        </span>
                      </div>
                      <div className="break-words text-sm text-secondary-fg">
                        <span className="text-xs text-muted-foreground sm:sr-only">
                          {t('empxPeople.detail.reason')}:{' '}
                        </span>
                        {ex.reason || '—'}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
