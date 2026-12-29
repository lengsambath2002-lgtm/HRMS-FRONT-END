'use client';
import { useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import {
  UserData,
  UserCellRenderer,
  roleLabels
} from '@/features/employees/components/user-table/UserCell';
import {
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
  Button,
  DropdownTrigger,
  Dropdown,
  DropdownMenu,
  DropdownItem,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter
} from '@nextui-org/react';
import { Switch } from '@/components/ui/switch';
import { ArrowDown2, DocumentDownload, More } from 'iconsax-react';
import { downloadExcel } from '@/lib/api/excel';
import { Button as UiButton } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { NativeSelect } from '@/components/ui/select';
import { Banner } from '@/components/ui/banner';
import { StatusTabs } from '@/features/requests/components/requestRows';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/pagination/Pagination';
import { SearchBox } from '@/components/lists/RequestFilters';
import { cn } from '@/lib/utils';
import { showToast } from '@/features/leave/api/leaveManage';
import toast from 'react-hot-toast';
import { resetAuthCount, resetAuthCounts } from '@/features/auth/api/signin';
import { useSelector } from 'react-redux';
import { RootState } from '@/app/service/Redux/store/store';
import { SetAnnualLeaveModal } from '@/features/leave/components/SetAnnualLeaveModal';
import {
  AssignRoles,
  syncUser,
  removeUserByLoginId
} from '@/features/employees/api/userManage';
import { refreshUmsPendingCount } from '@/lib/deviceRefresh';
import { findAllDepartment } from '@/features/org/api/department';
import { getRoles, getPositions } from '@/features/employees/api/getRoles';
import {
  removeUserRequest,
  approveSignupRequest,
  approveSignupRequests,
  BatchResult,
  notifyTemporaryPassword,
  removeAuth
} from '@/lib/api/ihttp';
import { errorMessage as apiErrorMessage } from '@/features/employees/api/management';
import { confirmAction } from '@/components/ui/confirm';
import {
  availableCheckAttendance,
  toggleMultipleDevice
} from '@/features/attendance/api/attendances';
import { Skeleton } from '@/components/ui/skeleton';
import { Loading } from '@/components/ui/skeletons';
import ApprovalModal from '@/features/org/components/ApproveLineManager';
import { useUserSession } from '@/features/auth/api/UserSession';
import { useI18n } from '@/lib/i18n/LanguageProvider';

/**
 * Accounts table columns (was app/mock/mock_table.tsx). `name` stays English: it is the Excel
 * export header. The screen shows t('empxSum.col.<uid>').
 */
const UMS_COLUMNS = [
  { name: 'NAME', uid: 'id', sortable: true },
  { name: 'ID CARD', uid: 'internalId', sortable: true },
  { name: 'DEPARTMENT', uid: 'department', sortable: true },
  { name: 'POSITION', uid: 'position', sortable: true },
  { name: 'MANAGER', uid: 'manager', sortable: true },
  { name: 'WORK TIME', uid: 'workTime', sortable: true },
  { name: 'UPDATE BY', uid: 'updatedBy', sortable: true },
  { name: 'UPDATE DATE', uid: 'updatedAt', sortable: true },
  { name: 'ACTIONS', uid: 'actions' }
];
const UMS_SEARCH_COLUMNS = UMS_COLUMNS.map((c) => c.uid);
const ROLE_KEYS = ['HR_ADMIN', 'USER', 'MANAGER_ADMIN'];

/** The server takes at most this many items per batch call (BatchResults.MAX_ITEMS). */
const BATCH_MAX = 200;

/**
 * Sends a batch in sequential calls of at most BATCH_MAX items and merges the per-item results in
 * request order. If the first call fails nothing was done, so its error is thrown; if a later call
 * fails, the items of that call are reported as failed with its error (earlier calls already ran).
 */
async function runInChunks<T>(
  items: T[],
  idOf: (item: T) => string,
  send: (chunk: T[]) => Promise<{ data?: { payload?: BatchResult[] } }>,
  failedText = 'Failed.'
): Promise<BatchResult[]> {
  const out: BatchResult[] = [];
  for (let i = 0; i < items.length; i += BATCH_MAX) {
    const chunk = items.slice(i, i + BATCH_MAX);
    try {
      const res = await send(chunk);
      out.push(...(res?.data?.payload || []));
    } catch (error) {
      if (i === 0) throw error;
      const msg = apiErrorMessage(error, failedText);
      chunk.forEach((item) =>
        out.push({ id: idOf(item), ok: false, error: msg })
      );
    }
  }
  return out;
}

/**
 * Accounts table (HR): sign-up requests, approved accounts and locked accounts.
 * Rendered by UserAccountsPanel on /admin/employees?tab=accounts; a row opens /admin/ums/[id].
 */
export const UserClient = ({
  listType,
  setIsReload,
  isLoadingFetchData,
  refreshData
}: {
  listType: {
    uid: any[];
    newUsersInfo: any[];
    lockedUsersInfo: any[];
    type: 'ums';
  };
  isLoadingFetchData: boolean;
  setIsReload: React.Dispatch<React.SetStateAction<boolean>>;
  refreshData?: () => void;
}) => {
  const { t } = useI18n();
  // Role names in the current language (unknown roles show their code)
  const roleName = (key: string) =>
    ROLE_KEYS.includes(key) ? t(`empxSum.role.${key}`) : roleLabels[key] || key;
  const formatRoles = (roles: string | string[]) =>
    (Array.isArray(roles) ? roles : roles ? [roles] : [])
      .map(roleName)
      .filter(Boolean)
      .join(', ');

  // uid stand for user approval info, newUsersInfo stand for new users info, lockedUsersInfo for locked accounts
  const { uid, newUsersInfo, lockedUsersInfo } = listType;

  const [userIdList, setUserIdList] = useState<Set<any>>(new Set());

  const hasData = listType?.uid?.length > 0;

  const userRoles = useSelector((state: RootState) => state.usersLMS.userRole);

  // 1. Initialize activeTab based on existing data
  const [activeTab, setActiveTab] = useState(() => {
    return newUsersInfo && newUsersInfo.length > 0
      ? 'user_request'
      : 'user_approval';
  });
  const [dataUser, setDataUser] = useState(
    activeTab === 'user_request' ? newUsersInfo : uid
  );

  // 2. Update dataUser whenever activeTab or relevant data changes
  useEffect(() => {
    if (activeTab === 'user_approval') {
      setDataUser(uid);
    } else if (activeTab === 'user_request') {
      setDataUser(newUsersInfo);
    } else if (activeTab === 'unlock_user') {
      setDataUser(lockedUsersInfo);
    }
  }, [activeTab, uid, newUsersInfo, lockedUsersInfo]);

  useEffect(() => {
    if (newUsersInfo && newUsersInfo.length > 0) {
      // If there are new requests and user is on approval tab, switch to requests
      if (activeTab === 'user_approval') {
        setActiveTab('user_request');
      }
    } else {
      // No new requests: always show Users tab
      setActiveTab('user_approval');
    }
  }, [newUsersInfo]);

  // 4. Handle manual tab change
  const handleTabChange = (tabName: string) => {
    setActiveTab(tabName);
    setSelectedKeys(new Set()); // optional: clear multi-selects
    // Reset department filter when switching tabs
    setSelectedDepartment('Departments');
  };

  const data: any = dataUser;

  const [isModifyAssignRoleOpen, setisModifyAssignRoleOpen] = useState(false);
  const [isApprovalOpen, setIsApprovalOpen] = useState(false);
  const [mode, setMode] = useState<'assign' | 'update'>('assign');
  const [isUpdateUserModalOpen, setIsUpdateUserModalOpen] = useState(false);
  const roleAssign = ['USER', 'MANAGER_ADMIN'];
  const [isRemoveUserModalOpen, setIsRemoveUserModalOpen] = useState(false);
  const [isAnnualLeaveModalOpen, setIsAnnualLeaveModalOpen] = useState(false);
  const [selectedUserForAnnualLeave, setSelectedUserForAnnualLeave] =
    useState<any>(null);
  const [selectedUsersForAnnualLeave, setSelectedUsersForAnnualLeave] =
    useState<any[]>([]);
  const [isBasePosition, setIsBastPosition] = useState('');
  // Current role when Assign Role modal was opened (for display only)
  const [assignRoleCurrentRole, setAssignRoleCurrentRole] = useState<
    string | string[]
  >('');
  // When true, hide current role from display in Assign Role modal (user clicked ✕ on current)
  const [assignRoleHideCurrent, setAssignRoleHideCurrent] = useState(false);
  const [selectedRemoveLoginId, setSelectedRemoveLoginId] =
    useState<string>('');
  const [selectedUserToRemove, setSelectedUserToRemove] = useState<any>(null);
  const [isSelectUserId, setIsSelectUserId] = useState('');
  /*state Loading*/
  const [isLoadingBtn, setLoadingBtn] = useState(false);

  // Table header columns
  const columns = UMS_COLUMNS;
  const router = useRouter();

  const [filterValue, setFilterValue] = React.useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [approveLoading, setApproveLoading] = useState(false);
  const [userLoadingStates, setUserLoadingStates] = useState<{
    [key: string]: boolean;
  }>({});

  // Helper functions for individual user loading states
  const setUserLoading = (userId: string, loading: boolean) => {
    setUserLoadingStates((prev) => ({
      ...prev,
      [userId]: loading
    }));
  };

  const getUserLoading = (userId: string) => {
    return userLoadingStates[userId] || false;
  };

  const [selectedKeys, setSelectedKeys] = React.useState<Set<string>>(
    new Set([])
  );
  const { userSessionCustom } = useUserSession();
  const useInttId = userSessionCustom?.use_intt_id;

  const [rowsPerPage, setRowsPerPage] = React.useState(10);

  const [sortDescriptor, setSortDescriptor] = React.useState<any>({
    column: 'age',
    direction: 'ascending'
  });

  const [selectedDepartment, setSelectedDepartment] = useState('Departments');
  const [departments, setDepartments] = useState<any[]>([]);
  const [isLoadingDepartments, setIsLoadingDepartments] = useState(false);
  const [hasAttemptedFetchDepartments, setHasAttemptedFetchDepartments] =
    useState(false);
  // Role filtering state
  const [selectedRole, setSelectedRole] = useState('All Roles');
  const [selectedPosition, setSelectedPosition] = useState('All Positions');
  const [availableRoles, setAvailableRoles] = useState([
    { key: 'All Roles', label: 'Roles' }
  ]);
  const [isLoadingRoles, setIsLoadingRoles] = useState(false);
  // Position filtering state
  const [availablePositions, setAvailablePositions] = useState([
    { key: 'All Positions', label: 'Positions' }
  ]);
  const [isLoadingPositions, setIsLoadingPositions] = useState(false);

  // Fetch roles for UMS
  useEffect(() => {
    const fetchRoles = async () => {
      if (availableRoles.length === 1) {
        setIsLoadingRoles(true);
        try {
          const response = await getRoles();
          const rolesData = response?.data?.payload || [];
          // Map API response to our format
          const mappedRoles = [
            { key: 'All Roles', label: 'Roles' },
            ...rolesData.map((role: any) => ({
              key: role,
              label: roleLabels[role] || role
            }))
          ];
          setAvailableRoles(mappedRoles);
        } catch (error) {
          // Fallback to default roles if API fails
          setAvailableRoles([
            { key: 'All Roles', label: 'Roles' },
            { key: 'USER', label: 'User' },
            { key: 'MANAGER_ADMIN', label: 'Manager' },
            { key: 'HR_ADMIN', label: 'HR Admin' }
          ]);
        } finally {
          setIsLoadingRoles(false);
        }
      }
    };
    fetchRoles();
  }, [availableRoles.length]);

  // Fetch positions for UMS
  useEffect(() => {
    const fetchPositions = async () => {
      if (availablePositions.length === 1) {
        setIsLoadingPositions(true);
        try {
          const response = await getPositions();
          const positionsData = response?.data?.payload || [];
          // Map API response to our format
          const mappedPositions = [
            { key: 'All Positions', label: 'Positions' },
            ...positionsData.map((position: any) => ({
              key: position,
              label: position
            }))
          ];

          setAvailablePositions(mappedPositions);
        } catch (error) {
          // Fallback to extracting from current data if API fails
          const uniquePositions = Array.from(
            new Set(
              data
                ?.map((user: any) => user.position)
                .filter((position: any) => position && position.trim() !== '')
            )
          ).sort() as string[];

          const fallbackPositions = [
            { key: 'All Positions', label: 'Positions' },
            ...uniquePositions.map((position: string) => ({
              key: position,
              label: position
            }))
          ];
          setAvailablePositions(fallbackPositions);
        } finally {
          setIsLoadingPositions(false);
        }
      }
    };
    fetchPositions();
  }, [availablePositions.length, data]);

  // Fetch departments when component mounts or when refreshData is called
  useEffect(() => {
    const fetchDepartments = async () => {
      if (isLoadingDepartments || hasAttemptedFetchDepartments) return; // Prevent concurrent fetches and retries on failure
      setIsLoadingDepartments(true);
      setHasAttemptedFetchDepartments(true);
      try {
        const response = await findAllDepartment();
        setDepartments(response.data.payload);
      } catch (error) {
        console.error('Error fetching departments:', error);
        // Don't retry on failure - stop here
      } finally {
        setIsLoadingDepartments(false);
      }
    };

    // Reset attempt flag when refreshData changes (allows retry on explicit refresh)
    if (refreshData) {
      setHasAttemptedFetchDepartments(false);
    }

    // Only HR_ADMIN can filter by department
    if (
      userRoles &&
      userRoles.includes('HR_ADMIN') &&
      departments.length === 0 &&
      !isLoadingDepartments &&
      !hasAttemptedFetchDepartments
    ) {
      fetchDepartments();
    }
  }, [userRoles, refreshData]);

  const [page, setPage] = React.useState(1);

  //Handle assign role to user
  const handleAssignPosition = (reNewRole: any) => {
    if (typeof reNewRole === 'object' && reNewRole !== null) {
      const selectedPosition = reNewRole.value || reNewRole;
      setIsBastPosition(selectedPosition.currentKey);
    } else {
      setIsBastPosition(reNewRole);
    }
  };

  //Handle assign role
  const handleAssigneRole = (user: any) => {
    const user_id = user.id;
    const ass_role = user.id.role;
    const rolesArray = Array.isArray(ass_role)
      ? ass_role
      : ass_role
      ? [ass_role]
      : [];
    setIsBastPosition(Array.isArray(ass_role) ? ass_role[0] : ass_role);
    setAssignRoleCurrentRole(rolesArray.length ? rolesArray : '');
    setAssignRoleHideCurrent(false);
    setIsSelectUserId(user_id.loginId);
    setisModifyAssignRoleOpen(true);
  };

  // Open remove user modal (UMS)
  const handleOpenRemoveUser = (user: any) => {
    const loginId = user?.id?.loginId || user?.loginId || '';
    if (!loginId) return;
    setSelectedRemoveLoginId(loginId);
    setSelectedUserToRemove(user);
    setIsRemoveUserModalOpen(true);
  };

  // Open annual leave modal (UMS)
  const handleSetAnnualLeave = (user: any) => {
    // Clear multiple users state when switching to single user mode
    setSelectedUsersForAnnualLeave([]);
    setSelectedUserForAnnualLeave(user);
    setIsAnnualLeaveModalOpen(true);
  };
  // Open annual leave modal for multiple users (UMS)
  const handleSetAnnualLeaveBulk = () => {
    if (selectedKeys.size === 0) {
      showToast(t('empxSum.selectUser'));
      return;
    }
    // Clear single user state when switching to bulk mode
    setSelectedUserForAnnualLeave(null);
    // Get selected users from the current data
    const selectedUsers = sortedItems.filter((item) => {
      const loginId = item?.id?.loginId;
      return selectedKeys.has(loginId);
    });
    setSelectedUsersForAnnualLeave(selectedUsers);
    setIsAnnualLeaveModalOpen(true);
  };

  // Confirm remove user (UMS)
  const handleConfirmRemoveUser = async () => {
    setIsLoading(true);
    try {
      await removeUserByLoginId(selectedRemoveLoginId);
      await removeUserRequest(selectedRemoveLoginId);
      await removeAuth(selectedRemoveLoginId);
      toast.success(t('empxSum.removed'));
      setIsRemoveUserModalOpen(false);
      setSelectedUserToRemove(null);
      setIsLoading(false);
      setIsReload(true);
    } catch (e) {
      setIsLoading(false);
      toast.error(t('empxSum.removeFailed'));
    }
  };

  // Handle close modal
  const handleClose = () => {
    setisModifyAssignRoleOpen(false);
  };

  // Handle attendance visibility toggle
  const handleToggleAttendanceVisibility = async (user: any) => {
    try {
      const userId = user.id?.id;
      const currentValue = user.id?.availableChecking;
      const availableChecking = currentValue === 'Y' ? 'N' : 'Y';
      await availableCheckAttendance({
        userId: userId,
        availableChecking: availableChecking
      });
      toast.success(
        availableChecking === 'Y' ? t('empxSum.webOn') : t('empxSum.webOff')
      );
      setIsReload(true);
    } catch (error) {
      toast.error(t('empxSum.webFailed'));
    }
  };

  // Handle multiple device access toggle
  const handleToggleMultipleDevice = async (user: any) => {
    try {
      const userId = user.id?.id;
      const currentValue = user.id?.multiDevices;
      const multiDevice = currentValue === 'OFF' ? 'ON' : 'OFF';
      await toggleMultipleDevice({
        userId: userId,
        allowMultipleDevice: multiDevice
      });
      toast.success(
        multiDevice === 'ON' ? t('empxSum.multiOn') : t('empxSum.multiOff')
      );
      setIsReload(true);
    } catch (error) {
      toast.error(t('empxSum.multiFailed'));
    }
  };
  // Build roles to assign:
  // - If user hid current role (assignRoleHideCurrent): assign only the new selected role (replace).
  // - Otherwise: current role(s) + newly selected (add new to existing).
  const getRolesToAssign = (): string[] => {
    if (assignRoleHideCurrent) {
      return isBasePosition ? [isBasePosition] : [];
    }
    const current = assignRoleCurrentRole
      ? Array.isArray(assignRoleCurrentRole)
        ? assignRoleCurrentRole
        : [assignRoleCurrentRole]
      : [];
    const withNew = isBasePosition ? [...current, isBasePosition] : current;
    return [...new Set(withNew.filter(Boolean))];
  };

  //update on page user management
  const handleOnAssignPosition = async () => {
    setIsLoading(true);
    try {
      const rolesToAssign = getRolesToAssign();
      if (rolesToAssign.length === 0) {
        toast.error(t('empxSum.selectRole'));
        setIsLoading(false);
        return;
      }
      const response = await AssignRoles([isSelectUserId], rolesToAssign);
      toast.success(t('empxSum.roleUpdated'));
      setIsLoading(false);
      setisModifyAssignRoleOpen(false);
      refreshData?.();
      setIsReload?.(true);
      return response;
    } catch (e: any) {
      setIsLoading(false);
      showToast(apiErrorMessage(e, t('empxSum.roleFailed')));
      return e;
    }
  };

  // Bulk role assignment for multiple users
  const handleBulkRoleAssignment = async () => {
    if (selectedKeys.size === 0) {
      toast.error(t('empxSum.selectUser'));
      return;
    }
    setIsLoading(true);
    try {
      const selectedUsers = data?.filter((user: any) =>
        selectedKeys.has(user.id?.loginId)
      );
      const loginIds = selectedUsers.map((user: any) => user.id.loginId);
      const rolesToAssign = getRolesToAssign();
      if (rolesToAssign.length === 0) {
        toast.error(t('empxSum.selectRole'));
        setIsLoading(false);
        return;
      }
      await AssignRoles(loginIds, rolesToAssign);
      toast.success(t('empxSum.roleUpdated'));
      setisModifyAssignRoleOpen(false);
      setSelectedKeys(new Set());
      refreshData?.();
      setIsReload?.(true);
    } catch (error: any) {
      toast.error(apiErrorMessage(error, t('empxSum.roleFailed')));
    } finally {
      setIsLoading(false);
    }
  };

  // The body POST /v1/auth/approve-request(s) takes for one sign-up request
  const approvalBody = (userInfo: any) => {
    const originalData = userInfo.id;
    return {
      // the sign-up request's login ID
      userId: originalData?.loginId || originalData?.userId,
      status: 'Y',
      activeStatus: 'Y',
      use_INTT_ID: originalData?.use_INTT_ID || useInttId,
      eml: originalData?.eml,
      dvsn_NM: originalData?.dvsn_NM || userInfo.department,
      prfl_PHTG: originalData?.prfl_PHTG || '',
      // 'Staff' when the request has no position (the list shows "—")
      jbcl_NM: originalData?.jbcl_NM || userInfo.position || 'Staff',
      clph_NO: originalData?.clph_NO,
      flnm: originalData?.flnm,
      dvsn_CD: originalData?.dvsn_CD || 'DEFAULT_DEPT',
      clph_NTNL_CD: '+855',
      emp_NO: originalData?.emp_NO || userInfo.internalId || '',
      etr_DT: new Date().toISOString().slice(0, 10).replace(/-/g, '')
    };
  };

  // Handle single user approval
  const handleApproveUser = async (userInfo: any, showToast = true) => {
    const userId = userInfo.id?.userId;
    setUserLoading(userId, true);
    try {
      const userData = approvalBody(userInfo);

      const approveRes = await approveSignupRequest(userData);
      // Temporary password: emailed to the employee, or shown here if email failed
      notifyTemporaryPassword(approveRes?.data?.payload, userData.flnm);

      if (showToast) {
        toast.success(t('empxSum.approved'));
      }
      if (refreshData) refreshData();
      setIsReload(true);
      // Refresh UMS pending count after approval
      refreshUmsPendingCount();
    } catch (error: any) {
      if (showToast) {
        toast.error(apiErrorMessage(error, t('empxSum.approveFailed')));
      }
      throw error;
    } finally {
      setUserLoading(userId, false);
    }
  };

  // Reject a sign-up request: the request is deleted and no employee is created
  const handleRejectUser = async (userInfo: any) => {
    const loginId = userInfo.id?.loginId || userInfo.id?.userId;
    const name = userInfo.id?.flnm || loginId;
    if (
      !(await confirmAction(t('signupReq.rejectConfirm', { name }), {
        title: t('signupReq.rejectTitle'),
        confirmLabel: t('signupReq.reject')
      }))
    )
      return;
    setUserLoading(userInfo.id?.userId, true);
    try {
      await removeUserRequest(loginId);
      toast.success(t('signupReq.rejected', { name }));
      if (refreshData) refreshData();
      setIsReload(true);
      refreshUmsPendingCount();
    } catch (error: any) {
      toast.error(apiErrorMessage(error, t('signupReq.rejectFailed')));
    } finally {
      setUserLoading(userInfo.id?.userId, false);
    }
  };

  // Handle bulk user approval: POST /v1/auth/approve-requests (200 per call); each request is approved on its own
  const handleBulkApproveUsers = async () => {
    setApproveLoading(true);
    try {
      const selectedUsers = dataUser.filter((user: any) => {
        const loginId = user.id?.userId;
        return selectedKeys.has(loginId);
      });
      if (!selectedUsers.length) return;
      const bodies = selectedUsers.map(approvalBody);
      const results = await runInChunks(
        bodies,
        (b) => b.userId,
        approveSignupRequests,
        t('empxSum.failed')
      );
      const failed: string[] = [];
      results.forEach((r, i) => {
        const name = bodies[i]?.flnm || r.id;
        if (r.ok) notifyTemporaryPassword(r.result, name);
        else failed.push(`${name} (${r.error || '?'})`);
      });
      const okCount = results.filter((r) => r.ok).length;
      if (okCount > 0) {
        toast.success(
          t('signupReq.bulkApproved', {
            ok: String(okCount),
            total: String(results.length)
          })
        );
        setSelectedKeys(new Set());
        if (refreshData) refreshData();
        setIsReload(true);
        refreshUmsPendingCount();
      }
      if (failed.length) {
        toast.error(
          t('signupReq.bulkApproveFailed', { list: failed.join('; ') }),
          {
            duration: 8000
          }
        );
      }
    } catch (error: any) {
      toast.error(apiErrorMessage(error, t('signupReq.bulkFailed')));
    } finally {
      setApproveLoading(false);
    }
  };

  // Handle single user reset
  const handleResetUser = async (userInfo: any, showToast = true) => {
    const userId = userInfo?.id?.loginId;
    setUserLoading(userId, true);
    try {
      const loginId = userInfo?.id?.loginId;

      await resetAuthCount(loginId);

      if (showToast) {
        toast.success(t('empxSum.unlocked'));
      }
      // Remove this user from the current list
      setDataUser((prev: any[]) =>
        Array.isArray(prev)
          ? prev.filter((u: any) => {
              const uBiz = u?.id?.loginId;
              return uBiz !== loginId;
            })
          : prev
      );
      setIsReload(true);
      // Refresh UMS pending count after unlock
      refreshUmsPendingCount();
    } catch (error: any) {
      if (showToast) {
        toast.error(t('empxSum.unlockFailed'));
      }
      throw error;
    } finally {
      setUserLoading(userId, false);
    }
  };

  // Handle bulk user reset: POST /v1/auth/reset-locks (200 per call); each account is unlocked on its own
  const handleBulkResetUsers = async () => {
    setApproveLoading(true);
    try {
      const selectedUsers = dataUser.filter((user: any) => {
        const loginId = user.id?.loginId;
        return selectedKeys.has(loginId);
      });
      if (!selectedUsers.length) return;
      const ids: string[] = selectedUsers.map((u: any) => u.id?.loginId);
      const results = await runInChunks(
        ids,
        (id) => id,
        resetAuthCounts,
        t('empxSum.failed')
      );
      const nameOf = (id: string) =>
        selectedUsers.find((u: any) => u.id?.loginId === id)?.id?.flnm || id;
      const unlocked = new Set(results.filter((r) => r.ok).map((r) => r.id));
      const failed = results
        .filter((r) => !r.ok)
        .map((r) => `${nameOf(r.id)} (${r.error || '?'})`);
      if (unlocked.size > 0) {
        toast.success(
          t('signupReq.bulkUnlocked', {
            ok: String(unlocked.size),
            total: String(results.length)
          })
        );
        setSelectedKeys(new Set());
        // drop the unlocked accounts from the current list
        setDataUser((prev: any[]) =>
          Array.isArray(prev)
            ? prev.filter((u: any) => !unlocked.has(u?.id?.loginId))
            : prev
        );
        setIsReload(true);
        refreshUmsPendingCount();
      }
      if (failed.length) {
        toast.error(
          t('signupReq.bulkUnlockFailed', { list: failed.join('; ') }),
          {
            duration: 8000
          }
        );
      }
    } catch (error: any) {
      toast.error(apiErrorMessage(error, t('signupReq.bulkFailed')));
    } finally {
      setApproveLoading(false);
    }
  };

  const handleClick = (value: any) => {
    // Do not navigate/open detail when in Unlock user or Request tab
    if (activeTab === 'unlock_user' || activeTab === 'user_request') {
      return;
    }
    const uid = value?.id;
    const id = activeTab === 'user_approval' ? uid?.id : uid?.userId;
    router.push(`/admin/ums/${id}?user_type=${activeTab}`);
  };

  const hasSearchFilter = Boolean(filterValue);

  // Define a table header
  const headerColumns = columns;

  const filteredItems = React.useMemo(() => {
    let filteredUsers: any = [...(data || [])];
    const initialVisibleColumns = UMS_SEARCH_COLUMNS;

    if (hasSearchFilter) {
      filteredUsers = filteredUsers.filter((user: any) => {
        return initialVisibleColumns.some((column: any) => {
          if (!isNaN(Number(filterValue))) {
            return false;
          }
          // Skip firstManager and secondManager columns from search
          if (
            column === 'internal_id' ||
            column === 'internalId' ||
            column === 'manager' ||
            column === 'updatedBy' ||
            column === 'updatedAt' ||
            column === 'workTime' ||
            column === 'position'
          ) {
            return false;
          }

          if (column === 'id' && typeof user[column] === 'object') {
            const userObj = user[column];
            return (
              userObj?.name
                ?.toLowerCase()
                .includes(filterValue.toLowerCase()) ||
              userObj?.department?.name
                ?.toLowerCase()
                .includes(filterValue.toLowerCase()) ||
              userObj?.email
                ?.toLowerCase()
                .includes(filterValue.toLowerCase()) ||
              userObj?.flnm
                ?.toLowerCase()
                .includes(filterValue.toLowerCase()) ||
              userObj?.eml?.toLowerCase().includes(filterValue.toLowerCase())
            );
          } else if (user[column] && typeof user[column] === 'string') {
            return user[column]
              .toLowerCase()
              .includes(filterValue.toLowerCase());
          }
          return false;
        });
      });
    }

    // Apply department filtering
    if (selectedDepartment !== 'Departments') {
      filteredUsers = filteredUsers.filter((user: any) => {
        // Handle both object and string department formats
        const userDepartment =
          typeof user.department === 'object'
            ? user.department?.name || ''
            : user.department || '';
        return userDepartment === selectedDepartment;
      });
    }

    // Apply role filtering
    if (selectedRole !== 'All Roles') {
      filteredUsers = filteredUsers.filter((user: any) => {
        const userRoles = user.role || [];
        // Handle both array and string role formats
        if (Array.isArray(userRoles)) {
          return userRoles.includes(selectedRole);
        } else if (typeof userRoles === 'string') {
          return userRoles === selectedRole;
        }
        return false;
      });
    }
    // Apply position filtering
    if (selectedPosition !== 'All Positions') {
      filteredUsers = filteredUsers.filter((user: any) => {
        const userPosition = user.position || '';
        return userPosition === selectedPosition;
      });
    }
    return filteredUsers;
  }, [
    data,
    filterValue,
    hasSearchFilter,
    selectedDepartment,
    selectedRole,
    selectedPosition
  ]);
  const items = React.useMemo(() => {
    const start = (page - 1) * rowsPerPage;
    const end = start + rowsPerPage;

    return filteredItems.slice(start, end);
  }, [page, filteredItems, rowsPerPage]);

  const sortedItems = React.useMemo(() => {
    return [...items].sort((a, b) => {
      const first = a[sortDescriptor.column];
      const second = b[sortDescriptor.column];
      const cmp = first < second ? -1 : first > second ? 1 : 0;

      return sortDescriptor.direction === 'descending' ? -cmp : cmp;
    });
  }, [sortDescriptor, items]);

  useEffect(() => {
    const maxPages = Math.ceil(filteredItems.length / rowsPerPage);
    if (page > maxPages) {
      setPage(maxPages > 0 ? maxPages : 1);
    }
  }, [filteredItems, page, rowsPerPage]);

  const pages = Math.ceil(filteredItems.length / rowsPerPage);

  const renderCell = React.useCallback(
    (user: UserData, columnKey: string | number) => {
      const cellValue = user[columnKey];

      switch (columnKey) {
        case 'id':
          return (
            <div className="">
              <UserCellRenderer
                userData={cellValue}
                type="ums"
                activeTab={activeTab}
              />
            </div>
          );
        case 'department': {
          // Handle both object and string department formats
          const departmentName =
            typeof user.department === 'object'
              ? user.department?.name || '-'
              : user.department || '-';
          return (
            <p className="break-words text-sm text-foreground">
              {departmentName}
            </p>
          );
        }
        case 'position':
          return cellValue || '—';
        case 'manager': {
          const manager = user.id.managerUserDto?.managers || [];
          const firstManager = manager[0]?.managerName ?? '-';
          const count = manager.length > 1 ? manager.length - 1 : 0;
          const userObject = user.id; // This is the full user object
          const userLoginId = userObject?.loginId || userObject?.id;

          return (
            <>
              <div className="relative inline-block">
                <span>{firstManager}</span>
                {count > 0 && (
                  <Button
                    size="sm"
                    color="default"
                    variant="light"
                    className="h-8 min-w-8 text-foreground"
                    onClick={(e) => {
                      e.stopPropagation();
                      // Open ApprovalModal to update this user's managers
                      if (userLoginId) {
                        setUserIdList(new Set([userLoginId]));
                        setMode('update');
                        setIsApprovalOpen(true);
                      }
                    }}
                  >
                    +{count}
                  </Button>
                )}
              </div>
            </>
          );
        }
        case 'actions': {
          const rowName =
            user?.id?.flnm || user?.id?.name || user?.id?.loginId || '';
          const menuTrigger = (
            <DropdownTrigger>
              <Button
                isIconOnly
                radius="full"
                variant="light"
                className="h-10 w-10 min-w-10 text-secondary-fg"
                aria-label={t('empxSum.rowActions', { name: rowName })}
              >
                <More size={20} color="currentColor" aria-hidden />
              </Button>
            </DropdownTrigger>
          );
          if (activeTab === 'unlock_user') {
            return (
              <div className="relative flex items-center gap-2">
                <Dropdown>
                  {menuTrigger}
                  <DropdownMenu aria-label={t('common.actions')}>
                    <DropdownItem
                      key={'unlock-user'}
                      onPress={() => handleResetUser(user)}
                    >
                      {t('empxSum.unlock')}
                    </DropdownItem>
                    <DropdownItem
                      key={'remove-user'}
                      className="text-danger"
                      color="danger"
                      onPress={() => handleOpenRemoveUser(user)}
                    >
                      {t('empxSum.remove')}
                    </DropdownItem>
                  </DropdownMenu>
                </Dropdown>
              </div>
            );
          } else if (activeTab === 'user_request') {
            const userId = user?.id?.userId;
            const isUserLoading = getUserLoading(userId);
            return (
              <div className="relative flex flex-wrap items-center gap-2">
                <UiButton
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    handleApproveUser(user);
                  }}
                  loading={isUserLoading}
                >
                  {t('signupReq.approve')}
                </UiButton>
                <UiButton
                  size="sm"
                  variant="danger-outline"
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    handleRejectUser(user);
                  }}
                  disabled={isUserLoading}
                >
                  {t('signupReq.reject')}
                </UiButton>
              </div>
            );
          }
          // Default dots menu for other UMS tabs
          return (
            <div className="relative flex items-center justify-start gap-2">
              <Dropdown>
                {menuTrigger}
                <DropdownMenu
                  aria-label={t('common.actions')}
                  variant="flat"
                  className="min-w-[260px]"
                >
                  {/* <DropdownItem
                      key={''}
                      onPress={() => {
                        const userObject = user.id;
                        const userLoginId =
                          userObject?.loginId || userObject?.id;
                        handleEditAssignManager(user);
                        setMode('update');
                      }}
                      className="text-default-700 hover:text-default-900"
                    >
                      Update Manager
                    </DropdownItem> */}
                  <DropdownItem
                    key="set-role"
                    onPress={() => handleAssigneRole(user)}
                  >
                    {t('empxSum.setRole')}
                  </DropdownItem>
                  <DropdownItem
                    key="set-annual-leave"
                    onPress={() => handleSetAnnualLeave(user)}
                  >
                    {t('empxSum.setAnnualLeave')}
                  </DropdownItem>
                  <DropdownItem
                    key="divider-1"
                    isReadOnly
                    className="my-1 h-px cursor-default bg-border p-0"
                    textValue=""
                  >
                    <span className="block h-px w-full" />
                  </DropdownItem>

                  <DropdownItem
                    key="toggle-attendance"
                    className="flex cursor-default items-center justify-between"
                    textValue={t('empxSum.allowWebCheckin')}
                    onPress={() => {}}
                  >
                    <div className="flex w-full items-center justify-between gap-3">
                      <span className="text-sm">
                        {t('empxSum.allowWebCheckin')}
                      </span>
                      <Switch
                        aria-label={t('empxSum.allowWebCheckin')}
                        color="success"
                        checked={user.id?.availableChecking === 'Y'}
                        onCheckedChange={() =>
                          handleToggleAttendanceVisibility(user)
                        }
                      />
                    </div>
                  </DropdownItem>
                  <DropdownItem
                    key="toggle-multiple-device"
                    className="flex cursor-default items-center justify-between"
                    textValue={t('empxSum.allowMultiDevice')}
                    onPress={() => {}}
                  >
                    <div className="flex w-full items-center justify-between gap-3">
                      <span className="text-sm">
                        {t('empxSum.allowMultiDevice')}
                      </span>
                      <Switch
                        aria-label={t('empxSum.allowMultiDevice')}
                        color="success"
                        checked={user.id?.multiDevices === 'ON'}
                        onCheckedChange={() => handleToggleMultipleDevice(user)}
                      />
                    </div>
                  </DropdownItem>
                  <DropdownItem
                    key="divider-2"
                    isReadOnly
                    className="my-1 h-px cursor-default bg-border p-0"
                    textValue=""
                  >
                    <span className="block h-px w-full" />
                  </DropdownItem>

                  {/* Remove Item */}
                  <DropdownItem
                    key="remove-user"
                    onPress={() => handleOpenRemoveUser(user)}
                    className="text-danger"
                    color="danger"
                  >
                    {t('empxSum.remove')}
                  </DropdownItem>
                </DropdownMenu>
              </Dropdown>
            </div>
          );
        }
        default:
          // Ensure we never render an object directly
          if (typeof cellValue === 'object' && cellValue !== null) {
            return String(
              cellValue.id || cellValue.name || JSON.stringify(cellValue)
            );
          }
          return cellValue;
      }
    },
    [activeTab, selectedKeys, sortedItems, approveLoading, userLoadingStates, t]
  );

  const onRowsPerPageChange = React.useCallback((e: any) => {
    setRowsPerPage(Number(e.target.value));
    setPage(1);
  }, []);

  const onSearchChange = React.useCallback((value: any) => {
    if (value) {
      setFilterValue(value);
      setPage(1);
    } else {
      setFilterValue('');
    }
  }, []);

  const months = [
    'jan',
    'feb',
    'mar',
    'apr',
    'may',
    'jun',
    'jul',
    'aug',
    'sep',
    'oct',
    'nov',
    'dec'
  ];
  const handleDownload = () => {
    // File name carries today's date: ums_<dd mon yyyy>~<dd mon yyyy>.xlsx
    const today = new Date(new Date().toISOString().split('T')[0]);
    const formatDateToLocal = (date: Date) => {
      const day = String(date.getDate()).padStart(2, '0');
      const month = months[date.getMonth()];
      const year = date.getFullYear();
      return `${day} ${month} ${year}`;
    };
    const todayStr = formatDateToLocal(today);
    const fileName = `ums_${todayStr}~${todayStr}.xlsx`;

    // Only the ticked users when some are selected
    let dataToDownload = filteredItems;
    if (selectedKeys.size > 0) {
      dataToDownload = filteredItems.filter((item: any) => {
        const itemId = String(item.id?.loginId || item.staticId);
        return selectedKeys.has(itemId);
      });
    }
    // Map field names to the column titles for the Excel header
    const mapping: { [key: string]: string } = {};
    columns.forEach((column: any) => {
      mapping[column.uid] = column.name;
    });

    const mappedData = dataToDownload.map((row: any) => {
      const item = { ...row, id: row.id?.name || row.id };
      const mappedItem: { [key: string]: any } = {};
      Object.keys(item).forEach((key) => {
        const displayName = mapping[key] || key;
        mappedItem[displayName] = item[key];
      });
      return mappedItem;
    });

    downloadExcel(mappedData, fileName);
  };

  /* ----- function handle sync user -----*/
  const handleSyncUser = async () => {
    setLoadingBtn(true);
    try {
      const response = await syncUser();
      if (response.status === 200) {
        setLoadingBtn(false);
        toast.success(t('empxSum.synced'));
      }
      refreshData?.();
      setIsReload?.(true);
      setIsUpdateUserModalOpen(false);
    } catch (error) {
      toast.error(t('empxSum.syncFailed'));
    } finally {
      setLoadingBtn(false);
    }
  };

  const isHR = userRoles.includes('HR_ADMIN');
  const requestCount = newUsersInfo?.length || 0;
  const lockedCount = lockedUsersInfo?.length || 0;

  // Opens Assign Role for the ticked users (one user: shows their current role)
  const openBulkAssignRole = () => {
    if (selectedKeys.size === 1) {
      const selectedUser = data?.find((user: any) =>
        selectedKeys.has(user.id?.loginId)
      );
      if (selectedUser) {
        const rawRole = selectedUser.id?.role ?? selectedUser.role;
        const currentRole = Array.isArray(rawRole) ? rawRole[0] : rawRole || '';
        const rolesArray = Array.isArray(rawRole)
          ? rawRole
          : rawRole
          ? [rawRole]
          : [];
        setIsBastPosition(currentRole);
        setAssignRoleCurrentRole(rolesArray.length ? rolesArray : '');
        setIsSelectUserId(selectedUser.id?.loginId || '');
      }
    } else {
      setAssignRoleCurrentRole('');
    }
    setAssignRoleHideCurrent(false);
    setisModifyAssignRoleOpen(true);
  };

  // Opens Assign Manager for the ticked users
  const openBulkAssignManager = () => {
    const selectedUsers = data?.filter((user: any) => {
      const loginId = user.id?.loginId;
      return selectedKeys.has(loginId);
    });
    setUserIdList(new Set(selectedUsers.map((user: any) => user.id.loginId)));
    setMode('assign');
    setIsApprovalOpen(true);
  };

  const topContent = (
    <div className="space-y-3 pb-3">
      {isHR && (
        <>
          {/* the account list's status: one strong control with counts (as on Employees) */}
          <StatusTabs
            label={t('ums.tabs')}
            value={
              activeTab as 'user_request' | 'user_approval' | 'unlock_user'
            }
            onChange={handleTabChange}
            options={[
              {
                key: 'user_request',
                label: t('empm.acc.requests'),
                count: requestCount
              },
              {
                key: 'user_approval',
                label: t('empm.acc.accounts'),
                count: uid?.length || 0
              },
              {
                key: 'unlock_user',
                label: t('empm.acc.locked'),
                count: lockedCount
              }
            ]}
          />
          {/* sign-ups waiting stand out while another list is shown */}
          {requestCount > 0 && activeTab !== 'user_request' && (
            <Banner
              tone="warning"
              action={
                <UiButton
                  size="sm"
                  onClick={() => handleTabChange('user_request')}
                >
                  {t('empm.review')}
                </UiButton>
              }
            >
              {requestCount === 1
                ? t('empm.acc.waitingOne')
                : t('empm.acc.waiting', { n: requestCount })}
            </Banner>
          )}
        </>
      )}

      <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
        <SearchBox
          value={filterValue}
          onChange={onSearchChange}
          label={t('empxSum.search')}
          placeholder={t('empxSum.searchPlaceholder')}
          className="lg:w-72"
        />

        {/* Filter by department, role and position - only HR can filter (quiet native selects) */}
        {isHR && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:flex lg:items-center">
            <NativeSelect
              aria-label={t('empxSum.filterDepartment')}
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value)}
              wrapperClassName="min-w-0 lg:w-48"
            >
              <option value="Departments">{t('empxSum.allDepartments')}</option>
              {departments.map((department: any) => (
                <option key={department.id} value={department.name}>
                  {department.name}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              aria-label={t('empxSum.filterRole')}
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              disabled={isLoadingRoles}
              wrapperClassName="min-w-0 lg:w-40"
            >
              {availableRoles.map((role) => (
                <option key={role.key} value={role.key}>
                  {role.key === 'All Roles'
                    ? isLoadingRoles
                      ? t('common.loading')
                      : t('empxSum.allRoles')
                    : roleName(role.key)}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              aria-label={t('empxSum.filterPosition')}
              value={selectedPosition}
              onChange={(e) => setSelectedPosition(e.target.value)}
              disabled={isLoadingPositions}
              wrapperClassName="min-w-0 lg:w-48"
            >
              {availablePositions.map((position) => (
                <option key={position.key} value={position.key}>
                  {position.key === 'All Positions'
                    ? isLoadingPositions
                      ? t('common.loading')
                      : t('empxSum.allPositions')
                    : position.label}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
          {/* Bulk action for the Request and Locked tabs when users are selected */}
          {(activeTab === 'user_request' || activeTab === 'unlock_user') &&
            selectedKeys.size > 0 &&
            isHR && (
              <UiButton
                size="sm"
                onClick={
                  activeTab === 'user_request'
                    ? handleBulkApproveUsers
                    : handleBulkResetUsers
                }
                loading={approveLoading}
              >
                {activeTab === 'user_request'
                  ? t('empxSum.approveAll')
                  : t('empxSum.unlockAll')}
                <span className="tabular-nums">({selectedKeys.size})</span>
              </UiButton>
            )}

          {/* Bulk actions on approved accounts */}
          {isHR && activeTab === 'user_approval' && (
            <>
              <UiButton
                size="sm"
                onClick={handleSetAnnualLeaveBulk}
                disabled={selectedKeys.size === 0}
              >
                {t('empxSum.setAnnualLeave')}
              </UiButton>
              <UiButton
                size="sm"
                onClick={openBulkAssignRole}
                disabled={selectedKeys.size === 0}
              >
                {t('empxSum.assignRole')}
              </UiButton>
              <UiButton
                size="sm"
                variant="secondary"
                onClick={openBulkAssignManager}
                disabled={selectedKeys.size === 0}
              >
                {t('empxSum.assignManager')}
              </UiButton>
              <UiButton
                size="sm"
                variant="secondary"
                onClick={() => setIsUpdateUserModalOpen(true)}
                loading={isLoadingBtn}
              >
                {t('empxSum.sync')}
              </UiButton>
            </>
          )}

          <IconButton
            variant="secondary"
            label={t('download.excel')}
            icon={<DocumentDownload size={20} color="currentColor" />}
            onClick={() => handleDownload()}
          />
        </div>
      </div>
    </div>
  );

  // Shared loading UI for the tables: placeholder rows under the header
  const tableLoadingContent = React.useMemo(
    () => (
      <Loading className="divide-y divide-border">
        {Array.from({ length: 8 }).map((_, r) => (
          <div key={r} className="flex items-center gap-6 px-3 py-3">
            {Array.from({ length: 6 }).map((_, c) => (
              <Skeleton
                key={c}
                className={c === 0 ? 'h-4 flex-1' : 'h-4 max-w-[70%] flex-1'}
              />
            ))}
          </div>
        ))}
      </Loading>
    ),
    []
  );

  const handleOnSelectChange = (keys: any) => {
    // Handle "select all" from the header checkbox
    if (keys === 'all') {
      // Respect current filters (department, role, position, search, status)
      const allKeys = new Set<string>(
        filteredItems.map((user: any) => user.id?.loginId || user.id?.userId)
      );
      if (
        selectedKeys.size === allKeys.size &&
        [...selectedKeys].every((key) => allKeys.has(key))
      ) {
        setSelectedKeys(new Set());
        setUserIdList(new Set());
      } else {
        setSelectedKeys(allKeys);
        // `userIdList` should mirror the currently selected user ids
        setUserIdList(new Set(allKeys));
      }
    } else if (keys instanceof Set) {
      setSelectedKeys(keys);
      if (keys.size === 0) {
        setUserIdList(new Set());
      } else {
        const newNumbers = new Set<any>();
        keys.forEach((key: any) => {
          newNumbers.add(key);
        });
        setUserIdList(newNumbers);
      }
    } else {
      // Handle other formats
      const keySet = new Set(Array.isArray(keys) ? keys : [keys]);
      setSelectedKeys(keySet);
      setUserIdList(keySet);
    }
  };

  const bottomContentV2 =
    filteredItems.length > 0 ? (
      <Pagination
        page={page}
        pages={pages}
        rowsPerPage={rowsPerPage}
        totalRecords={filteredItems.length}
        setPage={setPage}
        onRowsPerPageChange={(rows) =>
          onRowsPerPageChange({ target: { value: String(rows) } })
        }
      />
    ) : null;

  const emptyContent = <EmptyState title={t('empxSum.noResults')} />;

  // Ticks or unticks one row (phone cards); same path as the table's checkboxes
  const toggleRow = (key: string) => {
    const next = new Set(selectedKeys);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    handleOnSelectChange(next);
  };

  // Phone (< md): one card per account instead of the 9-column table
  const phoneList = isLoadingFetchData ? (
    tableLoadingContent
  ) : sortedItems.length === 0 ? (
    emptyContent
  ) : (
    <ul className="space-y-3">
      {sortedItems.map((item: any) => {
        const key = item.id?.loginId || item.id?.userId || item.uid;
        const name = item.id?.flnm || item.id?.name || key;
        const canOpen = activeTab === 'user_approval';
        const selected = selectedKeys.has(key);
        return (
          <li
            key={key}
            className={cn(
              'relative rounded-2xl border border-border bg-background p-4',
              selected && 'border-primary bg-primary-soft'
            )}
          >
            {canOpen && (
              <button
                type="button"
                onClick={() => handleClick(item)}
                aria-label={t('empxSum.openDetail', { name })}
                className="absolute inset-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              />
            )}
            <div className="flex items-start gap-3">
              <label className="relative z-10 -m-2 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-primary"
                  checked={selected}
                  onChange={() => toggleRow(key)}
                  aria-label={t('empxSum.selectRow', { name })}
                />
              </label>
              <div className="min-w-0 flex-1">
                <UserCellRenderer
                  userData={item.id}
                  type="ums"
                  activeTab={activeTab}
                />
              </div>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              {(
                [
                  'internalId',
                  'department',
                  'position',
                  'manager',
                  'workTime'
                ] as const
              ).map((col) => (
                <div key={col} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">
                    {t(`empxSum.col.${col}`)}
                  </dt>
                  <dd
                    className={cn(
                      'break-words text-secondary-fg',
                      col === 'manager' && 'relative z-10'
                    )}
                  >
                    {renderCell(item, col) || '—'}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="relative z-10 mt-3 flex justify-end">
              {renderCell(item, 'actions')}
            </div>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      {isHR && (
        <div>
          {topContent}
          <div className="md:hidden">{phoneList}</div>
          <div className="custom-scroll sticky-header-table hidden overflow-x-auto rounded-2xl border border-border md:block">
            <Table
              selectionMode="multiple"
              aria-label={t('ums.tabs')}
              isHeaderSticky
              removeWrapper
              className="w-full"
              classNames={{
                th: 'first:px-3 first:rounded-none last:rounded-none px-2 text-start h-10 text-xs font-semibold text-secondary-fg bg-table-header',
                thead: '[&>tr]:first:rounded-none [&>tr]:first:shadow-none',
                td: 'first:px-3 px-2 text-start text-sm'
              }}
              bottomContentPlacement="outside"
              selectedKeys={selectedKeys}
              sortDescriptor={sortDescriptor}
              topContentPlacement="outside"
              bottomContent={isLoadingFetchData ? tableLoadingContent : <></>}
              onSelectionChange={handleOnSelectChange}
              onSortChange={setSortDescriptor}
              onRowAction={(key) => {
                // Navigate to detail page when row is clicked
                if (!isLoadingFetchData) {
                  const item = sortedItems.find(
                    (item) => item.id?.userId === key
                  );
                  if (item) {
                    handleClick(item);
                  }
                }
              }}
            >
              <TableHeader columns={headerColumns}>
                {(column: any) => (
                  <TableColumn key={column.uid} allowsSorting={column.sortable}>
                    {t(`empxSum.col.${column.uid}`)}
                  </TableColumn>
                )}
              </TableHeader>
              <TableBody
                style={{
                  opacity: isLoadingFetchData ? 0 : 1,
                  pointerEvents: isLoadingFetchData ? 'none' : 'auto'
                }}
                emptyContent={
                  !isLoadingFetchData &&
                  (!hasData || hasSearchFilter || sortedItems.length === 0)
                    ? emptyContent
                    : null
                }
                items={sortedItems.map((item, index) => ({
                  ...item,
                  rowIndex: index
                }))} // inject rowIndex manually
              >
                {(itemList) => (
                  <TableRow
                    className={
                      itemList.rowIndex % 2 === 0
                        ? 'bg-background'
                        : 'bg-canvas'
                    }
                    key={
                      itemList.id?.loginId ||
                      itemList.id?.userId ||
                      itemList.uid
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Tab') {
                        e.stopPropagation();
                      }
                    }}
                  >
                    {(columnKey) => (
                      <TableCell
                        className={`${
                          activeTab === 'unlock_user' ||
                          activeTab === 'user_request'
                            ? 'cursor-default'
                            : 'cursor-pointer'
                        }`}
                        key={columnKey}
                        onClick={() =>
                          !isLoadingFetchData && handleClick(itemList)
                        }
                        tabIndex={columnKey === 'actions' ? 0 : -1}
                      >
                        {!isLoadingFetchData
                          ? renderCell(itemList, columnKey)
                          : null}
                      </TableCell>
                    )}
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
          {bottomContentV2 && (
            <div className="bottom-0 z-sticky bg-background pt-4 max-md:static md:sticky">
              {bottomContentV2}
            </div>
          )}
        </div>
      )}

      {isModifyAssignRoleOpen && (
        <Modal
          isOpen={isModifyAssignRoleOpen}
          onOpenChange={(open) => {
            if (!open) {
              setAssignRoleCurrentRole('');
              setAssignRoleHideCurrent(false);
            }
            setisModifyAssignRoleOpen(open);
          }}
          size="md"
          placement="auto"
          scrollBehavior="inside"
        >
          <ModalContent>
            <>
              <ModalHeader className="text-lg font-semibold text-foreground">
                {t('empxSum.assignRole')}
              </ModalHeader>
              <ModalBody>
                <Dropdown>
                  <DropdownTrigger>
                    <Button
                      variant="bordered"
                      className="min-h-10 w-full justify-between px-3 text-left font-normal"
                      endContent={
                        <ArrowDown2
                          size={16}
                          color="currentColor"
                          className="shrink-0 text-muted-foreground"
                          aria-hidden
                        />
                      }
                    >
                      <span className="truncate text-foreground">
                        {assignRoleCurrentRole || isBasePosition
                          ? (() => {
                              const primaryCurrent = Array.isArray(
                                assignRoleCurrentRole
                              )
                                ? assignRoleCurrentRole[0]
                                : assignRoleCurrentRole;
                              const hasNewRoleSelected =
                                isBasePosition &&
                                primaryCurrent !== isBasePosition;
                              const showCurrent =
                                assignRoleCurrentRole && !assignRoleHideCurrent;
                              // A small "✕" inside the trigger (a nested <button> is not allowed there)
                              const removeChip = (
                                label: string,
                                onRemove: () => void
                              ) => (
                                <span
                                  role="button"
                                  tabIndex={0}
                                  className="ml-0.5 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-gray-100 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5"
                                  onMouseDown={(e) => {
                                    e.stopPropagation();
                                    e.preventDefault();
                                  }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    e.preventDefault();
                                    onRemove();
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.stopPropagation();
                                      e.preventDefault();
                                      onRemove();
                                    }
                                  }}
                                  aria-label={label}
                                >
                                  ✕
                                </span>
                              );
                              return (
                                <>
                                  {showCurrent && (
                                    <span className="inline-flex items-center gap-0.5">
                                      {formatRoles(assignRoleCurrentRole)}
                                      {removeChip(
                                        t('empxSum.hideCurrentRole'),
                                        () => setAssignRoleHideCurrent(true)
                                      )}
                                    </span>
                                  )}
                                  {showCurrent && hasNewRoleSelected && ' , '}
                                  {(hasNewRoleSelected ||
                                    (!showCurrent && isBasePosition)) && (
                                    <span className="inline-flex items-center gap-0.5">
                                      {roleName(isBasePosition)}
                                      {removeChip(
                                        t('empxSum.removeSelectedRole'),
                                        () => setIsBastPosition('')
                                      )}
                                    </span>
                                  )}
                                </>
                              );
                            })()
                          : t('empxSum.rolePlaceholder')}
                      </span>
                    </Button>
                  </DropdownTrigger>
                  <DropdownMenu
                    aria-label={t('empxSum.roleMenu')}
                    selectedKeys={
                      isBasePosition ? new Set([isBasePosition]) : new Set()
                    }
                    selectionMode="single"
                    onSelectionChange={(keys) => {
                      const key = Array.from(keys as Set<string>)[0];
                      if (key) handleAssignPosition({ currentKey: key });
                    }}
                  >
                    {roleAssign.map((positionType: string) => (
                      <DropdownItem
                        key={positionType}
                        textValue={roleName(positionType)}
                      >
                        {roleName(positionType)}
                      </DropdownItem>
                    ))}
                  </DropdownMenu>
                </Dropdown>
              </ModalBody>
              <ModalFooter>
                <UiButton variant="secondary" onClick={handleClose}>
                  {t('common.cancel')}
                </UiButton>
                <UiButton
                  onClick={
                    selectedKeys.size > 0
                      ? handleBulkRoleAssignment
                      : handleOnAssignPosition
                  }
                  loading={isLoading}
                >
                  {t('empxSum.assign')}
                </UiButton>
              </ModalFooter>
            </>
          </ModalContent>
        </Modal>
      )}

      {/* Remove User (UMS) */}
      {isRemoveUserModalOpen && (
        <Modal
          isOpen={isRemoveUserModalOpen}
          onOpenChange={(open) => {
            if (!open) {
              setIsRemoveUserModalOpen(false);
              setSelectedUserToRemove(null);
            }
          }}
          size="md"
          placement="auto"
          scrollBehavior="inside"
        >
          <ModalContent>
            <>
              <ModalHeader className="text-lg font-semibold text-foreground">
                {t('empxSum.removeTitle')}
              </ModalHeader>
              <ModalBody>
                <p className="break-words text-sm text-secondary-fg">
                  {(() => {
                    const name =
                      selectedUserToRemove?.id?.name ||
                      selectedUserToRemove?.id?.flnm ||
                      selectedUserToRemove?.fullName;
                    return name
                      ? t('empxSum.removeBody', { name })
                      : t('empxSum.removeBodyNoName');
                  })()}
                </p>
              </ModalBody>
              <ModalFooter>
                <UiButton
                  variant="secondary"
                  onClick={() => {
                    setIsRemoveUserModalOpen(false);
                    setSelectedUserToRemove(null);
                  }}
                >
                  {t('common.cancel')}
                </UiButton>
                <UiButton
                  variant="danger"
                  onClick={handleConfirmRemoveUser}
                  loading={isLoading}
                >
                  {t('empxSum.remove')}
                </UiButton>
              </ModalFooter>
            </>
          </ModalContent>
        </Modal>
      )}

      <ApprovalModal
        userIdList={userIdList}
        setUserIdList={setUserIdList}
        isOpen={isApprovalOpen}
        setIsOpen={setIsApprovalOpen}
        mode={mode}
        onSuccess={() => {
          // Refresh data after successful manager assignment/update
          if (refreshData) {
            refreshData();
          }
          setIsReload(true);
        }}
      />

      <SetAnnualLeaveModal
        isOpen={isAnnualLeaveModalOpen}
        setIsOpen={setIsAnnualLeaveModalOpen}
        user={selectedUserForAnnualLeave}
        users={selectedUsersForAnnualLeave}
        setIsReload={setIsReload}
      />

      {/* Update User Modal */}
      <Modal
        isOpen={isUpdateUserModalOpen}
        onOpenChange={setIsUpdateUserModalOpen}
        placement="auto"
        scrollBehavior="inside"
      >
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader className="text-lg font-semibold text-foreground">
                {t('empxSum.syncTitle')}
              </ModalHeader>

              <ModalBody className="space-y-1 text-sm">
                <p className="font-medium text-foreground">
                  {t('empxSum.syncConfirm')}
                </p>
                <p className="text-muted-foreground">{t('empxSum.syncHint')}</p>
              </ModalBody>

              <ModalFooter>
                <UiButton variant="secondary" onClick={onClose}>
                  {t('common.cancel')}
                </UiButton>
                <UiButton onClick={handleSyncUser} loading={isLoadingBtn}>
                  {t('empxSum.sync')}
                </UiButton>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  );
};
