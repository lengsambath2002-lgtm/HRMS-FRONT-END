'use client';
import { useRouter } from 'next/navigation';
import React, { useEffect, useState, useRef } from 'react';
import {
  UserData,
  UserCellRenderer,
  formatAssignRoleCurrentDisplay,
  roleLabels
} from '@/features/employees/components/user-table/UserCell';
import {
  Tab,
  Tabs,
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
  Input,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Select,
  SelectItem
} from '@nextui-org/react';
import { Switch } from '@/components/ui/switch';
import { VerticalDotsIcon } from '@/components/tables/table/VerticalDotsIcon';
import { SearchIcon } from '@/components/tables/table/SearchIcon';
import {
  ChevronDownIcon,
  ChevronDownIconbold
} from '@/components/tables/table/ChevronDownIcon';
import { listConfigs } from '@/app/mock/mock_table';
import { downloadExcel } from '@/lib/api/excel';
import Image from 'next/image';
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
import { Loader2 } from 'lucide-react';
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
import { tableLabel } from '@/lib/i18n/tableKm';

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
  send: (chunk: T[]) => Promise<{ data?: { payload?: BatchResult[] } }>
): Promise<BatchResult[]> {
  const out: BatchResult[] = [];
  for (let i = 0; i < items.length; i += BATCH_MAX) {
    const chunk = items.slice(i, i + BATCH_MAX);
    try {
      const res = await send(chunk);
      out.push(...(res?.data?.payload || []));
    } catch (error) {
      if (i === 0) throw error;
      const msg = apiErrorMessage(error, 'Failed.');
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
  // Khmer column headers and filter labels when Khmer is selected
  const { lang, t } = useI18n();
  const tl = (label: any) => tableLabel(label, lang);
  const no_data = require('@/public/no_data.svg').default;

  // uid stand for user approval info, newUsersInfo stand for new users info, lockedUsersInfo for locked accounts
  const { uid, newUsersInfo, lockedUsersInfo } = listType;
  const config = listConfigs.ums;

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
  const columns = config.columns;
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

  const [selectedLabel, setSelectedLabel] = useState<any>('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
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

  const dropdownRef = useRef<HTMLDivElement>(null);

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

  // Click anywhere to closed select Leave Type dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    }

    if (dropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    } else {
      document.removeEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [dropdownOpen]);

  // Handle selected Items per page
  const handleSelect = (value: number, label = value.toString()) => {
    onRowsPerPageChange({ target: { value: value.toString() } }); // Call with synthetic event
    setSelectedLabel(label);
    setDropdownOpen(false);
  };

  // Set default rows per page when component mounts
  React.useEffect(() => {
    handleSelect(10, '10'); // Default to 10 rows
  }, []);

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
      showToast('Please select at least one user');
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
      toast.success('User removed successfully');
      setIsRemoveUserModalOpen(false);
      setSelectedUserToRemove(null);
      setIsLoading(false);
      setIsReload(true);
    } catch (e) {
      setIsLoading(false);
      toast.error('Failed to remove user');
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
        `Attendance button visibility changed to ${
          availableChecking === 'Y' ? 'Enabled' : 'Disabled'
        }`
      );
      setIsReload(true);
    } catch (error) {
      toast.error('Failed to update attendance visibility');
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
        `Multiple device access ${
          multiDevice === 'ON' ? 'enabled' : 'disabled'
        }`
      );
      setIsReload(true);
    } catch (error) {
      toast.error('Failed to update multiple device access');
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
        toast.error('Please select a role');
        setIsLoading(false);
        return;
      }
      const response = await AssignRoles([isSelectUserId], rolesToAssign);
      toast.success('Update User Role Successfully');
      setIsLoading(false);
      setisModifyAssignRoleOpen(false);
      refreshData?.();
      setIsReload?.(true);
      return response;
    } catch (e: any) {
      setIsLoading(false);
      showToast(apiErrorMessage(e, 'Failed to assign role'));
      return e;
    }
  };

  // Bulk role assignment for multiple users
  const handleBulkRoleAssignment = async () => {
    if (selectedKeys.size === 0) {
      toast.error('Please select at least one user');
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
        toast.error('Please select a role');
        setIsLoading(false);
        return;
      }
      await AssignRoles(loginIds, rolesToAssign);
      toast.success('Update User Role Successfully');
      setisModifyAssignRoleOpen(false);
      setSelectedKeys(new Set());
      refreshData?.();
      setIsReload?.(true);
    } catch (error: any) {
      toast.error(apiErrorMessage(error, 'Failed to assign role'));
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
      jbcl_NM: originalData?.jbcl_NM || userInfo.position,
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
        toast.success('User approved successfully');
      }
      if (refreshData) refreshData();
      setIsReload(true);
      // Refresh UMS pending count after approval
      refreshUmsPendingCount();
    } catch (error: any) {
      if (showToast) {
        toast.error(apiErrorMessage(error, 'Failed to approve user'));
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
        approveSignupRequests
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
        toast.success('User lock reset successfully');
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
        toast.error('Failed to reset lock');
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
      const results = await runInChunks(ids, (id) => id, resetAuthCounts);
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
    const { initialVisibleColumns } = config;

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
            <p className="text-[14px] font-normal text-black dark:text-white">
              {departmentName}
            </p>
          );
        }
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
                    className="h-8 min-w-5 text-black dark:text-white"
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
          if (activeTab === 'unlock_user') {
            return (
              <div className="relative flex items-center justify-center gap-2">
                <Dropdown className="border-1 border-default-200 bg-background">
                  <DropdownTrigger>
                    <Button
                      isIconOnly
                      radius="full"
                      size="sm"
                      variant="light"
                      aria-label={t('common.actions')}
                    >
                      <VerticalDotsIcon
                        className="text-default-400"
                        width={undefined}
                        height={undefined}
                      />
                    </Button>
                  </DropdownTrigger>
                  <DropdownMenu>
                    <DropdownItem
                      key={'unlock-user'}
                      onPress={() => handleResetUser(user)}
                    >
                      Unlock
                    </DropdownItem>
                    <DropdownItem
                      key={'remove-user'}
                      onPress={() => handleOpenRemoveUser(user)}
                    >
                      Remove
                    </DropdownItem>
                  </DropdownMenu>
                </Dropdown>
              </div>
            );
          } else if (activeTab === 'user_request') {
            const userId = user?.id?.userId;
            const isUserLoading = getUserLoading(userId);
            return (
              <div className="relative flex items-center justify-center gap-2">
                <button
                  className="flex h-7 items-center space-x-2 rounded-lg bg-green-500 px-4 py-2 text-white"
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    handleApproveUser(user);
                  }}
                  disabled={isUserLoading}
                >
                  {isUserLoading ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    t('signupReq.approve')
                  )}
                </button>
                <button
                  className="flex h-7 items-center rounded-lg border border-red-200 px-4 py-2 text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:hover:bg-red-950"
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    handleRejectUser(user);
                  }}
                  disabled={isUserLoading}
                >
                  {t('signupReq.reject')}
                </button>
              </div>
            );
          }
          // Default dots menu for other UMS tabs
          return (
            <div className="relative flex items-center justify-start gap-2">
              <Dropdown>
                <DropdownTrigger>
                  <Button
                    isIconOnly
                    radius="full"
                    size="sm"
                    variant="light"
                    className="h-8 w-8 min-w-0 hover:bg-default-100"
                    aria-label={t('common.actions')}
                  >
                    <VerticalDotsIcon
                      className="text-default-500"
                      width={20}
                      height={20}
                    />
                  </Button>
                </DropdownTrigger>
                <DropdownMenu
                  aria-label="User actions menu"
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
                    className="text-default-700 hover:text-default-900"
                  >
                    Set Role
                  </DropdownItem>
                  <DropdownItem
                    key="set-annual-leave"
                    onPress={() => handleSetAnnualLeave(user)}
                    className="text-default-700 hover:text-default-900"
                  >
                    Set Annual Leave
                  </DropdownItem>
                  <DropdownItem
                    key="divider-1"
                    isReadOnly
                    className="my-1 h-px cursor-default bg-default-200 p-0"
                    textValue=""
                  >
                    <span className="block h-px w-full" />
                  </DropdownItem>

                  <DropdownItem
                    key="toggle-attendance"
                    className="flex cursor-default items-center justify-between text-default-700 hover:text-default-900"
                    onPress={() => {}}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="text-sm">Allow Check in/out on web</span>
                      <Switch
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
                    className="flex cursor-default items-center justify-between text-default-700 hover:text-default-900"
                    onPress={() => {}}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="text-sm">Allow Multiple device</span>
                      <Switch
                        color="success"
                        checked={user.id?.multiDevices === 'ON'}
                        onCheckedChange={() => handleToggleMultipleDevice(user)}
                      />
                    </div>
                  </DropdownItem>
                  <DropdownItem
                    key="divider-2"
                    isReadOnly
                    className="my-1 h-px cursor-default bg-default-200 p-0"
                    textValue=""
                  >
                    <span className="block h-px w-full" />
                  </DropdownItem>

                  {/* Remove Item */}
                  <DropdownItem
                    key="remove-user"
                    onPress={() => handleOpenRemoveUser(user)}
                    className="text-danger hover:text-danger-600"
                    color="danger"
                  >
                    Remove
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
        toast.success('Sync Users Successfully ', response.data.message);
      }
      refreshData?.();
      setIsReload?.(true);
      setIsUpdateUserModalOpen(false);
    } catch (error) {
      toast.error(`Sync Users Failed`);
    } finally {
      setLoadingBtn(false);
    }
  };

  const topContent = React.useMemo(() => {
    return (
      <div className="">
        <div className="">
          <div className="flex flex-shrink-0 items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-2">
              {/* Tab buttons */}
              {userRoles.includes('HR_ADMIN') && (
                <div className="relative w-fit flex-shrink-0">
                  <div className="flex items-center justify-between">
                    <div className="flex w-full flex-col">
                      <Tabs
                        aria-label={t('ums.tabs')}
                        selectedKey={activeTab}
                        onSelectionChange={(key) => {
                          handleTabChange(key as string);
                        }}
                        classNames={{
                          tabList: 'px-1 gap-0 dark:border'
                        }}
                      >
                        <Tab
                          key="user_request"
                          tabIndex={1}
                          className="h-6"
                          title={
                            <div className="flex items-center gap-2">
                              {t('ums.tabRequest')}
                              {newUsersInfo && newUsersInfo.length > 0 && (
                                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-xs text-white">
                                  {newUsersInfo.length > 99
                                    ? '99+'
                                    : newUsersInfo.length}
                                </span>
                              )}
                            </div>
                          }
                        />
                        <Tab
                          key="user_approval"
                          tabIndex={0}
                          className="h-6"
                          title={t('ums.tabApproved')}
                        />
                        <Tab
                          key="unlock_user"
                          tabIndex={2}
                          className="h-6"
                          title={
                            <div className="flex items-center gap-2">
                              {t('ums.tabLocked')}
                              {lockedUsersInfo &&
                                lockedUsersInfo.length > 0 && (
                                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-xs text-white">
                                    {lockedUsersInfo.length > 99
                                      ? '99+'
                                      : lockedUsersInfo.length}
                                  </span>
                                )}
                            </div>
                          }
                        />
                      </Tabs>
                    </div>
                  </div>
                </div>
              )}
              <div className="flex items-center gap-2">
                {/* Filter by department, role and position - Only HR can filter */}
                {userRoles && userRoles.includes('HR_ADMIN') && (
                  <div className="flex items-center gap-2">
                    <Select
                      selectedKeys={
                        selectedDepartment !== 'Departments'
                          ? new Set([selectedDepartment])
                          : new Set()
                      }
                      className="w-[140px]"
                      onSelectionChange={(keys) => {
                        const selectedKey = Array.from(keys)[0] as string;
                        if (!selectedKey || selectedKey === 'Departments') {
                          setSelectedDepartment('Departments');
                          return;
                        }

                        const department = departments.find(
                          (dept) => dept.id.toString() === selectedKey
                        );
                        if (department) {
                          setSelectedDepartment(department.name);
                        }
                      }}
                      popoverProps={{
                        classNames: {
                          content:
                            'w-[200px] p-2 rounded-lg shadow-lg border max-h-[300px]'
                        }
                      }}
                      classNames={{
                        trigger:
                          'border rounded-lg h-7 min-h-7 px-2 bg-white dark:bg-transparent dark:text-white ',
                        value: 'text-gray',
                        selectorIcon:
                          'relative right-0 transition-none transform-none text-gray-600 w-5 h-5 ml-1',
                        listbox: 'p-2 shadow-lg rounded-sm [&_svg]:hidden',
                        innerWrapper: 'text-gray-600'
                      }}
                      variant="bordered"
                      size="sm"
                      showScrollIndicators={true}
                      placeholder={tl(selectedDepartment)}
                    >
                      <>
                        <SelectItem key="Departments">
                          {tl('All Departments')}
                        </SelectItem>
                        {departments.map((department: any) => (
                          <SelectItem
                            key={department.id}
                            className={`px-2 py-2 hover:bg-[#F2F0F9] ${
                              department.name === selectedDepartment
                                ? 'bg-[#F2F0F9] dark:bg-gray-800'
                                : ''
                            }`}
                          >
                            {department.name}
                          </SelectItem>
                        ))}
                      </>
                    </Select>
                    {/* Role filter */}
                    {
                      <Select
                        selectedKeys={
                          selectedRole !== 'All Roles'
                            ? new Set([selectedRole])
                            : new Set()
                        }
                        className="w-[110px]"
                        onSelectionChange={(keys) => {
                          const selectedKey = Array.from(keys)[0] as string;

                          if (!selectedKey || selectedKey === 'All Roles') {
                            setSelectedRole('All Roles');
                            return;
                          }
                          setSelectedRole(selectedKey);
                        }}
                        popoverProps={{
                          classNames: {
                            content:
                              'w-[130px] p-2 rounded-lg shadow-lg border max-h-[300px]'
                          }
                        }}
                        classNames={{
                          trigger:
                            'border rounded-lg h-7 min-h-7 px-2 bg-white dark:bg-transparent dark:text-white',
                          value: 'text-gray',
                          selectorIcon:
                            'relative right-0 transition-none transform-none text-gray-600 w-5 h-5 ml-1',
                          listbox: 'p-2 shadow-lg rounded-sm [&_svg]:hidden',
                          innerWrapper: 'text-gray-600'
                        }}
                        variant="bordered"
                        size="sm"
                        showScrollIndicators={true}
                        placeholder={
                          isLoadingRoles ? 'Loading...' : selectedRole
                        }
                        isDisabled={isLoadingRoles}
                      >
                        {availableRoles.map((role) => (
                          <SelectItem
                            key={role.key}
                            className={`px-2 py-2 hover:bg-[#F2F0F9] ${
                              role.key === selectedRole
                                ? 'bg-[#F2F0F9] dark:bg-gray-800'
                                : ''
                            }`}
                          >
                            {role.label}
                          </SelectItem>
                        ))}
                      </Select>
                    }

                    {/* Position filter */}
                    {
                      <Select
                        selectedKeys={
                          selectedPosition !== 'All Positions'
                            ? new Set([selectedPosition])
                            : new Set()
                        }
                        className="w-[150px]"
                        onSelectionChange={(keys) => {
                          const selectedKey = Array.from(keys)[0] as string;

                          if (!selectedKey || selectedKey === 'All Positions') {
                            setSelectedPosition('All Positions');
                            return;
                          }
                          setSelectedPosition(selectedKey);
                        }}
                        popoverProps={{
                          classNames: {
                            content:
                              'w-[280px] p-2 rounded-lg shadow-lg border max-h-[300px]'
                          }
                        }}
                        classNames={{
                          trigger:
                            'border rounded-lg h-7 min-h-7 px-2 bg-white dark:bg-transparent dark:text-white',
                          value: 'truncate text-gray',
                          selectorIcon:
                            'relative right-0 transition-none transform-none text-gray-600 w-5 h-5 ml-1',
                          listbox: 'p-2 shadow-lg rounded-sm [&_svg]:hidden',
                          innerWrapper: 'text-gray-600'
                        }}
                        variant="bordered"
                        size="sm"
                        showScrollIndicators={true}
                        placeholder={
                          isLoadingPositions ? 'Loading...' : selectedPosition
                        }
                        isDisabled={isLoadingPositions}
                      >
                        {availablePositions.map((position) => (
                          <SelectItem
                            key={position.key}
                            textValue={position.label}
                            className={`px-2 py-2 hover:bg-[#F2F0F9] ${
                              position.key === selectedPosition
                                ? 'bg-[#F2F0F9] dark:bg-gray-800'
                                : ''
                            }`}
                          >
                            <span className="whitespace-normal">
                              {position.label}
                            </span>
                          </SelectItem>
                        ))}
                      </Select>
                    }
                  </div>
                )}
              </div>
              {/* Bulk action buttons for the Request and Locked tabs when users are selected */}
              {(activeTab === 'user_request' || activeTab === 'unlock_user') &&
                selectedKeys.size > 0 &&
                userRoles.includes('HR_ADMIN') && (
                  <Button
                    className={`h-7 rounded-lg px-4 py-2 py-3 font-normal text-white text-white
                ${
                  activeTab === 'user_request'
                    ? 'bg-green-500'
                    : 'bg-indigo-500'
                }`}
                    onPress={
                      activeTab === 'user_request'
                        ? handleBulkApproveUsers
                        : handleBulkResetUsers
                    }
                    disabled={approveLoading}
                    variant="solid"
                  >
                    {approveLoading ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      `${
                        activeTab === 'user_request' ? 'Approve' : 'Unlock'
                      } All`
                    )}
                  </Button>
                )}
            </div>
            <div className="flex flex-1 items-center justify-end gap-1">
              <div className="flex items-center gap-2">
                {/* Download Excel */}
                <Button
                  aria-label={t('download.excel')}
                  onClick={() => handleDownload()}
                  className="z-20 h-7 min-w-0 bg-white px-0 text-black dark:bg-transparent dark:text-white"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    width="36px"
                    height="36px"
                  >
                    <path
                      fill="#169154"
                      d="M29,6H15.744C14.781,6,14,6.781,14,7.744v7.259h15V6z"
                    />
                    <path
                      fill="#18482a"
                      d="M14,33.054v7.202C14,41.219,14.781,42,15.743,42H29v-8.946H14z"
                    />
                    <path
                      fill="#0c8045"
                      d="M14 15.003H29V24.005000000000003H14z"
                    />
                    <path fill="#17472a" d="M14 24.005H29V33.055H14z" />
                    <g>
                      <path
                        fill="#29c27f"
                        d="M42.256,6H29v9.003h15V7.744C44,6.781,43.219,6,42.256,6z"
                      />
                      <path
                        fill="#27663f"
                        d="M29,33.054V42h13.257C43.219,42,44,41.219,44,40.257v-7.202H29z"
                      />
                      <path
                        fill="#19ac65"
                        d="M29 15.003H44V24.005000000000003H29z"
                      />
                      <path fill="#129652" d="M29 24.005H44V33.055H29z" />
                    </g>
                    <path
                      fill="#0c7238"
                      d="M22.319,34H5.681C4.753,34,4,33.247,4,32.319V15.681C4,14.753,4.753,14,5.681,14h16.638 C23.247,14,24,14.753,24,15.681v16.638C24,33.247,23.247,34,22.319,34z"
                    />
                    <path
                      fill="#fff"
                      d="M9.807 19L12.193 19 14.129 22.754 16.175 19 18.404 19 15.333 24 18.474 29 16.123 29 14.013 25.07 11.912 29 9.526 29 12.719 23.982z"
                    />
                  </svg>{' '}
                </Button>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pb-2">
            {/* Search */}
            {
              <Input
                aria-label="Search"
                variant="bordered"
                isClearable
                size="md"
                classNames={{
                  base: 'w-full',
                  inputWrapper: 'border-1 rounded-lg h-7 min-h-7',
                  clearButton: '[&>svg]:w-[0.8em] [&>svg]:h-[0.8em]'
                }}
                className={`w-full`}
                placeholder="Name, Department"
                startContent={<SearchIcon />}
                value={filterValue}
                onValueChange={onSearchChange}
              />
            }
            {/* Bulk Role Assignment button */}
            {userRoles.includes('HR_ADMIN') &&
              activeTab === 'user_approval' && (
                <div className="flex items-start space-x-2">
                  <div className="flex items-start space-x-2">
                    <Button
                      className="flex h-7 min-w-[130px] justify-center gap-1.5 rounded-lg bg-[#596AF4] px-2 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:bg-[#4F5EE5] hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-[#596AF4]"
                      onPress={handleSetAnnualLeaveBulk}
                      isDisabled={selectedKeys.size === 0}
                    >
                      <p>Set Annual Leave</p>
                    </Button>
                  </div>
                  <Button
                    className="flex h-7 min-w-[90px] justify-center gap-1.5 rounded-lg bg-[#596AF4] px-2 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:bg-[#4F5EE5] hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-[#596AF4]"
                    onPress={() => {
                      if (selectedKeys.size === 1) {
                        const selectedUser = data?.find((user: any) =>
                          selectedKeys.has(user.id?.loginId)
                        );
                        if (selectedUser) {
                          const rawRole =
                            selectedUser.id?.role ?? selectedUser.role;
                          const currentRole = Array.isArray(rawRole)
                            ? rawRole[0]
                            : rawRole || '';
                          const rolesArray = Array.isArray(rawRole)
                            ? rawRole
                            : rawRole
                            ? [rawRole]
                            : [];
                          setIsBastPosition(currentRole);
                          setAssignRoleCurrentRole(
                            rolesArray.length ? rolesArray : ''
                          );
                          setIsSelectUserId(selectedUser.id?.loginId || '');
                        }
                      } else {
                        setAssignRoleCurrentRole('');
                      }
                      setAssignRoleHideCurrent(false);
                      setisModifyAssignRoleOpen(true);
                    }}
                    isDisabled={selectedKeys.size === 0}
                  >
                    <p>Assign Role</p>
                  </Button>
                  <Button
                    className="flex h-7 min-w-[130px] justify-center gap-1.5 rounded-lg bg-gray-200 px-2 text-sm font-medium text-gray-700 shadow-sm dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600"
                    onPress={() => {
                      // Set selected users for manager assignment
                      const selectedUsers = data?.filter((user: any) => {
                        const loginId = user.id?.loginId;
                        return selectedKeys.has(loginId);
                      });
                      setUserIdList(
                        new Set(
                          selectedUsers.map((user: any) => user.id.loginId)
                        )
                      );
                      setMode('assign');
                      setIsApprovalOpen(true);
                    }}
                    isDisabled={selectedKeys.size === 0}
                  >
                    <p>Assign Manager</p>
                  </Button>
                  {/* <Button
                    className="flex min-w-[140px] justify-center gap-1.5 rounded-lg bg-gray-200 px-4 py-2.5 text-sm font-medium text-gray-700 shadow-sm dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600"
                    onPress={() => {
                      const selectedUsers = data?.filter((user: any) => {
                        const loginId = user.id?.loginId;
                        return selectedKeys.has(loginId);
                      });
                      setUserIdList(
                        new Set(
                          selectedUsers.map((user: any) => user.id.loginId)
                        )
                      );
                      // Use first selected user's managers as reference for pre-checking
                      const firstUser = selectedUsers?.[0]?.id;
                      setSelectedUserForManager(firstUser || null);
                      setMode('update');
                      setIsApprovalOpen(true);
                    }}
                    isDisabled={selectedKeys.size === 0}
                  >
                    <p>Update Manager</p>
                  </Button> */}
                  <div>
                    {/* button sync users */}
                    {userRoles.includes('HR_ADMIN') && (
                      <div className="flex items-center gap-2">
                        <Button
                          style={{
                            // backgroundColor: '#5865F2',
                            // color: 'white',
                            border: '0 solid',
                            opacity: isLoadingBtn ? 0.7 : 1
                          }}
                          onPress={() => setIsUpdateUserModalOpen(true)}
                          disabled={isLoadingBtn}
                          variant="solid"
                          className="h-7 h-7 rounded-lg bg-gray-200 font-medium text-gray-600"
                        >
                          {isLoadingBtn ? (
                            <Loader2 className="h-5 w-5 animate-spin" /> // Spinner
                          ) : (
                            'Update'
                          )}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              )}
          </div>
        </div>
      </div>
    );
  }, [
    filterValue,
    filteredItems,
    onSearchChange,
    hasSearchFilter,
    selectedKeys,
    approveLoading,
    dropdownOpen,
    userRoles,
    isLoadingBtn,
    handleDownload,
    data,
    activeTab,
    departments,
    selectedDepartment,
    selectedRole,
    selectedPosition,
    availableRoles,
    availablePositions,
    isLoadingRoles,
    isLoadingPositions
  ]);

  // Shared loading UI for the tables: placeholder rows under the header
  const tableLoadingContent = React.useMemo(
    () => (
      <Loading className="divide-y divide-gray-100 dark:divide-gray-800">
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

  const handlePrevious = () => {
    setPage((prevPage) => Math.max(prevPage - 1, 1));
  };

  const handleNext = () => {
    setPage((prevPage) => Math.min(prevPage + 1, pages));
  };

  const handlePageClick = (pageNumber: any) => {
    setPage(pageNumber);
  };

  const getPagination = () => {
    if (pages <= 5) {
      return Array.from({ length: pages }, (_, index) => index + 1);
    }

    if (page <= 4) {
      return [1, 2, 3, 4, 5, '...', pages];
    }

    if (page >= pages - 3) {
      return [1, '...', pages - 4, pages - 3, pages - 2, pages - 1, pages];
    }

    return [1, '...', page - 1, page, page + 1, '...', pages];
  };

  const bottomContentV2 = React.useMemo(() => {
    const showPagination = items.length > 0;

    return (
      <div className="w-full justify-center bg-transparent">
        <div className="flex w-full justify-center">
          <div>
            <span className="w-[30%] text-small text-default-400"></span>

            {showPagination && (
              <nav
                role="navigation"
                aria-label="pagination navigation"
                data-slot="base"
                data-controls="true"
                data-dots-jump="5"
                data-total="18"
                data-active-page="1"
                className="pr-4"
              >
                <ul
                  className={`list-style-none flex h-9 items-center rounded-[12px] border-white bg-[#F4F4F5] shadow-sm dark:bg-[#222222]`}
                >
                  <li>
                    <a
                      aria-label={t('download.previousPage')}
                      className={`relative block w-9 rounded bg-transparent px-3 py-2.5 text-sm text-black transition-all duration-300 dark:text-white ${
                        page === 1
                          ? 'pointer-events-none opacity-25'
                          : 'hover:rounded-l-[12px] hover:rounded-r-none hover:bg-[#D4D4D880] dark:hover:bg-accent'
                      }`}
                      href="#"
                      onClick={handlePrevious}
                      aria-disabled={page === 1}
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-4 w-4"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M15 18l-6-6 6-6" />
                      </svg>
                    </a>
                  </li>

                  {getPagination().map((item, index) => (
                    <li key={index} className="cursor-pointer">
                      {item === '...' ? (
                        <span
                          className="group flex h-9 w-9 min-w-9 touch-none select-none flex-wrap items-end justify-center truncate px-1 py-2 text-sm text-black outline-none tap-highlight-transparent first-of-type:rounded-e-none last-of-type:rounded-s-none hover:bg-[#D4D4D880] active:bg-default-300 data-[disabled=true]:pointer-events-none data-[focus-visible=true]:z-10 data-[pressed=true]:scale-[0.97] data-[disabled=true]:text-default-300 data-[focus-visible=true]:outline-2 data-[focus-visible=true]:outline-offset-2 data-[focus-visible=true]:outline-focus dark:text-white dark:hover:bg-accent [&:not(:first-of-type):not(:last-of-type)]:rounded-none [&[data-hover=true]:not([data-active=true])]:bg-default-200"
                          onClick={() => {
                            if (index < getPagination().length / 2) {
                              if (page > 5) {
                                handlePageClick(page - 5);
                              } else if (page === 5) {
                                handlePageClick(page - 4);
                              }
                            } else {
                              handlePageClick(page + 5);
                            }
                          }}
                        >
                          {/* ... */}

                          <svg
                            aria-hidden="true"
                            fill="none"
                            height="1em"
                            shapeRendering="geometricPrecision"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="1.5"
                            viewBox="0 0 24 24"
                            width="1em"
                            className="group-hover:hidden group-data-[focus-visible=true]:hidden"
                          >
                            <circle
                              cx="12"
                              cy="12"
                              fill="currentColor"
                              r="1"
                            ></circle>

                            <circle
                              cx="19"
                              cy="12"
                              fill="currentColor"
                              r="1"
                            ></circle>

                            <circle
                              cx="5"
                              cy="12"
                              fill="currentColor"
                              r="1"
                            ></circle>
                          </svg>

                          {index < getPagination().length / 2 ? (
                            <svg
                              aria-hidden="true"
                              fill="none"
                              focusable="false"
                              height="1em"
                              role="presentation"
                              shapeRendering="geometricPrecision"
                              stroke="currentColor"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="1.5"
                              viewBox="0 0 24 24"
                              width="1em"
                              className="hidden group-hover:block data-[before=true]:rotate-180 group-data-[focus-visible=true]:block"
                              data-before="true"
                            >
                              <path d="M13 17l5-5-5-5"></path>

                              <path d="M6 17l5-5-5-5"></path>
                            </svg>
                          ) : (
                            <svg
                              aria-hidden="true"
                              fill="none"
                              focusable="false"
                              height="1em"
                              role="presentation"
                              shapeRendering="geometricPrecision"
                              stroke="currentColor"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="1.5"
                              viewBox="0 0 24 24"
                              width="1em"
                              className="hidden group-hover:block data-[before=true]:rotate-180 group-data-[focus-visible=true]:block"
                            >
                              <path d="M13 17l5-5-5-5"></path>

                              <path d="M6 17l5-5-5-5"></path>
                            </svg>
                          )}
                        </span>
                      ) : (
                        <div className="flex">
                          {index === 0 && <div className="" />}

                          <div className="">
                            <div
                              className={`relative flex w-9 items-center justify-center gap-1.5 rounded-[12px] px-1 py-2 text-sm text-black transition-all duration-100 

                                ${
                                  page === item
                                    ? ' rounded-[12px] bg-[#D4D4D8] text-black dark:bg-[#3b3a3a] dark:text-white'
                                    : 'hover:rounded-[12px] hover:bg-[#D4D4D880] dark:text-white dark:hover:bg-accent dark:hover:text-white'
                                }`}
                              onClick={() => handlePageClick(item)}
                            >
                              {item}
                            </div>
                          </div>
                        </div>
                      )}
                    </li>
                  ))}

                  <li>
                    <a
                      aria-label={t('download.nextPage')}
                      className={`relative block w-9 rounded bg-transparent px-3 py-2.5 text-sm text-black transition-all duration-300 dark:text-white ${
                        page === pages
                          ? 'pointer-events-none opacity-25'
                          : 'hover:rounded-l-none hover:rounded-r-[12px] hover:bg-[#D4D4D880] dark:hover:bg-accent'
                      }`}
                      href="#"
                      onClick={handleNext}
                      aria-disabled={page === pages}
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-4 w-4"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M9 18l6-6-6-6" />
                      </svg>
                    </a>
                  </li>
                </ul>
              </nav>
            )}
          </div>

          {
            <div className="flex items-center gap-4">
              <p className="text-sm">
                {lang === 'km'
                  ? `សរុប ${filteredItems.length} កំណត់ត្រា`
                  : `Total ${filteredItems.length} records`}
              </p>

              <div ref={dropdownRef} className="relative z-10">
                <div
                  className="flex w-[78px] items-center justify-between rounded-[6px] bg-white px-4 py-2 text-sm text-black dark:bg-[#222222] dark:text-white"
                  onClick={() => setDropdownOpen(!dropdownOpen)}
                >
                  {selectedLabel || '10'}

                  <ChevronDownIconbold className="text-md font-bold text-[#546AF4] dark:text-white" />
                </div>

                {dropdownOpen && (
                  <ul className="absolute bottom-full mb-1 w-full rounded-lg border border-gray-100 bg-white p-2 text-black shadow-xl dark:border-none dark:bg-[#222222] dark:p-0">
                    {[10, 25, 50].map((num) => (
                      <li
                        key={num}
                        onClick={() => handleSelect(num)}
                        className="cursor-pointer rounded-[4px] p-1 text-sm text-[#25213B] hover:bg-[#E5F2FF] dark:px-2 dark:text-white dark:hover:bg-[#3b3a3a]"
                      >
                        {num}
                      </li>
                    ))}

                    <li
                      onClick={() => handleSelect(100, '100')}
                      className="cursor-pointer rounded-[4px] p-1 text-sm text-[#25213B] hover:bg-[#E5F2FF] dark:px-2 dark:text-white dark:hover:bg-[#3b3a3a]"
                    >
                      100
                    </li>
                  </ul>
                )}
              </div>
            </div>
          }
        </div>
      </div>
    );
  }, [selectedKeys, items.length, page, pages, hasSearchFilter, dropdownOpen]);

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

  return (
    <>
      {userRoles.includes('HR_ADMIN') && (
        <div className={``}>
          <div className={``}>
            {topContent}
            <div className="custom-scroll sticky-header-table overflow-x-auto rounded-lg border shadow-sm">
              <Table
                selectionMode="multiple"
                aria-label="Users Table"
                isHeaderSticky
                removeWrapper
                className="w-full"
                classNames={{
                  th: 'first:px-3 first:rounded-none last:rounded-none px-0 text-start py-0.5 h-8 text-[12px] text-start bg-table-header dark:text-white',
                  thead: '[&>tr]:first:rounded-none [&>tr]:first:shadow-none',
                  td: 'first:px-3 px-0 text-start'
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
                    <TableColumn
                      key={column.uid}
                      // align={
                      //   column.uid === 'actions' ? 'center' : 'start'
                      // }
                      allowsSorting={column.sortable}
                      // style={
                      //   column.uid === 'reason'
                      //     ? { width: '500px' }
                      //     : column.uid === 'id' ||
                      //       column.uid === 'position'
                      //     ? { width: '190px', minWidth: '190px' }
                      //     : undefined
                      // }
                    >
                      {tl(column.name)}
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
                    (!hasData ||
                      hasSearchFilter ||
                      sortedItems.length === 0) ? (
                      <div className="my-24 flex flex-col items-center justify-center">
                        <Image
                          width={150}
                          height={150}
                          alt="No Record"
                          src={no_data}
                        />
                        <p>{tl('No results available')}</p>
                      </div>
                    ) : null
                  }
                  // items={sortedItems}
                  items={sortedItems.map((item, index) => ({
                    ...item,
                    rowIndex: index
                  }))} // inject rowIndex manually
                >
                  {(itemList) => (
                    <TableRow
                      className={
                        itemList.rowIndex % 2 === 0
                          ? 'bg-white dark:bg-background'
                          : 'bg-gray-50 dark:bg-muted/20'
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
          </div>
          <div className="bottom-0 z-50 bg-white pt-4 dark:bg-background max-md:static md:sticky">
            {bottomContentV2}
          </div>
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
          style={{ width: '500px' }}
        >
          <ModalContent>
            <>
              <ModalHeader className="flex flex-col gap-1">
                Assign Role
              </ModalHeader>
              <ModalBody className="py-0">
                <Dropdown className="w-[389px]">
                  <DropdownTrigger>
                    <Button
                      variant="bordered"
                      className="min-h-10 w-full justify-between border-default-200 px-3 text-left font-normal"
                      endContent={
                        <ChevronDownIcon className="text-small text-default-400" />
                      }
                    >
                      <span className="truncate text-default-700 dark:text-default-300">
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
                              return (
                                <>
                                  {showCurrent && (
                                    <span className="inline-flex items-center gap-0.5">
                                      {formatAssignRoleCurrentDisplay(
                                        assignRoleCurrentRole
                                      )}
                                      <span
                                        role="button"
                                        tabIndex={0}
                                        className="ml-0.5 cursor-pointer rounded p-0.5 text-default-400 hover:bg-default-200 hover:text-default-700"
                                        onMouseDown={(e) => {
                                          e.stopPropagation();
                                          e.preventDefault();
                                        }}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          e.preventDefault();
                                          setAssignRoleHideCurrent(true);
                                        }}
                                        aria-label="Hide current role"
                                      >
                                        ✕
                                      </span>
                                    </span>
                                  )}
                                  {showCurrent && hasNewRoleSelected && ' , '}
                                  {hasNewRoleSelected && (
                                    <>
                                      <span className="inline-flex items-center gap-0.5">
                                        {roleLabels[isBasePosition] ||
                                          isBasePosition}
                                        <span
                                          role="button"
                                          tabIndex={0}
                                          className="ml-0.5 cursor-pointer rounded p-0.5 text-default-400 hover:bg-default-200 hover:text-default-700"
                                          onMouseDown={(e) => {
                                            e.stopPropagation();
                                            e.preventDefault();
                                          }}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            e.preventDefault();
                                            setIsBastPosition('');
                                          }}
                                          aria-label="Remove selected role"
                                        >
                                          ✕
                                        </span>
                                      </span>
                                    </>
                                  )}
                                  {!showCurrent &&
                                    isBasePosition &&
                                    !hasNewRoleSelected && (
                                      <span className="inline-flex items-center gap-0.5">
                                        {roleLabels[isBasePosition] ||
                                          isBasePosition}
                                        <span
                                          role="button"
                                          tabIndex={0}
                                          className="ml-0.5 cursor-pointer rounded p-0.5 text-default-400 hover:bg-default-200 hover:text-default-700"
                                          onMouseDown={(e) => {
                                            e.stopPropagation();
                                            e.preventDefault();
                                          }}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            e.preventDefault();
                                            setIsBastPosition('');
                                          }}
                                          aria-label="Remove selected role"
                                        >
                                          ✕
                                        </span>
                                      </span>
                                    )}
                                </>
                              );
                            })()
                          : 'Select Assign Role'}
                      </span>
                    </Button>
                  </DropdownTrigger>
                  <DropdownMenu
                    aria-label="Assign role"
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
                        textValue={roleLabels[positionType] || positionType}
                      >
                        {roleLabels[positionType] || positionType}
                      </DropdownItem>
                    ))}
                  </DropdownMenu>
                </Dropdown>
              </ModalBody>
              <ModalFooter className="px-1 py-3">
                <div
                  className="flex items-center gap-2"
                  style={{ width: '155px' }}
                >
                  <Button
                    size="sm"
                    onClick={handleClose}
                    variant="bordered"
                    className="h-8 rounded-lg border"
                  >
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    className="h-8 rounded-lg bg-[#596AF4] text-white"
                    onPress={
                      selectedKeys.size > 0
                        ? handleBulkRoleAssignment
                        : handleOnAssignPosition
                    }
                  >
                    {isLoading ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      'Assign'
                    )}
                  </Button>
                </div>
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
          style={{ width: '500px' }}
        >
          <ModalContent>
            <>
              <ModalHeader className="flex flex-col gap-1">
                Remove this user?
              </ModalHeader>
              <ModalBody className="py-0">
                <p className="text-sm text-default-600">
                  Are you sure you want to remove
                  {(selectedUserToRemove?.id?.name ||
                    selectedUserToRemove?.id?.flnm ||
                    selectedUserToRemove?.fullName) && (
                    <>
                      {' '}
                      <strong>
                        {selectedUserToRemove?.id?.name ||
                          selectedUserToRemove?.id?.flnm ||
                          selectedUserToRemove?.fullName}
                      </strong>
                    </>
                  )}
                  ? This will remove the selected user from the system.
                </p>
              </ModalBody>
              <ModalFooter>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="bordered"
                    className="h-8 rounded-lg border"
                    onPress={() => {
                      setIsRemoveUserModalOpen(false);
                      setSelectedUserToRemove(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    color="danger"
                    className="bg-red-600 text-white"
                    onClick={handleConfirmRemoveUser}
                    isLoading={isLoading}
                  >
                    Remove
                  </Button>
                </div>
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
        placement="center"
      >
        <ModalContent className="rounded-large p-1">
          {(onClose) => (
            <>
              <ModalHeader className="px-3 py-3 text-lg font-semibold text-gray-800 dark:text-white">
                Update User Information
              </ModalHeader>

              <ModalBody className="gap-0 space-y-1 px-3 py-0 text-sm text-gray-600">
                <p className="font-medium text-gray-700 dark:text-white">
                  Are you sure you want to update this user?
                </p>
                <p className="text-gray-500 dark:text-white">
                  This creates a login account for every employee who does not
                  have one yet.
                </p>
              </ModalBody>

              <ModalFooter className="flex justify-end gap-3">
                <Button
                  variant="bordered"
                  onPress={onClose}
                  className="h-8 rounded-lg border"
                >
                  Cancel
                </Button>

                <Button
                  color="primary"
                  onPress={handleSyncUser}
                  className="h-8 rounded-lg bg-[#596AF4] text-white"
                >
                  {isLoadingBtn ? (
                    <Loader2 className="h-5 w-5 animate-spin" /> // Spinner
                  ) : (
                    'Update'
                  )}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  );
};
