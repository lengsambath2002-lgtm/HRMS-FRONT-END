'use client';
import { useRouter } from 'next/navigation';
import React, { useEffect, useState, useRef } from 'react';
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
  Chip,
  User,
  Pagination,
  Input,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Spinner,
  user,
  Tooltip
} from '@nextui-org/react';
import { Switch } from '@/components/ui/switch';
import { VerticalDotsIcon } from '../table/VerticalDotsIcon';
import { SearchIcon } from '../table/SearchIcon';
import { ChevronDownIcon, ChevronDownIconbold } from '../table/ChevronDownIcon';
import { FilterSearch } from 'iconsax-react';
import {
  listConfigs,
  mockData,
  statusColorMapMock
} from '@/app/mock/mock_table';
import {
  downloadExcel,
  downloadExcelWithDetail,
  downloadLeaveBalanceExcel
} from '@/backend/excel';
import Image from 'next/image';
import {
  deleteleavemsByID,
  upDateStatusLeave,
  upDateNewStatusLeave,
  showToast
} from '@/backend/leaveManage';
import {
  allOverTimeRuquest,
  deleteOverTime,
  // upDateStatus,
  upDateNewStatusOvertime
} from '@/backend/overTime';
import { Select, SelectItem } from '@nextui-org/react';
import { addDays, set, isWeekend, format } from 'date-fns';
import { getApprover } from '@/backend/managerapproved';
import ModalComponent from '@/components/overTime/updateOT';
import OverTimeDetail from '@/components/overTime/overTimeDetail';
import AddOverTime from '@/components/overTime/addOverTime';
import LeaveDetail from '@/components/leave/leaveDetail';
import DeleteLeave from '@/components/leave/deleteLeave';
import toast from 'react-hot-toast';
import { resetAuthCount } from '@/backend/auth/signin';
import { useSelector } from 'react-redux';
import { RootState } from '@/app/service/Redux/store/store';
import { deleteDevice } from '@/backend/deviceManage';
import UserAttendanceDetail from '@/components/modal/UserAttendanceDetail';
import { sendWebPushNotification } from '@/backend/notification';
import { SetAnnualLeaveModal } from '@/components/modal/SetAnnualLeaveModal';
import { ConfirmApproveRejectModal } from '@/components/modal/ConfirmApproveRejectModal';
import { UpdateLeaveBalanceModal } from '@/components/modal/UpdateLeaveBalanceModal';
// import { SalaryImportModal } from '@/components/modal/SalaryImportModal';
import { OvertimeStepManagement } from '@/components/overTime/OvertimeStepManagement';
import { DateSelectionModal } from '@/components/modal/DateSelectionModal';
import {
  AssignRole,
  AssignRoles,
  syncUser,
  removeUserByLoginId,
  getUseManage
} from '@/backend/userManage';
import AddLeave from '@/components/leave/addLeave';
import {
  Loader2,
  Trash,
  Check,
  X,
  File,
  Trash2,
  ArrowLeftIcon,
  Download
} from 'lucide-react'; // Spinner Icon
import '../../../app/globals.css';
import { DatePickerWithRange } from '@/components/datecustom/calendar';
import { DateRange } from 'react-day-picker';
import { DateRangePicker } from '@nextui-org/react';
import { updateDeviceStatus } from '@/backend/deviceManage';
import {
  refreshDevicePendingCount,
  refreshUmsPendingCount,
  refreshLeavePendingCount,
  refreshOvertimePendingCount
} from '@/lib/deviceRefresh';
import { findAllDepartment } from '@/backend/department';
import { getRoles, getPositions } from '@/backend/getRoles';
import {
  removeUserRequest,
  approveSignupRequest,
  notifyTemporaryPassword,
  removeAuth,
  getListUsers
} from '@/backend/ihttp';
import { errorMessage as apiErrorMessage } from '@/backend/management';
import { confirmAction } from '@/components/ui/confirm';
import {
  getUserAttendanceDetailWithDetail,
  checkInAttendance,
  checkOutAttendance,
  availableCheckAttendance,
  toggleMultipleDevice
} from '@/backend/attendances';
import { DateValue, parseAbsoluteToLocal } from '@internationalized/date';
import AttendanceScan from '@/app/attendance-scan/page';
import { deleteFile, deleteLeaveRequest, getFile } from '@/backend/leave';
import CalendarDepartment from '@/components/caldep/CalendarDepartment';
import FullCalendar from '@fullcalendar/react';
import LeaveBalancesPage from '@/components/leave/LeaveBalancesView';
import MonthWorkingDaysView from '@/components/monthWorkingDays/MonthWorkingDaysView';
import OvertimeBalancesView from '@/components/overtimeBalances/OvertimeBalancesView';
import { DatePickerDemo } from '@/components/datecustom/datepickerdemo';
import ApprovalModal from '@/components/modal/ApproveLineManager';
import { useUserSession } from '@/backend/auth/UserSession';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { tableLabel } from '@/lib/i18n/tableKm';
import { downloadSalaryImportTemplate } from '@/backend/salaryImport';
// Custom hook to detect local network connection
const useEthernetConnection = (type: string) => {
  const [isEthernet, setIsEthernet] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Only check connection for attendance tab
    if (type !== 'attendance') {
      setIsEthernet(false);
      setIsLoading(false);
      return;
    }

    const checkConnection = async () => {
      try {
        // Check if user is on company network by verifying IP address
        try {
          const response = await fetch('https://api.ipify.org?format=json');
          const data = await response.json();
          const userIP = data.ip;

          // Get company LAN IP from environment variable
          const companyLAN = process.env.NEXT_PUBLIC_COMPANY_LAN;
          const companyLAN2 = process.env.NEXT_PUBLIC_COMPANY_LAN2;

          // Check if IP matches company network
          const isCompanyNetwork = companyLAN ? userIP === companyLAN : false;
          const isCompanyNetwork2 = companyLAN2
            ? userIP === companyLAN2
            : false;
          setIsEthernet(isCompanyNetwork || isCompanyNetwork2);
        } catch (ipError) {
          setIsEthernet(false);
        }
      } catch (error) {
        setIsEthernet(false);
      } finally {
        setIsLoading(false);
      }
    };

    // Check only once when component mounts
    checkConnection();
  }, [type]);

  return { isEthernet, isLoading };
};

export const UserClient = ({
  listType,
  setIsReload,
  isLoadingFetchData,
  refreshData, // ✅ New parameter
  dateValue,
  onDateChange,
  onAttendanceFilterChange,
  onRangeChange = () => {}, // <-- add this with default
  inRank = 0,
  outRank = 0,
  setInRank = () => {},
  setOutRank = () => {},
  onDepartmentChange = () => {},
  handleQuickSelect = () => {},
  selectedDepartmentCodeProp = undefined,
  searchQuery = '',
  setSearchQuery = () => {},
  selectedYear = new Date().getFullYear(),
  handleYearChange = () => {},
  yearItems = [],
  setIsInitializeModalOpen = () => {},
  onTabChange = () => {},
  statusCounts = {
    All: 0,
    Request: 0,
    Pending: 0,
    Accepted: 0,
    Rejected: 0
  }
}: {
  listType: any;
  isLoadingFetchData: boolean;
  setIsReload: React.Dispatch<React.SetStateAction<boolean>>;
  refreshData?: () => void;
  dateValue?: any;
  onDateChange?: (newRange: DateRange | undefined) => void;
  onAttendanceFilterChange?: (filter: string) => void;
  onRangeChange?: (range: {
    label: string;
    inRank: number;
    outRank: number;
  }) => void;
  inRank?: number;
  outRank?: number;
  setInRank?: (inRank: number) => void;
  setOutRank?: (outRank: number) => void;
  onDepartmentChange?: (departmentCode: string) => void;
  handleQuickSelect?: (period: string | number) => void;
  selectedDepartmentCodeProp?: string;
  searchQuery?: string;
  setSearchQuery?: (value: string) => void;
  selectedYear?: number;
  handleYearChange?: (year: number) => void;
  yearItems?: Array<{ key: string; label: string; value: string }>;
  setIsInitializeModalOpen?: (value: boolean) => void;
  onTabChange?: (tabName: string) => void;
  statusCounts?: {
    All: number;
    Request: number;
    Pending: number;
    Accepted: number;
    Rejected: number;
  };
}) => {
  // Khmer column headers and filter labels when Khmer is selected
  const { lang, t } = useI18n();
  const tl = (label: any) => tableLabel(label, lang);
  const LeavemsApprove =
    require('../../../public/svg/leavemsapprove.svg').default;
  const LeavemsReject =
    require('../../../public/svg/leavemsreject.svg').default;
  const no_data = require('../../../public/no_data.svg').default;

  // uid stand for user approval info, newUsersInfo stand for new users info, lockedUsersInfo for locked accounts
  const {
    uid,
    newUsersInfo,
    lockedUsersInfo,
    type,
    lateCount = 0,
    missedCount = 0
  } = listType;
  const config = listConfigs[type];

  const [userIdList, setUserIdList] = useState<Set<any>>(new Set());
  const [selectedUserForManager, setSelectedUserForManager] =
    useState<any>(null);

  // Check if user is connected via Ethernet (only for attendance tab)
  const { isEthernet, isLoading: isEthernetLoading } =
    useEthernetConnection(type);

  let data;
  const hasData = listType?.uid?.length > 0;

  const userRoles = useSelector((state: RootState) => state.usersLMS.userRole);
  const session = useSelector((state: RootState) => state.usersLMS.session);

  // Calendar ref for navigation
  const calendarRef = React.useRef<FullCalendar | null>(null);
  const [currentCalendarDate, setCurrentCalendarDate] = useState<Date>(
    new Date()
  );

  // 1. Initialize activeTab based on existing data
  const [activeTab, setActiveTab] = useState(() => {
    if (type === 'leavems') {
      return 'leave'; // Default to 'leave' tab for leavems
    }
    if (type === 'otms') {
      return 'overtime'; // Default to 'overtime' tab for otms
    }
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

    // Reset department filter when switching tabs; do not store for leavems
    setSelectedDepartment('Departments');
    setSelectedDepartmentCode('');
    if (onDepartmentChange) onDepartmentChange('');
    if (type === 'leavems' && typeof window !== 'undefined') {
      localStorage.removeItem('leavems-department');
    }

    if (onTabChange) {
      onTabChange(tabName);
    }
  };

  // Notify parent of initial tab on mount (for leavems type)
  useEffect(() => {
    if ((type === 'leavems' || type === 'otms') && onTabChange) {
      onTabChange(activeTab);
    }
  }, []); // Only run on mount - activeTab is stable for leavems type

  // Handle date change from DatePickerDemo for Leave Balances
  const handleDateChange = (date: Date | undefined) => {
    if (date) {
      setSelectedDate(date);
    }
  };

  if (type === 'attendance') {
    data = uid;
  } else if (type === 'attms') {
    data = uid;
  } else if (type === 'leave') {
    data = uid;
  } else if (type === 'leavems') {
    data = uid;
  } else if (type === 'ums') {
    data = dataUser;
  } else if (type === 'devicems') {
    data = dataUser;
  } else if (type === 'leavebalances') {
    data = uid;
  } else if (type == 'overtime') {
    data = uid;
  } else if (type == 'otms') {
    data = uid;
  } else {
    data = mockData[type];
  }

  const handleAddButton = () => {
    if (type === 'leave') {
      setIsOpenAddleaveViewModel(true);
    } else if (type === 'overtime') {
      setModalOpen(true);
    }
  };
  const [isModifyAssign, setIsModifyAssign] = useState(false);
  const [isModifyAssignRoleOpen, setisModifyAssignRoleOpen] = useState(false);
  const [isModifyModalOpen, setIsModifyModalOpen] = useState(false);
  const [isApprovalOpen, setIsApprovalOpen] = useState(false);
  const [mode, setMode] = useState<'assign' | 'update'>('assign');

  // Reset selectedUserForManager when modal closes
  useEffect(() => {
    if (!isModifyAssign) {
      setSelectedUserForManager(null);
    }
  }, [isModifyAssign]);
  const [isUpdateUserModalOpen, setIsUpdateUserModalOpen] = useState(false);
  const roleAssign = ['USER', 'MANAGER_ADMIN'];
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isRemoveUserModalOpen, setIsRemoveUserModalOpen] = useState(false);
  const [isAnnualLeaveModalOpen, setIsAnnualLeaveModalOpen] = useState(false);
  const [selectedUserForAnnualLeave, setSelectedUserForAnnualLeave] =
    useState<any>(null);
  const [selectedUsersForAnnualLeave, setSelectedUsersForAnnualLeave] =
    useState<any[]>([]);
  const [selectedOverTimeId, setSelectedOverTimeId] = useState('');
  const [isUpdateUserId, setIsUpdateUserId] = useState('');
  const [isSelectLeaveId, setIsSelectLeaveId] = useState('');
  const [isUpdateLeaveId, setIsUpdateLeaveId] = useState('');
  const [isStatus, setIsStatus] = useState('');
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
  // Update leave balance modal states
  const [isUpdateLeaveBalanceModalOpen, setIsUpdateLeaveBalanceModalOpen] =
    useState(false);
  const [selectedLeaveBalanceItem, setSelectedLeaveBalanceItem] =
    useState<any>(null);
  // Confirmation modal states for approve/reject
  const [isConfirmApproveRejectModalOpen, setIsConfirmApproveRejectModalOpen] =
    useState(false);
  const [pendingApproveRejectAction, setPendingApproveRejectAction] = useState<{
    type: 'leavems' | 'otms';
    action: 'ACCEPTED' | 'REJECTED';
    user?: any;
    isBulk?: boolean;
  } | null>(null);
  const [isSearch, setIsSearch] = useState(false);
  const statuses = ['REQUEST', 'PENDING', 'ACCEPTED', 'REJECTED'];
  const [isOpenUpdateModel, setIsOpenUpdateModel] = useState(false);
  const [isCloseUpdateModel, setIsCloseUpdateModel] = useState(false);
  const [paramid, setUid] = useState(null);
  const [isOpenViewModel, setIsOpenViewModel] = useState(false);
  const [isOpenleaveModel, setIsOpenleaveViewModel] = useState(false);
  const [isOpenleaveDeleteModel, setIsOpenleaveDeleteModel] = useState(false);
  const [isOpenAddModel, setModalOpen] = useState(false);
  const [approvedata, setData] = useState<any>([]);
  const [referancedata, setreference] = useState<any>('');
  const [isSelectUserId, setIsSelectUserId] = useState('');
  const [isSelectUserLoginId, setIsSelectUserLoginId] = useState('');
  const [loading, setLoading] = useState(true);
  const [approvedmanager, setapprovedmanager] = useState<any>([]);
  const [dateList, setDateList] = useState<any>([]);
  const [overtimeData, setOvertimeData] = useState<any>([]);
  const [totalElements, setTotalElement] = useState<any>();
  const [assignModify, setAssignModify] = useState<Set<any>>(new Set());
  const [selectedOverTimeRequestId, setSelectedOverTimeRequestId] =
    useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [isModalAttDetialOpen, setModalAttDetialOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<any | null>(null);
  const [allSelectedData, setAllSelectedData] = useState<any>([]);
  const [selectedLateLabel, setSelectedLateLabel] = useState<string | null>(
    null
  );
  const [currentUserAvailableChecking, setCurrentUserAvailableChecking] =
    useState<string>('N');
  const [attendanceFilter, setAttendanceFilter] = useState<string>('ALL');
  /*state and useEffect Loading*/
  const [isLoadingBtn, setLoadingBtn] = useState(false);
  useEffect(() => {}, [isLoadingBtn]);

  const [leaveIds, setLeaveIds] = useState<any[]>([]);
  const [userIds, setUserIds] = useState<any[]>([]);

  const [overtimeIds, setOvertimeIds] = useState<any[]>([]);
  // Table header columns - use dynamic columns if available for attms type
  const columns = config.columns;

  const statusOptions = config.statusOptions;
  const users = data;
  const INITIAL_VISIBLE_COLUMNS = config.initialVisibleColumns;
  const statusColorMap: any = statusColorMapMock;
  const router = useRouter();

  function capitalize(str: any) {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  const [filterValue, setFilterValue] = React.useState('');
  // Local state for searchQuery when used in Leave Balances tab (if not provided as prop)
  const [localSearchQuery, setLocalSearchQuery] = React.useState('');
  const [isLoading, setIsLoading] = useState(false);
  // State for selected date in Leave Balances tab
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(
    new Date()
  );
  // State for Initialize modal
  const [isInitializeModalOpen, setIsInitializeModalOpenState] =
    useState(false);
  // State to store leave balances data from LeaveBalancesPage component
  const [leaveBalancesData, setLeaveBalancesData] = useState<any[]>([]);

  const [approveLoading, setApproveLoading] = useState(false);
  const [rejecteLoading, setRejectLoading] = useState(false);
  const [deviceDeleteLoading, setDeviceDeleteLoading] = useState<string | null>(
    null
  );
  const [deviceToDeleteConfirm, setDeviceToDeleteConfirm] = useState<
    any | null
  >(null);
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

  // const [selectedKeys, setSelectedKeys] = React.useState(new Set([]));
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedKeys, setSelectedKeys] = React.useState<Set<string>>(
    new Set([])
  );
  // Multi-select state for attms
  const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(
    new Set()
  );
  // Multi-select state for devicems (for deletion)
  const [selectedDeviceKeys, setSelectedDeviceKeys] = useState<Set<string>>(
    new Set()
  );
  const [visibleColumns, setVisibleColumns] = React.useState<any>(
    new Set(INITIAL_VISIBLE_COLUMNS)
  );
  const { userSessionCustom, setUserSession } = useUserSession();
  const useInttId = userSessionCustom?.use_intt_id;
  const handleSelectionChange = (keys: any) => {
    const key = Array.from(keys)[0] as string;
    setSelectedKey(key);

    // Save quick select state to localStorage
    if (typeof window !== 'undefined') {
      localStorage.setItem('attms-quick-select', key);
    }

    if (key === '1-month') {
      handleQuickSelect(1);
    } else if (key === '3-months') {
      handleQuickSelect(3);
    } else if (key === '1-year') {
      handleQuickSelect(12);
    } else if (key === 'this-week') {
      handleQuickSelect('this-week');
    } else if (key === 'this-month') {
      handleQuickSelect('this-month');
    } else if (key === 'this-year') {
      handleQuickSelect('this-year');
    }
  };
  // Initialize statusFilter based on list type
  const getInitialStatusFilter = () => {
    if (type === 'attendance') {
      return new Set([
        'All',
        'Missed Check In',
        'Late Check In',
        'Missed Check Out',
        'Early Check Out',
        'Normal'
      ]);
    } else if (config?.statusOptions && config.statusOptions.length > 0) {
      const allStatuses = config.statusOptions.map((option: any) => option.uid);
      return new Set(['All', ...allStatuses]);
    }
    return new Set(['All']);
  };

  const [statusFilter, setStatusFilter] = React.useState<Set<string>>(
    getInitialStatusFilter()
  );

  // Attendance count chip filter: 'late' | 'missed' | null (click count to filter table)
  const [attendanceCountFilter, setAttendanceCountFilter] = React.useState<
    'late' | 'missed' | null
  >(null);

  // Update statusFilter when listType changes (reset count chip filter when data changes)
  React.useEffect(() => {
    const newFilter = getInitialStatusFilter();
    setStatusFilter(newFilter);
    setAttendanceCountFilter(null);
  }, [config, listType, type]);

  const [rowsPerPage, setRowsPerPage] = React.useState(10);

  const [sortDescriptor, setSortDescriptor] = React.useState<any>({
    column: 'age',
    direction: 'ascending'
  });

  const [selectedLabel, setSelectedLabel] = useState<any>('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedDepartment, setSelectedDepartment] = useState('Departments');
  const [selectedDepartmentCode, setSelectedDepartmentCode] = useState('');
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
  const [isFileOpen, setIsFileOpen] = useState(false);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [isImage, setIsImage] = useState(false);

  // Fetch roles for UMS
  useEffect(() => {
    const fetchRoles = async () => {
      if (type === 'ums' && availableRoles.length === 1) {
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
  }, [type, availableRoles.length]);

  // Fetch positions for UMS
  useEffect(() => {
    const fetchPositions = async () => {
      if (type === 'ums' && availablePositions.length === 1) {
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
  }, [type, availablePositions.length, data]);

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

  // Ref to remember we already restored from URL (so we don't wipe quick select when URL is cleared after 200ms)
  const restoredFromUrlRef = React.useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const urlParams = new URLSearchParams(window.location.search);
    const fromDate = urlParams.get('from');
    const toDate = urlParams.get('to');

    if (fromDate && toDate) {
      // Coming back from detail page
      restoredFromUrlRef.current = true;

      const savedQuickSelect = localStorage.getItem('attms-quick-select');
      if (savedQuickSelect) {
        setSelectedKey(savedQuickSelect);
      }

      const savedDepartment = localStorage.getItem('attms-department');
      if (savedDepartment) {
        setSelectedDepartmentCode(savedDepartment);
      }
    } else {
      // Coming from other pages → reset
      setSelectedKey(null);
      setSelectedDepartment('Departments');
      setSelectedDepartmentCode('');
    }
  }, []);

  useEffect(() => {
    if (!selectedDepartmentCode) return;

    const department = departments.find(
      (dept) => dept.departmentCode === selectedDepartmentCode
    );

    if (department) {
      setSelectedDepartment(department.name);

      if (onDepartmentChange) {
        onDepartmentChange(department.departmentCode);
      }
    }
  }, [departments, selectedDepartmentCode]);

  // Sync selectedDepartmentCodeProp with local state
  useEffect(() => {
    if (
      selectedDepartmentCodeProp !== undefined &&
      selectedDepartmentCodeProp !== selectedDepartmentCode
    ) {
      if (selectedDepartmentCodeProp === '') {
        setSelectedDepartment('Departments');
        setSelectedDepartmentCode('');
      } else if (departments.length > 0) {
        const department = departments.find(
          (dept) => dept.departmentCode === selectedDepartmentCodeProp
        );
        if (department) {
          setSelectedDepartment(department.name);
          setSelectedDepartmentCode(department.departmentCode);
        }
      }
    }
  }, [selectedDepartmentCodeProp, departments]);

  // Restore department filter from localStorage for leavems only (otms resets when leaving page)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (departments.length === 0) return; // Wait for departments to load

    // Only restore for leavems; otms intentionally does not persist across page navigation
    if (type === 'leavems' && selectedDepartmentCodeProp === undefined) {
      const savedDepartmentCode = localStorage.getItem('leavems-department');

      if (savedDepartmentCode && savedDepartmentCode !== '') {
        const department = departments.find(
          (dept) => dept.departmentCode === savedDepartmentCode
        );
        if (department) {
          setSelectedDepartment(department.name);
          setSelectedDepartmentCode(department.departmentCode);
          // Notify parent component
          if (onDepartmentChange) {
            onDepartmentChange(department.departmentCode);
          }
        }
      }
    }
  }, [departments, type, onDepartmentChange, selectedDepartmentCodeProp]);
  // Handle selected Items per page of LeaveBalance
  const handleSelect = (value: number, label = value.toString()) => {
    onRowsPerPageChange({ target: { value: value.toString() } }); // Call with synthetic event
    setSelectedLabel(label);
    setDropdownOpen(false);
  };

  // Set default rows per page when component mounts
  React.useEffect(() => {
    handleSelect(10, '10'); // Default to 10 rows
  }, []);

  useEffect(() => {
    if (type === 'attms') {
      setSelectedLateLabel(null);
    }
  }, [type]);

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

    // Only fetch if we're on ATMS or UMS page, user has HR_ADMIN role
    if (
      (type === 'attms' ||
        type === 'ums' ||
        type === 'leavems' ||
        type === 'otms') &&
      userRoles &&
      userRoles.includes('HR_ADMIN') &&
      departments.length === 0 &&
      !isLoadingDepartments &&
      !hasAttemptedFetchDepartments
    ) {
      fetchDepartments();
    }
  }, [type, userRoles, refreshData]);

  const [page, setPage] = React.useState(1);
  // Handle change status on leave management
  const handleStatusOnLeaveChange = (reNewStatus: any) => {
    if (typeof reNewStatus === 'object' && reNewStatus !== null) {
      const selectedStatus = reNewStatus.value || reNewStatus;
      setIsStatus(selectedStatus.currentKey);
    } else {
      setIsStatus(reNewStatus);
    }
  };

  //Handle assign role to user
  const handleAssignPosition = (reNewRole: any) => {
    if (typeof reNewRole === 'object' && reNewRole !== null) {
      const selectedPosition = reNewRole.value || reNewRole;
      setIsBastPosition(selectedPosition.currentKey);
    } else {
      setIsBastPosition(reNewRole);
    }
  };

  type LeaveBalance = {
    leave_type_id: string;
    entitle: number;
    taken: number;
    available: number;
  };

  // Open update leave balance modal
  const handleOpenUpdateLeaveBalanceModal = (
    item: any,
    balance: LeaveBalance
  ) => {
    setSelectedLeaveBalanceItem(item);
    setIsUpdateLeaveBalanceModalOpen(true);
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
    setIsSelectUserLoginId(user.id.loginId);
    setisModifyAssignRoleOpen(true);
  };

  // Handle on handleEditOpenOnLeave
  const handleEditOpenOnleave = (user: any) => {
    const user_id = user.id;
    const status = user.status;
    setIsStatus(status);
    setIsUpdateLeaveId(user_id.id);
    setIsSelectLeaveId(user.leaveId);
    setIsModifyModalOpen(true);
  };

  //handle on update assign manager
  const handleEditAssignManager = (user: any) => {
    // Set the selected user's loginId for the modal
    const userObject = user.id; // This is the full user object
    const userLoginId = userObject?.loginId || userObject?.id;
    // Extract manager loginIds from the user object
    const managers = userObject?.managerUserDto?.managers || [];
    const managerLoginIds = managers
      .map((m: any) => m?.loginId)
      .filter((id: any) => id);
    // Pass the loginId for the API call
    setUserIdList(new Set([userLoginId]));
    // Pass the full user object so modal can access managers
    setSelectedUserForManager(userObject);
    setIsApprovalOpen(true);
  };

  // Handle change on overtime
  const handleStatusChange = (newStatus: any) => {
    if (typeof newStatus === 'object' && newStatus !== null) {
      const selectedStatus = newStatus.value || newStatus;
      setIsStatus(selectedStatus.currentKey);
    } else {
      setIsStatus(newStatus);
    }
  };

  // Handle alert Modal Delete Overtim
  const handleDeleteOpen = (user: any) => {
    const user_id = user.id;
    setSelectedOverTimeRequestId(user.leaveId);
    setSelectedUserId(user_id.id);
    setIsDeleteModalOpen(true);
  };

  // Handle alert Modal Update Overtime
  const handleEditOpen = (user: any) => {
    const user_id = user.id;
    const status = user.status;
    setIsStatus(status);
    setIsUpdateUserId(user_id.id);
    setSelectedOverTimeId(user.leaveId);
    setIsEditModalOpen(true);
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
    setIsEditModalOpen(false);
    setIsDeleteModalOpen(false);
    setIsModifyModalOpen(false);
    setModalOpen(false);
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

  // Fetch current user's availableChecking status from localStorage or API
  useEffect(() => {
    const fetchCurrentUserAvailableChecking = async () => {
      try {
        const userId = localStorage.getItem('userId');
        if (!userId) {
          setCurrentUserAvailableChecking('N');
          return;
        }
        // Try to get from localStorage first (set by header component)
        const storedAvailableChecking =
          localStorage.getItem('availableChecking');
        if (storedAvailableChecking) {
          setCurrentUserAvailableChecking(storedAvailableChecking);
          return;
        }
        // Fallback: try to find in data array
        const currentUser = data?.find(
          (user: any) =>
            user.id?.id === userId ||
            user.id?.loginId === userId ||
            user.loginId === userId
        );

        if (currentUser) {
          const availableCheckingValue = currentUser.availableChecking || 'N';
          setCurrentUserAvailableChecking(availableCheckingValue);
        } else {
          // Default to 'N' if not found
          setCurrentUserAvailableChecking('N');
        }
      } catch (error) {
        setCurrentUserAvailableChecking('N');
      }
    };

    // Only fetch for attendance type
    if (type === 'attendance') {
      fetchCurrentUserAvailableChecking();
    }
  }, [type, data]);

  // getApprovedManager
  useEffect(() => {
    const fetchManagerApprover = async () => {
      // Only fetch manager approver data for specific list types that need it
      const needsManagerData =
        listType?.type === 'leavems' || listType?.type === 'otms';
      if (!needsManagerData) {
        setLoading(false);
        return;
      }
      try {
        const response = await getApprover(
          listType?.type === 'otms' ? 'OVERTIME' : 'LEAVE'
        );
        const payload = response.data.payload;
        const referrenceId = payload.referrerLoginId.loginId;
        const mappedManagers = payload?.managers?.map((manager: any) => ({
          managerId: manager.managerId,
          managerName: manager.managerName,
          loginId: manager.loginId,
          relationshipType: manager.relationshipType,
          fullName: '',
          position: '',
          department: ''
        }));
        const newPayload = [...(mappedManagers || [])];
        setData(newPayload);
        setreference(referrenceId);
      } catch (error) {
        setData([]);
        setreference('');
      } finally {
        setLoading(false);
      }
    };

    fetchManagerApprover();
  }, [listType?.type]);

  useEffect(() => {
    if (approvedata && approvedata.length > 0) {
      const loginIds = approvedata.map((data: any) => data.loginId);
      setapprovedmanager(loginIds);
    }
  }, [approvedata]);

  const [isViewMode, setIsViewMode] = useState<string>('');

  const handleUpdateDeviceStatus = async (
    status: 'ACTIVE' | 'INACTIVE',
    device: any
  ) => {
    setApproveLoading(true);
    try {
      await updateDeviceStatus(device.deviceId, Number(device.userId), status);
      refreshData?.();
      setAllSelectedData?.([]);
      // Refresh the navigation pending count
      refreshDevicePendingCount();
      toast.success(
        status === 'ACTIVE'
          ? 'Device approved successfully.'
          : 'Device rejected successfully.'
      );
    } catch (e) {
      console.error(e);
      showToast(`Error updating device status: ${e}`);
    } finally {
      setApproveLoading(false);
    }
  };

  // Update on page leave management
  const handleUpdateStatusLeave = async () => {
    setIsLoading(true);
    try {
      const response = await upDateStatusLeave(isStatus, [
        Number(isSelectLeaveId)
      ]);
      setIsLoading(false);
      setIsModifyModalOpen(false);
      return response;
    } catch (e) {
      return e;
    }
  };

  // Handle select leave management (merge across pages — Table only reports current page keys)
  const handleOnSelectChanges = (keys: any, opts?: { clearAll?: boolean }) => {
    if (keys === 'all') {
      // Sort filteredItems to match current sort order, then create keys from all items
      const sortedFilteredItems = [...filteredItems].sort((a, b) => {
        const first = a[sortDescriptor.column];
        const second = b[sortDescriptor.column];
        const cmp = first < second ? -1 : first > second ? 1 : 0;
        return sortDescriptor.direction === 'descending' ? -cmp : cmp;
      });

      const allKeys: Set<string> = new Set(
        sortedFilteredItems.map((item: any) => String(item.staticId))
      );

      if (
        selectedKeys.size === allKeys.size &&
        [...selectedKeys].every((key) => allKeys.has(key))
      ) {
        // Deselect all
        setSelectedKeys(new Set());
        setAllSelectedData([]);
        setLeaveIds([]);
      } else {
        // Select all
        setSelectedKeys(allKeys);
        setAllSelectedData(sortedFilteredItems); // store all, not only PENDING
        setLeaveIds(sortedFilteredItems.map((item: any) => item.leaveId));
      }
      return;
    }

    if (keys.size === 0) {
      if (opts?.clearAll) {
        setSelectedKeys(new Set());
        setAllSelectedData([]);
        setLeaveIds([]);
        return;
      }
      const currentPageIds = new Set(
        sortedItems.map((item: any) => String(item.staticId))
      );

      // Distinguish:
      // - Header "Unselect all" => current page was fully selected before this event.
      // - Unselecting the last remaining row on the current page => current page was NOT fully selected.
      const selectedOnThisPageCount = Array.from(selectedKeys).filter((id) =>
        currentPageIds.has(String(id))
      ).length;
      const isHeaderUnselectAll =
        currentPageIds.size > 0 &&
        selectedOnThisPageCount === currentPageIds.size;

      if (isHeaderUnselectAll) {
        setSelectedKeys(new Set());
        setAllSelectedData([]);
        setLeaveIds([]);
        return;
      }

      const mergedKeySet = new Set<string>();
      selectedKeys.forEach((id) => {
        if (!currentPageIds.has(String(id))) mergedKeySet.add(String(id));
      });
      const newAllSelected = filteredItems.filter((item: any) =>
        mergedKeySet.has(String(item.staticId))
      );
      setSelectedKeys(mergedKeySet);
      setAllSelectedData(newAllSelected);
      setLeaveIds(newAllSelected.map((item: any) => item.leaveId));
      return;
    }

    const currentPageIds = new Set(
      sortedItems.map((item: any) => String(item.staticId))
    );
    const incoming = new Set(
      Array.from(keys as Set<string>).map((k) => String(k))
    );
    const mergedKeySet = new Set<string>();
    selectedKeys.forEach((id) => {
      if (!currentPageIds.has(String(id))) mergedKeySet.add(String(id));
    });
    incoming.forEach((id) => mergedKeySet.add(id));
    const newAllSelected = filteredItems.filter((item: any) =>
      mergedKeySet.has(String(item.staticId))
    );
    setSelectedKeys(mergedKeySet);
    setAllSelectedData(newAllSelected);
    setLeaveIds(newAllSelected.map((item: any) => item.leaveId));
  };

  // Handle multi-select for attms
  const handleOnSelectAttmsChanges = (keys: any) => {
    if (keys === 'all') {
      const allKeys = new Set<string>(
        filteredItems.map((item: any) =>
          String(item.id?.loginId || item.id?.id)
        )
      );
      if (
        selectedUserIds.size === allKeys.size &&
        [...selectedUserIds].every((key) => allKeys.has(key))
      ) {
        // Currently all selected — deselect all
        setSelectedUserIds(new Set());
      } else {
        // Select all items
        setSelectedUserIds(allKeys);
      }
      return;
    }

    if (keys.size === 0) {
      setSelectedUserIds(new Set());
      return;
    }

    setSelectedUserIds(keys);
  };

  const handleOnSelectOtmsChanges = (
    keys: any,
    opts?: { clearAll?: boolean }
  ) => {
    const overtimeIdsFromRows = (rows: any[]) =>
      rows.flatMap((item: any) =>
        Array.isArray(item.overtimeId) ? item.overtimeId : [item.overtimeId]
      );

    if (keys === 'all') {
      // Sort filteredItems to match current sort order, then create keys from all items
      const sortedFilteredItems = [...filteredItems].sort((a, b) => {
        const first = a[sortDescriptor.column];
        const second = b[sortDescriptor.column];
        const cmp = first < second ? -1 : first > second ? 1 : 0;
        return sortDescriptor.direction === 'descending' ? -cmp : cmp;
      });

      const allKeys: Set<string> = new Set(
        sortedFilteredItems.map((item: any) => String(item.staticId))
      );
      if (
        selectedKeys.size === allKeys.size &&
        [...selectedKeys].every((key) => allKeys.has(key))
      ) {
        // Currently all selected — deselect all
        setSelectedKeys(new Set());
        setAllSelectedData([]);
        setOvertimeIds([]);
      } else {
        // Select all items
        setSelectedKeys(allKeys);
        setAllSelectedData(sortedFilteredItems);
        setOvertimeIds(overtimeIdsFromRows(sortedFilteredItems));
      }
      return;
    }
    if (keys.size === 0) {
      if (opts?.clearAll) {
        setSelectedKeys(new Set());
        setAllSelectedData([]);
        setOvertimeIds([]);
        return;
      }
      const currentPageIds = new Set(
        sortedItems.map((item: any) => String(item.staticId))
      );

      // Distinguish:
      // - Header "Unselect all" => current page was fully selected before this event.
      // - Unselecting the last remaining row on the current page => current page was NOT fully selected.
      const selectedOnThisPageCount = Array.from(selectedKeys).filter((id) =>
        currentPageIds.has(String(id))
      ).length;
      const isHeaderUnselectAll =
        currentPageIds.size > 0 &&
        selectedOnThisPageCount === currentPageIds.size;

      if (isHeaderUnselectAll) {
        setSelectedKeys(new Set());
        setAllSelectedData([]);
        setOvertimeIds([]);
        return;
      }

      const mergedKeySet = new Set<string>();
      selectedKeys.forEach((id) => {
        if (!currentPageIds.has(String(id))) mergedKeySet.add(String(id));
      });
      const newAllSelected = filteredItems.filter((item: any) =>
        mergedKeySet.has(String(item.staticId))
      );
      setSelectedKeys(mergedKeySet);
      setAllSelectedData(newAllSelected);
      setOvertimeIds(overtimeIdsFromRows(newAllSelected));
      return;
    }
    const currentPageIds = new Set(
      sortedItems.map((item: any) => String(item.staticId))
    );
    const incoming = new Set(
      Array.from(keys as Set<string>).map((k) => String(k))
    );
    const mergedKeySet = new Set<string>();
    selectedKeys.forEach((id) => {
      if (!currentPageIds.has(String(id))) mergedKeySet.add(String(id));
    });
    incoming.forEach((id) => mergedKeySet.add(id));
    const newAllSelected = filteredItems.filter((item: any) =>
      mergedKeySet.has(String(item.staticId))
    );
    setSelectedKeys(mergedKeySet);
    setAllSelectedData(newAllSelected);
    setOvertimeIds(overtimeIdsFromRows(newAllSelected));
  };

  // Handle multi-select for devicems — use filteredItems so selection respects status filter
  const handleOnSelectDeviceChanges = (keys: any) => {
    // Use filteredItems so "select all" only selects visible (e.g. INACTIVE) devices
    const allData: any = [...filteredItems];
    if (keys === 'all') {
      const allKeys: Set<string> = new Set(
        allData.map((item: any) => String(item.id))
      );
      if (
        selectedDeviceKeys.size === allKeys.size &&
        [...selectedDeviceKeys].every((key) => allKeys.has(key))
      ) {
        // Currently all selected — deselect all
        setSelectedDeviceKeys(new Set());
        setAllSelectedData([]);
      } else {
        // Update selectedDeviceKeys and other states (only filtered devices)
        setSelectedDeviceKeys(allKeys);
        setAllSelectedData(allData);
      }
      return;
    }
    if (keys.size === 0) {
      setSelectedDeviceKeys(new Set());
      setAllSelectedData([]);
      return;
    }
    const selectedArray = Array.from(keys) as string[];
    // Resolve selection from currently visible (filtered) items only
    const updatedSelectedData = allData.filter((item: any) =>
      selectedArray.includes(String(item.id))
    );
    const validKeys = new Set<string>(
      updatedSelectedData.map((item: any) => String(item.id))
    );
    setSelectedDeviceKeys(validKeys);
    setAllSelectedData(updatedSelectedData);
  };

  // Update Leavems by selected
  const handleUpdateStatusLeavems = async (status: any) => {
    const data = allSelectedData || [];
    if (!data.length) {
      showToast('No data found to update.');
      return;
    }

    if (status === 'ACCEPTED') setApproveLoading(true);
    else if (status === 'REJECTED') setRejectLoading(true);

    try {
      const userIds: number[] = [];
      const allLeaveIds: number[] = [];

      // Collect all leave IDs and user IDs
      for (const item of data) {
        const leaveIds = Array.isArray(item.leaveId)
          ? item.leaveId
          : [item.leaveId];
        allLeaveIds.push(...leaveIds);
        // Collect user IDs
        const userId = item?.id?.id;
        if (userId && !userIds.includes(userId)) userIds.push(userId);
      }

      // Make a single API call with all leave IDs
      await upDateNewStatusLeave(status, allLeaveIds);

      refreshData?.();
      setAllSelectedData([]);
      handleOnSelectChanges(new Set(), { clearAll: true });
      // Refresh the navigation pending count with current date range
      if (dateValue?.start && dateValue?.end) {
        refreshLeavePendingCount({
          start: dateValue.start,
          end: dateValue.end
        });
      } else {
        refreshLeavePendingCount();
      }

      toast.success(`Leave request ${status.toLowerCase()} successfully.`);

      // Send notifications
      // if (userIds.length > 0) {
      //   try {
      //     await sendWebPushNotification({
      //       title:
      //         status === 'ACCEPTED'
      //           ? 'Leave Request Approved'
      //           : 'Leave Request Rejected',
      //       body:
      //         status === 'ACCEPTED'
      //           ? 'Your leave request has been approved.'
      //           : 'Your leave request has been rejected.',
      //       icon: '/logo/kosign.png',
      //       badge: '/logo/kosign.png',
      //       url: '/summary/leave',
      //       image: null,
      //       userIds: userIds
      //     });
      //   } catch (notifError) {
      //     console.error('Failed to send push notifications:', notifError);
      //   }
      // }
    } catch (error: any) {
      showToast(error?.data?.message);
    } finally {
      if (status === 'ACCEPTED') setApproveLoading(false);
      else if (status === 'REJECTED') setRejectLoading(false);
    }
  };

  // Handler to open confirmation modal for approve/reject
  const handleOpenApproveRejectConfirm = (
    type: 'leavems' | 'otms',
    action: 'ACCEPTED' | 'REJECTED',
    user?: any,
    isBulk?: boolean
  ) => {
    // For bulk: only proceed when selection is valid
    if (isBulk) {
      if (selectedKeys.size === 0) {
        showToast('Please select at least one request to approve or reject.');
        return;
      }
      const hasApprovable = allSelectedData.some((item: any) =>
        canUserApproveRequest(item)
      );
      if (!hasApprovable) {
        showToast('No selected request can be approved or rejected by you.');
        return;
      }
    }
    setPendingApproveRejectAction({ type, action, user, isBulk });
    setIsConfirmApproveRejectModalOpen(true);
  };

  // Handler to confirm and execute approve/reject action
  const handleConfirmApproveReject = async () => {
    if (!pendingApproveRejectAction) return;

    const { type, action, user, isBulk } = pendingApproveRejectAction;

    // Set loading state based on action type
    if (action === 'ACCEPTED') {
      setApproveLoading(true);
    } else {
      setRejectLoading(true);
    }

    // For single actions, also set isLoading
    if (!isBulk) {
      setIsLoading(true);
    }

    try {
      if (isBulk) {
        // Handle bulk action
        if (type === 'leavems') {
          await handleUpdateStatusLeavems(action);
        } else if (type === 'otms') {
          await handleUpdateStatusOtms(action);
        }
      } else if (user) {
        // Handle single user action
        if (type === 'leavems') {
          await handleUpdateLeavemsStatus(user, action);
        } else if (type === 'otms') {
          await handleUpdateOtmsStatus(user, action);
        }
      }

      // Close modal after successful action
      setIsConfirmApproveRejectModalOpen(false);
      setPendingApproveRejectAction(null);
    } catch (error) {
      // Still close modal on error
      setIsConfirmApproveRejectModalOpen(false);
      setPendingApproveRejectAction(null);
    } finally {
      // Reset loading states
      if (!isBulk) {
        setIsLoading(false);
      }
      if (action === 'ACCEPTED') {
        setApproveLoading(false);
      } else {
        setRejectLoading(false);
      }
    }
  };

  //Update Leavems by button in colunm
  const handleUpdateLeavemsStatus = async (user: any, status: any) => {
    setIsLoading(true);

    try {
      const response = await upDateNewStatusLeave(status, user.leaveId);
      refreshData?.(); // ✅ Safe optional chaining
      setAllSelectedData([]);
      // Refresh the navigation pending count with current date range
      if (dateValue?.start && dateValue?.end) {
        refreshLeavePendingCount({
          start: dateValue.start,
          end: dateValue.end
        });
      } else {
        refreshLeavePendingCount();
      }
      if (status === 'ACCEPTED') {
        toast.success('Leave request approved successfully.');
      } else {
        toast.success(' Leave request rejected successfully.');
      }

      // Send push notification to the user
      try {
        const userId = user?.id?.userId || user?.userId || user?.id?.id;
        // if (userId) {
        //   await sendWebPushNotification({
        //     title:
        //       status === 'ACCEPTED'
        //         ? 'Leave Request Approved'
        //         : 'Leave Request Rejected',
        //     body:
        //       status === 'ACCEPTED'
        //         ? `Your leave request has been approved.`
        //         : `Your leave request has been rejected.`,
        //     icon: '/logo/kosign.png',
        //     badge: '/logo/kosign.png',
        //     url: '/summary/leave',
        //     image: null,
        //     userIds: [userId]
        //   });
        // }
      } catch (notifError) {
        console.error('Failed to send push notification:', notifError);
        // Don't fail the whole operation if notification fails
      }

      return response;
    } catch (e: any) {
      showToast(e.data.message);
      // console.error('Error updating status:', e);
      return e;
    } finally {
      setIsLoading(false);
      // showToast(`After API call: isLoadingLeavems = ${isLoading}`);
      // console.log('After API call: isLoadingLeavems =', isLoading);
    }
  };

  // Update Otms by selected
  const handleUpdateStatusOtms = async (status: any) => {
    // Use the current state instead of relying on setState
    const data = allSelectedData || [];
    if (!data.length) {
      showToast('No data found to update.');
      return;
    }

    if (status === 'ACCEPTED') setApproveLoading(true);
    else if (status === 'REJECTED') setRejectLoading(true);

    try {
      const userIds: number[] = [];
      const allOvertimeIds: number[] = [];

      // Collect all overtime IDs and user IDs
      for (const item of data) {
        // Ensure overtimeId is always an array
        const overtimeIds = Array.isArray(item.overtimeId)
          ? item.overtimeId
          : [item.overtimeId];
        allOvertimeIds.push(...overtimeIds);

        // Collect user IDs for push notifications
        const userId = item?.id?.id;
        if (userId && !userIds.includes(userId)) userIds.push(userId);
      }

      // Make a single API call with all overtime IDs
      await upDateNewStatusOvertime(allOvertimeIds, status);

      // Refresh and reset state
      refreshData?.();
      setAllSelectedData([]);
      handleOnSelectOtmsChanges(new Set(), { clearAll: true });
      // Refresh the navigation pending count with current date range
      if (dateValue?.start && dateValue?.end) {
        refreshOvertimePendingCount({
          start: dateValue.start,
          end: dateValue.end
        });
      } else {
        refreshOvertimePendingCount();
      }

      toast.success(`Overtime request ${status.toLowerCase()} successfully.`);

      // Send push notifications
      // if (userIds.length > 0) {
      //   try {
      //     await sendWebPushNotification({
      //       title:
      //         status === 'ACCEPTED'
      //           ? 'Overtime Request Approved'
      //           : 'Overtime Request Rejected',
      //       body:
      //         status === 'ACCEPTED'
      //           ? 'Your overtime request has been approved.'
      //           : 'Your overtime request has been rejected.',
      //       icon: '/logo/kosign.png',
      //       badge: '/logo/kosign.png',
      //       url: '/summary/overtime',
      //       image: null,
      //       userIds: userIds
      //     });
      //   } catch (notifError) {
      //     console.error('Failed to send push notifications:', notifError);
      //   }
      // }
    } catch (error: any) {
      showToast(error?.data?.message);
    } finally {
      if (status === 'ACCEPTED') setApproveLoading(false);
      else if (status === 'REJECTED') setRejectLoading(false);
    }
  };

  // Bulk delete devices — only delete devices that are in the current filtered view
  const handleBulkDeleteDevices = async () => {
    let selectedDevices: any;
    setAllSelectedData((prevAllSelectedData: any) => {
      selectedDevices = prevAllSelectedData;
      return prevAllSelectedData;
    });

    if (selectedDevices.length > 0) {
      // Only delete devices that are in the current filter (e.g. INACTIVE only)
      const visibleIds = new Set(
        filteredItems.map((item: any) => String(item.id))
      );
      const devicesToDelete = selectedDevices.filter((device: any) =>
        visibleIds.has(String(device.id))
      );

      if (devicesToDelete.length === 0) {
        showToast('No devices selected in the current filter.');
        return;
      }

      setDeviceDeleteLoading('bulk');
      try {
        const deviceIds = devicesToDelete.map((device: any) => device.deviceId);
        const response = await deleteDevice(deviceIds);
        refreshData?.();
        setAllSelectedData([]);
        if (response?.data?.message) {
          toast.success(response.data.message);
        } else {
          toast.success(
            `${devicesToDelete.length} device(s) deleted successfully.`
          );
        }
        handleOnSelectDeviceChanges(new Set());
      } catch (error: any) {
        showToast(error.response.data.message);
      } finally {
        setDeviceDeleteLoading(null);
      }
    } else {
      showToast('No devices selected to delete.');
    }
  };

  // Single device delete (row action for INACTIVE devices)
  const handleDeleteSingleDevice = async (device: any) => {
    const deviceId = device?.deviceId;
    if (!deviceId) return;
    setDeviceDeleteLoading(deviceId);
    try {
      const response = await deleteDevice([deviceId]);
      refreshData?.();
      if (response?.data?.message) {
        toast.success(response.data.message);
      } else {
        toast.success('Device deleted successfully.');
      }
      refreshDevicePendingCount();
    } catch (error: any) {
      showToast(error?.response?.data?.message ?? 'Failed to delete device');
    } finally {
      setDeviceDeleteLoading(null);
    }
  };

  const handleConfirmDeleteDevice = () => {
    if (!deviceToDeleteConfirm) return;
    const device = deviceToDeleteConfirm;
    setDeviceToDeleteConfirm(null);
    handleDeleteSingleDevice(device);
  };

  const disabletableRows = allSelectedData.filter(
    (item: any) => item.status !== 'REJECTED'
  );

  // Get current user's loginId from session/localStorage
  const getCurrentUserLoginId = (): string => {
    // Try to get from session/localStorage
    if (typeof window !== 'undefined') {
      try {
        const accessData =
          localStorage.getItem('access') || sessionStorage.getItem('access');
        if (accessData) {
          const sessionData = JSON.parse(accessData);
          return sessionData?.userId;
        }
      } catch (e) {
        console.error('Error parsing session data:', e);
      }
    }
    // Fallback to Redux session
    if (session?.userId || session?.id) {
      return session.userId || session.id || '';
    }
    return '';
  };
  const isApprovedByCurrentManager = (request: any): boolean => {
    const currentUserLoginId = getCurrentUserLoginId();
    if (!currentUserLoginId) return false;

    // managerApproved is an array of objects with loginId property
    if (!Array.isArray(request?.managerApproved)) return false;

    return request.managerApproved.some(
      (approval: any) =>
        approval?.loginId &&
        String(approval.loginId).trim().toLowerCase() ===
          String(currentUserLoginId).trim().toLowerCase()
    );
  };

  const canUserApproveRequest = (request: any): boolean => {
    // Both MANAGER_ADMIN and HR_ADMIN can only approve if they are in the approver list
    if (userRoles.includes('MANAGER_ADMIN') || userRoles.includes('HR_ADMIN')) {
      if (!request?.approver) return false;
      // If user is admin, allow everything
      if (userRoles.includes('HR_ADMIN')) {
        return true;
      }
      // Get current user's loginId from session (no API call)
      const currentUserLoginId = getCurrentUserLoginId();
      if (!currentUserLoginId) return false;
      const approvers = Array.isArray(request.approver)
        ? request.approver
        : [request.approver];
      return approvers.some((approver: any) => {
        if (!approver) return false;
        const approverLoginId =
          approver?.loginId || approver?.id?.loginId || approver?.id;
        if (!approverLoginId) return false;
        // Compare with current user's loginId from session
        return (
          String(approverLoginId).trim().toLowerCase() ===
          String(currentUserLoginId).trim().toLowerCase()
        );
      });
    }
    return false;
  };

  //Update Otms by button in colunm
  const handleUpdateOtmsStatus = async (user: any, status: any) => {
    setIsLoading(true);
    try {
      const overtimeIds = Array.isArray(user.overtimeId)
        ? user.overtimeId
        : [user.overtimeId];
      const response = await upDateNewStatusOvertime(overtimeIds, status);
      refreshData?.();
      setAllSelectedData([]);
      // Refresh the navigation pending count with current date range
      if (dateValue?.start && dateValue?.end) {
        refreshOvertimePendingCount({
          start: dateValue.start,
          end: dateValue.end
        });
      } else {
        refreshOvertimePendingCount();
      }
      if (status === 'ACCEPTED') {
        toast.success('Overtime request approved successfully.');
      } else {
        toast.success('Overtime request rejected successfully.');
      }

      // Send push notification to the user
      try {
        const userId = user?.id?.userId || user?.userId || user?.id?.id;
        // if (userId) {
        //   await sendWebPushNotification({
        //     title:
        //       status === 'ACCEPTED'
        //         ? 'Overtime Request Approved'
        //         : 'Overtime Request Rejected',
        //     body:
        //       status === 'ACCEPTED'
        //         ? `Your overtime request has been approved.`
        //         : `Your overtime request has been rejected.`,
        //     icon: '/logo/kosign.png',
        //     badge: '/logo/kosign.png',
        //     url: '/summary/overtime',
        //     image: null,
        //     userIds: [userId]
        //   });
        // }
      } catch (notifError) {
        console.error('Failed to send push notification:', notifError);
        // Don't fail the whole operation if notification fails
      }

      return response;
    } catch (e) {
      showToast(`Error updating status: ${e}`);
      // console.error('Error updating status:', e);
      return e;
    } finally {
      setIsLoading(false);
      // showToast(`After API call: isLoadingOtms = ${isLoading}`);
      // console.log('After API call: isLoadingLeavems =', isLoading);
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
      showToast(
        e.response?.data?.message ?? e?.message ?? 'Failed to assign role'
      );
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
      toast.error(error?.response?.data?.message || 'Failed to assign role');
    } finally {
      setIsLoading(false);
    }
  };

  // Update on page OverTime
  const handleUpdateStatus = async (status: any, overtimeId: any) => {
    setIsLoading(true);
    try {
      const overtimeIds = Array.isArray(overtimeId) ? overtimeId : [overtimeId];
      const response = await upDateNewStatusOvertime(overtimeIds, status);
      // setIsReload(true);
      setIsLoading(false);
      setIsEditModalOpen(false);
      return response;
    } catch (e) {
      // setIsReload(false);
      showToast(`Error updating status: ${e}`);
      // console.error('Error updating status:', e);
      return e;
    }
  };

  // Handle single user approval
  const handleApproveUser = async (userInfo: any, showToast = true) => {
    const userId = userInfo.id?.userId;
    setUserLoading(userId, true);
    try {
      const originalData = userInfo.id;
      const userData = {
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

  // Handle bulk user approval
  const handleBulkApproveUsers = async () => {
    setApproveLoading(true);
    try {
      const selectedUsers = dataUser.filter((user: any) => {
        const loginId = user.id?.userId;
        return selectedKeys.has(loginId);
      });
      let successCount = 0;
      let errorCount = 0;
      const errors: string[] = [];
      for (const user of selectedUsers) {
        try {
          await handleApproveUser(user, false);
          successCount++;
        } catch (error: any) {
          errorCount++;
          const errorMessage =
            error?.data?.message || error?.message || 'Failed to approve';
          errors.push(`${errorMessage}`);
        }
      }
      if (successCount > 0) {
        toast.success('All selected users approved successfully');
        setSelectedKeys(new Set());
        // Refresh UMS pending count after bulk approval
        refreshUmsPendingCount();
      }
      if (errorCount > 0) {
        if (errors.length === 1) {
          toast.error(errors[0]);
        } else {
          toast.error(
            `${errorCount} users failed to approve. First error: ${errors[0]}`
          );
        }
      }
    } catch (error: any) {
      toast.error('Failed to process approval');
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

  // Handle bulk user reset
  const handleBulkResetUsers = async () => {
    setApproveLoading(true);
    try {
      const selectedUsers = dataUser.filter((user: any) => {
        const loginId = user.id?.loginId;
        return selectedKeys.has(loginId);
      });

      let successCount = 0;
      let errorCount = 0;
      const errors: string[] = [];

      for (const user of selectedUsers) {
        try {
          await handleResetUser(user, false);
          successCount++;
        } catch (error: any) {
          errorCount++;
          errors.push(`${user.id?.flnm || 'Unknown user'}: Failed to reset`);
        }
      }

      if (successCount > 0) {
        toast.success('All selected users reset successfully');
        setSelectedKeys(new Set());
        // Refresh UMS pending count after bulk unlock
        refreshUmsPendingCount();
      }

      if (errorCount > 0) {
        toast.error(`Failed to reset users`);
        console.error('Bulk reset errors:', errors);
      }
    } catch (error: any) {
      toast.error('Failed to process reset');
    } finally {
      setApproveLoading(false);
    }
  };

  const handleClick = (value: any, rowData: any, mode: any) => {
    // Do not navigate/open detail when in Unlock user tab
    if (activeTab === 'unlock_user' || activeTab === 'user_request') {
      return;
    }
    const lastSlashIndex = location.pathname.lastIndexOf('/');
    const result = location.pathname.substring(lastSlashIndex + 1);
    const uid = value?.id;

    if (result === 'attms') {
      const loginId = uid?.loginId;
      // Get the selected date range from props
      let dateParams = '';
      if (dateValue?.start && dateValue?.end) {
        // Format DateValue to YYYY-MM-DD format
        const formatDateValueToLocal = (dateValue: any) => {
          const year = dateValue.year;
          const month = String(dateValue.month).padStart(2, '0');
          const day = String(dateValue.day).padStart(2, '0');
          return `${year}-${month}-${day}`;
        };
        const fromDate = formatDateValueToLocal(dateValue.start);
        const toDate = formatDateValueToLocal(dateValue.end);
        dateParams = `?from=${fromDate}&to=${toDate}`;
      }
      router.push(`/admin/${result}/${loginId}${dateParams}`);
    }
    if (result === 'ums') {
      const id = activeTab === 'user_approval' ? uid?.id : uid?.userId;
      router.push(`/admin/${result}/${id}?user_type=${activeTab}`);
    }
    if (result === 'leave') {
      setIsOpenleaveViewModel(true);
      setUid(uid);
      setIsViewMode(mode);
    }
    if (result === 'leavems') {
      setIsOpenleaveViewModel(true);
      const leaveId = value?.leaveId;
      setUid(Array.isArray(leaveId) ? leaveId[0] : leaveId);
      setIsViewMode(mode);
    }
    if (result === 'overtime') {
      setIsOpenViewModel(true);
      setUid(uid);
    }
    if (result === 'otms') {
      setIsOpenViewModel(true);
      const overtimeId = value?.overtimeId;
      setUid(Array.isArray(overtimeId) ? overtimeId[0] : overtimeId);
    }
  };

  /* ----- Keep do not delete -----*/
  const handleLeaveDelete = (value: any, rowData: any) => {
    setIsOpenleaveDeleteModel(true);
    setUid(value?.id);
  };

  const [isOpenAddleaveModel, setIsOpenAddleaveViewModel] = useState(false);
  const [isAttendanceModalOpen, setIsAttendanceModalOpen] = useState(false);
  const [isStepUIVisible, setIsStepUIVisible] = useState(false);
  const [currentOvertimeStep, setCurrentOvertimeStep] = useState<number>(1);
  // Track edited times for each row (keyed by overtimeId)
  const [editedTimes, setEditedTimes] = useState<
    Record<
      number,
      {
        startTime: string;
        endTime: string;
        originalStartTime: string;
        originalEndTime: string;
        overTimeType: string;
      }
    >
  >({});

  // Date selection modal state (shown before step UI)
  const [isDateSelectionModalOpen, setIsDateSelectionModalOpen] =
    useState(false);
  const [importStartDate, setImportStartDate] = useState<string>('');
  const [importEndDate, setImportEndDate] = useState<string>('');
  // Month Working Days tab (Filter by Year + Add New Entry in client)
  const [workingDaysYear, setWorkingDaysYear] = useState<number>(() =>
    new Date().getFullYear()
  );
  const [workingDaysAddModalOpen, setWorkingDaysAddModalOpen] = useState(false);
  // Overtime Balances tab (Month/Year + Initialize in client header)
  const now = new Date();
  const [overtimeBalancesMonth, setOvertimeBalancesMonth] = useState(
    () => now.getMonth() + 1
  );
  const [overtimeBalancesYear, setOvertimeBalancesYear] = useState(() =>
    now.getFullYear()
  );
  const [isOvertimeBalancesInitModalOpen, setIsOvertimeBalancesInitModalOpen] =
    useState(false);
  const OTMS_BALANCES_MONTH_NAMES = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December'
  ];
  const OTMS_BALANCES_YEARS = ((): number[] => {
    const y = new Date().getFullYear();
    const years: number[] = [];
    for (let i = y + 1; i >= 2020; i--) years.push(i);
    return years;
  })();
  const generateWorkingDaysYears = (): number[] => {
    const currentYear = new Date().getFullYear();
    const startYear = 2020;
    const endYear = currentYear + 2;
    const years: number[] = [];
    for (let year = endYear; year >= startYear; year--) years.push(year);
    return years;
  };
  // Salary Import Handler - Show date selection modal first
  const handleImportSalaryFile = () => {
    // Reset dates when opening modal
    setImportStartDate('');
    setImportEndDate('');
    setIsDateSelectionModalOpen(true);
  };

  const handleDownloadSalaryImportTemplate = async () => {
    try {
      await downloadSalaryImportTemplate();
      toast.success('Salary import template downloaded');
    } catch (error: any) {
      toast.error(
        error?.message || 'Failed to download salary import template'
      );
      throw error;
    }
  };

  // Handle date selection confirmation
  const handleDateSelectionConfirm = () => {
    if (
      !importStartDate ||
      !importEndDate ||
      !/^\d{4}-\d{2}-\d{2}$/.test(importStartDate) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(importEndDate)
    ) {
      toast.error('Please select valid start and end dates');
      return;
    }
    // Validate that end date is not earlier than start date
    if (importEndDate < importStartDate) {
      toast.error('End date must be after or equal to start date');
      return;
    }
    // Convert YYYY-MM-DD strings to DateValue format
    const startDateValue = parseAbsoluteToLocal(`${importStartDate}T00:00:00Z`);
    const endDateValue = parseAbsoluteToLocal(`${importEndDate}T00:00:00Z`);

    // Update the date range in parent component to trigger data fetch
    if (onDateChange) {
      onDateChange({
        start: startDateValue,
        end: endDateValue
      } as any); // Type cast to match actual usage (RangeValue<DateValue> with start/end)
    }
    setIsDateSelectionModalOpen(false);
    setIsStepUIVisible(true);
    setCurrentOvertimeStep(1); // Reset to step 1 when opening step UI
  };

  // Reset step when step UI is closed
  useEffect(() => {
    if (!isStepUIVisible) {
      setCurrentOvertimeStep(1);
      setEditedTimes({}); // Clear edited times when step UI is hidden
      setImportStartDate('');
      setImportEndDate('');
    }
  }, [isStepUIVisible]);

  // Handler to close step UI and return to normal view
  const handleCloseStepUI = () => {
    setIsStepUIVisible(false);
    setCurrentOvertimeStep(1);
    setEditedTimes({});
    setImportStartDate('');
    setImportEndDate('');
  };

  // Handle time update from modal

  // Route to edit leaveManagement
  const editclick = (value: any, rowData: any) => {
    const lastSlashIndex = location.pathname.lastIndexOf('/');
    const result = location.pathname.substring(lastSlashIndex + 1);
    const uid = value?.id;
    if (result === 'overtime') {
      setIsOpenUpdateModel(true);
      setIsCloseUpdateModel(false);
      setUid(uid);
      // router.push(`/admin/editOT/${uid}`);
    } else if (result === 'leavems') {
      router.push(`/admin/${result}/${value.leaveId}/${uid?.id}`);
    }
  };
  const DeleteLeavems = async (value: any, rowData: any) => {
    try {
      // Delete associated file first if exists
      if (value.file && value.file.trim() !== '') {
        try {
          await deleteFile(value.file); // Use 'file' property, not 'fileName'
        } catch (fileError) {
          // Log file deletion error but don't fail the whole operation
          console.error('Error deleting file:', fileError);
        }
      }
      // Then delete leave request
      const response = await deleteleavemsByID(value.leaveId, value.user.id);
      toast.success('Delete Succesfully');
      return response;
    } catch (error) {
      toast.error('Delete unSuccesfully');
      return error;
    }
  };
  // TO view overtime list
  const handleOvertimeClick = (value: any, rowData: any) => {
    setIsOpenViewModel(true);
    setUid(value?.id);
  };

  /* ----- Keep do not delete -----*/
  const handleEditClick = (value: any, rowData: any, mode: any) => {
    const lastSlashIndex = location.pathname.lastIndexOf('/');
    const result = location.pathname.substring(lastSlashIndex + 1);
    if (result === 'leave') {
      setIsOpenleaveViewModel(true);
      setUid(value?.id);
      setIsViewMode(mode);
    }
    if (result === 'leavems') {
      setIsOpenleaveViewModel(true);
      setUid(value?.leaveId);
      setIsViewMode(mode);
    }
  };
  const [visible, setVisible] = useState(false);

  const deleteclick = () => {
    setVisible(true); // Show modal on delete click
  };

  const closeModal = () => {
    setVisible(false); // Close modal
  };

  const hasSearchFilter = Boolean(filterValue);
  const isJSON = (str: string) => {
    try {
      const json = JSON.parse(str);
      return typeof json === 'object';
    } catch (e) {
      return false;
    }
  };

  const handleSwitchToCheckAttendance = () => {
    // Get session data from localStorage
    const sessionData = localStorage.getItem('access');
    const tid = localStorage.getItem('tid');

    if (!sessionData && !tid) {
      toast.error('No session data available. Please log in again.');
      return;
    }

    // Open attendance scan in modal
    setIsAttendanceModalOpen(true);
  };

  // Handle messages from iframe
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;

      if (event.data.type === 'SHOW_TOAST') {
        if (event.data.toastType === 'success') {
          toast.success(event.data.message);
        } else if (event.data.toastType === 'error') {
          toast.error(event.data.message);
        }
      } else if (event.data.type === 'CLOSE_MODAL') {
        setIsAttendanceModalOpen(false);
        // Refresh data if needed
        if (refreshData) {
          refreshData();
        }
      }
    };

    if (isAttendanceModalOpen) {
      window.addEventListener('message', handleMessage);
    }

    return () => {
      window.removeEventListener('message', handleMessage);
    };
  }, [isAttendanceModalOpen, refreshData]);

  // Define a table header
  const headerColumns = React.useMemo(() => {
    if (visibleColumns === 'all') return columns;
    return columns.filter((column: any) =>
      Array.from(visibleColumns).includes(column.uid)
    );
  }, [visibleColumns, columns]);

  function mapStatusLabel(status: string): string {
    switch (status?.toUpperCase()) {
      case 'REQUEST':
        return 'Request';
      case 'PENDING':
        return 'Pending';
      case 'ACCEPTED':
        return 'Accepted';
      case 'APPROVED':
        return 'Approved';
      case 'ACTIVE':
        return 'Active';
      case 'REJECTED':
        return 'Rejected';
      case 'INACTIVE':
        return 'Inactive';
      default:
        return status;
    }
  }

  // Handler for leavems tab filter clicks
  const handleLeavemsStatusTabClick = React.useCallback(
    (status: string) => {
      if (status === 'All') {
        // Show all - set to All statuses
        const statusOptions = config?.statusOptions || [];
        const allStatuses = statusOptions
          .map((option: any) => option.uid)
          .filter((uid: string) => uid !== 'All');
        setStatusFilter(new Set<string>(['All', ...allStatuses]));
      } else {
        // Map display names to actual status values
        // For Accepted, include both ACCEPTED and APPROVED
        if (status === 'Accepted') {
          setStatusFilter(new Set<string>(['ACCEPTED', 'APPROVED']));
        } else {
          const statusMap: { [key: string]: string } = {
            Request: 'REQUEST',
            Pending: 'PENDING',
            Rejected: 'REJECTED'
          };
          const actualStatus = statusMap[status] || status;
          setStatusFilter(new Set<string>([actualStatus]));
        }
      }
      setPage(1); // Reset to first page when filtering
    },
    [config]
  );
  const filteredItems = React.useMemo(() => {
    let filteredUsers: any = [...users];
    const currentConfig = config;
    const { initialVisibleColumns, statusOptions } = currentConfig;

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
    // Only apply statusFilter for types other than 'attms'
    if (type !== 'attms' && !statusFilter.has('All')) {
      // If no status is selected (empty filter), show no records
      if (Array.from(statusFilter).length === 0) {
        filteredUsers = [];
      } else {
        filteredUsers = filteredUsers.filter((user: any) => {
          const normalize = (value: string) =>
            value.toLowerCase().replace(/[^a-z]/g, '');
          const statusArray = Array.from(statusFilter).map((status) =>
            normalize(String(status))
          );

          // For attendance type, filter based on the actual field values
          if (type === 'attendance') {
            // Use the new combined status fields
            const checkInStatus = user.checkInStatus || 'Normal';
            const checkOutStatus = user.checkOutStatus || 'Normal';

            // Map the data values to filter values
            const mapStatusToFilter = (status: string, type: 'in' | 'out') => {
              if (status === 'Missed') {
                return type === 'in' ? 'Missed Check In' : 'Missed Check Out';
              } else if (status === 'Late') {
                return 'Late Check In';
              } else if (status === 'Early') {
                return 'Early Check Out';
              } else {
                return 'Normal';
              }
            };

            const checkInFilterStatus = mapStatusToFilter(checkInStatus, 'in');
            const checkOutFilterStatus = mapStatusToFilter(
              checkOutStatus,
              'out'
            );

            const userStatuses = [
              normalize(checkInFilterStatus),
              normalize(checkOutFilterStatus)
            ];

            return userStatuses.some((userStatus) =>
              statusArray.includes(userStatus)
            );
          } else {
            // For other types, use the original logic
            const userStatuses = [
              normalize(mapStatusLabel(user.status || '')),
              normalize(user.checkInStatus || ''),
              normalize(user.checkOutStatus || '')
            ];

            return userStatuses.some((userStatus) =>
              statusArray.includes(userStatus)
            );
          }
        });
      }
    }

    // Apply department filtering for UMS
    if (type === 'ums' && selectedDepartment !== 'Departments') {
      filteredUsers = filteredUsers.filter((user: any) => {
        // Handle both object and string department formats
        const userDepartment =
          typeof user.department === 'object'
            ? user.department?.name || ''
            : user.department || '';
        return userDepartment === selectedDepartment;
      });
    }

    // Apply role filtering for UMS
    if (type === 'ums' && selectedRole !== 'All Roles') {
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
    // Apply position filtering for UMS
    if (type === 'ums' && selectedPosition !== 'All Positions') {
      filteredUsers = filteredUsers.filter((user: any) => {
        const userPosition = user.position || '';
        return userPosition === selectedPosition;
      });
    }
    return filteredUsers;
  }, [
    users,
    filterValue,
    statusFilter,
    hasSearchFilter,
    type,
    selectedDepartment,
    selectedRole,
    selectedPosition
  ]);
  // Function to format time
  const formatTimeTo12Hour = (time: string) => {
    if (!time) return ''; // Handle empty values
    const [hours, minutes] = time.split(':');
    const hour = parseInt(hours, 10);
    const period = hour >= 12 ? 'PM' : 'AM';
    const formattedHour = hour % 12 || 12; // Convert 0 to 12
    return `${formattedHour}:${minutes} ${period}`;
  };

  const formatTimeForInput = (time: string) => {
    if (!time) return '';

    // If already in HH:MM format, return as is
    if (/^\d{2}:\d{2}$/.test(time)) {
      return time;
    }

    // Handle HH:MM:SS format (strip seconds)
    if (/^\d{2}:\d{2}:\d{2}$/.test(time)) {
      return time.substring(0, 5); // Return HH:MM part
    }

    // If in 12-hour format (e.g., "1:30 PM")
    if (time.includes('AM') || time.includes('PM')) {
      const [timePart, period] = time.split(' ');
      const [hours, minutes] = timePart.split(':');
      let hour24 = parseInt(hours, 10);
      if (period === 'PM' && hour24 !== 12) {
        hour24 += 12;
      } else if (period === 'AM' && hour24 === 12) {
        hour24 = 0;
      }
      return `${String(hour24).padStart(2, '0')}:${minutes || '00'}`;
    }

    // Try to parse and format if it's in a different format
    const timeMatch = time.match(/(\d{1,2}):?(\d{2})?/);
    if (timeMatch) {
      const hours = parseInt(timeMatch[1], 10);
      const minutes = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
      return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(
        2,
        '0'
      )}`;
    }

    return time;
  };

  const renderTimeInput = (field: 'startTime' | 'endTime', user: any) => {
    if (type !== 'otms') return null;

    if (isStepUIVisible && currentOvertimeStep === 1) {
      // Determine overtimeId
      const overtimeIdRaw =
        user.overtimeId ||
        (typeof user.id === 'object' ? user.id?.id : user.id);
      const overtimeId =
        typeof overtimeIdRaw === 'number'
          ? overtimeIdRaw
          : Number(overtimeIdRaw) || 0;

      const originalTime = user[field] || '';
      const edited = editedTimes[overtimeId];

      // Get current value - prefer edited value, fallback to formatted original
      let currentValue = '';
      if (edited?.[field] !== undefined && edited[field] !== '') {
        currentValue = edited[field];
      } else if (originalTime) {
        currentValue = formatTimeForInput(originalTime);
      }

      return (
        <Input
          key={`${field}-${overtimeId}`}
          type="time"
          value={currentValue}
          onChange={(e) => {
            const value = e.target.value;

            const originalStartTime = user.startTime || '';
            const originalEndTime = user.endTime || '';
            const overTimeType = user.overTimeType || 'WEEK_DAY';

            setEditedTimes((prev) => {
              const existing = prev[overtimeId] || {
                startTime: formatTimeForInput(originalStartTime),
                endTime: formatTimeForInput(originalEndTime),
                originalStartTime,
                originalEndTime,
                overTimeType
              };

              const updated = {
                ...prev,
                [overtimeId]: {
                  ...existing,
                  [field]: value
                }
              };

              console.log('Updated editedTimes:', updated);
              return updated;
            });
          }}
          className="w-24"
          size="sm"
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onFocus={(e) => e.stopPropagation()}
          autoFocus={false}
        />
      );
    }

    // If step UI not visible, show formatted time
    return (
      <p className="text-[14px] font-normal text-black dark:text-white">
        {formatTimeTo12Hour(user[field])}
      </p>
    );
  };

  // Converts date to yyyy-mm-dd format
  function formatDate(date: any) {
    if (!(date instanceof Date)) {
      date = new Date(date);
    }
    return date.toISOString().split('T')[0];
  }

  const [dataDate, setDataDate] = useState({
    from: formatDate(addDays(new Date(), 0)), // Today
    to: formatDate(addDays(new Date(), 0)) // Today
  });

  function formatDateDelete(dateString: any) {
    const [year, month, day] = dateString.split('-');
    return `${day.padStart(2, '0')}-${month.padStart(2, '0')}-${year}`;
  }

  function mapDataOver(apiResponse: any) {
    const { requestDate, id, user, duration, reason, status, department } =
      apiResponse;
    return {
      id: user,
      department: user?.department?.name || 'Unknown Department',
      requestDate: formatDateDelete(requestDate),
      duration: duration || '0h0m',
      leaveId: id,
      reason: reason,
      status: status
    };
  }

  const handleOverTimeList = async () => {
    if (!dataDate.from || !dataDate.to) {
      console.error('Start date or end date is undefined.');
      return;
    }
    const request = {
      startDate: dataDate.from,
      endDate: dataDate.to,
      pageable: {
        page: 0,
        size: totalElements || 20,
        sort: ['']
      }
    };
    try {
      const response = await allOverTimeRuquest(request);
      const mapedData = response?.data?.payload?.content.map(mapDataOver);
      setOvertimeData(mapedData);
      setTotalElement(response?.data?.totalElements || 20);
      setDateList(response?.data?.payload?.content);
      return response;
    } catch (error) {
      return error;
    }
  };

  // Function handle DeleteOverTime
  const handleDeleteOverTime = async () => {
    setIsLoading(true); // Start loading state
    try {
      const response = await deleteOverTime(selectedOverTimeRequestId);
      // setIsReload(true);
      setIsDeleteModalOpen(false);
      setIsLoading(false);
      return response;
    } catch (error) {
      setIsLoading(false);
      // setIsReload(false);
      return error;
    }
  };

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

  // Define a type for the different user data structures
  type UserData = {
    // UMS API structure
    userId?: string;
    name?: string;
    email?: string;
    eml?: string;
    prfl_PHTG?: string;
    profilePhoto?: string;
    role?: string;
    // Additional properties from other APIs
    [key: string]: any;
  };

  // Mapping function to normalize user data
  const normalizeUserData = (
    userData: UserData,
    type: string,
    activeTab: string
  ): {
    name: string;
    email: string;
    avatarSrc: string;
  } => {
    // Different normalization logic based on API type and active tab
    if (type === 'ums') {
      if (activeTab !== 'user_approval') {
        return {
          name: userData.name || userData.flnm || 'Unknown',
          email: userData.email || userData.eml || '',
          avatarSrc: userData.profilePhoto || userData.prfl_PHTG || ''
        };
      } else {
        return {
          name: userData.flnm || userData.name || 'Unknown',
          email: userData.eml || userData.email || '',
          avatarSrc: userData.prfl_PHTG || userData.profilePhoto || ''
        };
      }
    }

    // Default fallback for other types
    return {
      name: userData.name || 'Unknown',
      email: userData.email || '',
      avatarSrc: userData.profilePhoto || ''
    };
  };

  // Role mapping for display
  const roleLabels: Record<string, string> = {
    HR_ADMIN: 'HR',
    USER: 'User',
    MANAGER_ADMIN: 'Manager'
  };

  // Format current role(s) for Assign Role modal (comma-separated labels)
  const formatAssignRoleCurrentDisplay = (roles: string | string[]) => {
    if (!roles) return '';
    const arr = Array.isArray(roles) ? roles : [roles];
    return arr
      .map((r) => roleLabels[r] || r)
      .filter(Boolean)
      .join(', ');
  };

  // Helper: return list of role labels to show (HR, Manager). User role is hidden.
  const getRoleDisplayList = (userData: UserData): string[] => {
    const roleArray = userData.role;
    if (!roleArray || !Array.isArray(roleArray) || roleArray.length === 0)
      return [];
    return roleArray
      .map((r) => roleLabels[r] || r)
      .filter((label) => label && label !== 'User');
  };

  // Helper function to get role display text (single, for backward compatibility)
  const getRoleDisplay = (userData: UserData) => {
    const list = getRoleDisplayList(userData);
    return list.length > 0 ? list[0] : null;
  };

  // Flexible User Cell Renderer Component
  const UserCellRenderer: React.FC<{
    userData: UserData;
    type: string;
    activeTab: string;
  }> = ({ userData, type, activeTab }) => {
    if (type === 'attms') {
      return (
        <User
          avatarProps={{
            radius: 'full',
            size: 'sm',
            src: userData.profilePhoto || undefined,
            classNames: {
              base: 'rounded-full overflow-hidden',
              img: 'object-cover'
            }
          }}
          classNames={{
            description: 'text-default-500',
            name: 'truncate max-w-[240px] text-black font-normal dark:text-white'
          }}
          name={userData.name || userData.fullName}
        />
      );
    }
    const { name, email, avatarSrc } = normalizeUserData(
      userData,
      type,
      activeTab
    );
    const roleDisplayList = type === 'ums' ? getRoleDisplayList(userData) : [];
    return (
      <div className="flex items-center gap-2">
        <User
          avatarProps={{
            radius: 'full',
            size: 'sm',
            src: avatarSrc
          }}
          classNames={{
            description: 'text-default-500',
            name: ` ${
              type === 'leavems' || type === 'otms'
                ? 'text-black font-normal'
                : type === 'attms' || type === 'ums'
                ? 'text-black font-normal dark:text-white'
                : 'text-default-600'
            }`
          }}
          // description={email}
          name={name}
        >
          {email}
        </User>
        {roleDisplayList.length > 0 && (
          <span className="flex flex-wrap items-center gap-1">
            {roleDisplayList.map((label) => (
              <span
                key={label}
                className="inline-block rounded-md bg-green-100 px-2 py-1 text-xs font-medium text-green-700 dark:bg-green-900 dark:text-white"
              >
                {label}
              </span>
            ))}
          </span>
        )}
      </div>
    );
  };

  const renderCell = React.useCallback(
    (user: UserData, columnKey: string | number) => {
      const cellValue = user[columnKey];

      switch (columnKey) {
        case 'id':
          if (type === 'leavems' || type === 'otms') {
            return (
              <div className="flex items-center">
                <p className="w-full max-w-full truncate font-medium text-black dark:text-white">
                  {cellValue.name}
                </p>
              </div>
            );
          }

          if (
            type !== 'leavems' ||
            type === 'otms' ||
            type === 'attms' ||
            type === 'leavebalances' ||
            type === 'ums'
          ) {
            return (
              <div className="">
                <UserCellRenderer
                  userData={cellValue}
                  type={type}
                  activeTab={activeTab}
                />
              </div>
            );
          } else {
            // Ensure we never render an object directly
            if (typeof cellValue === 'object' && cellValue !== null) {
              return String(
                cellValue.id || cellValue.name || JSON.stringify(cellValue)
              );
            }
            return cellValue;
          }
        case 'internal_id':
          if (type === 'attms' || type === 'ums') {
            return (
              <p className="text-[14px] font-normal text-black text-black dark:text-white">
                {type === 'attms' && user.internal_id ? user.internal_id : '-'}
              </p>
            );
          } else {
            // Ensure we never render an object directly
            if (typeof cellValue === 'object' && cellValue !== null) {
              return String(
                cellValue.id || cellValue.name || JSON.stringify(cellValue)
              );
            }
            return cellValue;
          }
        case 'internalId':
          if (type === 'devicems') {
            return (
              <p className="text-[14px] font-normal text-black text-black dark:text-white">
                {user.internalId || '-'}
              </p>
            );
          } else {
            // Ensure we never render an object directly
            if (typeof cellValue === 'object' && cellValue !== null) {
              return String(
                cellValue.id || cellValue.name || JSON.stringify(cellValue)
              );
            }
            return cellValue;
          }
        case 'departmentName':
          if (type === 'attms') {
            return (
              <p className="text-[14px] font-normal text-black text-black dark:text-white">
                {user.departmentName}
              </p>
            );
          } else {
            // Ensure we never render an object directly
            if (typeof cellValue === 'object' && cellValue !== null) {
              return String(
                cellValue.id || cellValue.name || JSON.stringify(cellValue)
              );
            }
            return cellValue;
          }
        case 'department':
          if (type === 'ums') {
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
          } else {
            return cellValue;
          }
        case 'manager':
          if (type === 'ums') {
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
                        // Open ApprovalModal for this user - use same pattern as handleEditAssignManager
                        if (userLoginId) {
                          setUserIdList(new Set([userLoginId]));
                          setSelectedUserForManager(userObject);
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

        case 'startWorkTime':
          return (
            <p className="text-[14px] font-normal text-black dark:text-white">
              {user.startWorkTime}
            </p>
          );
        case 'endWorkTime':
          return (
            <p className="text-[14px] font-normal text-black dark:text-white">
              {user.endWorkTime}
            </p>
          );
        case 'requestDate':
          <p className="text-[14px] font-normal text-black dark:text-white">
            {user.requestDate}
          </p>;
        case 'appliedDate':
          if (type === 'leavems' || type === 'leave') {
            return (
              <p className="text-[14px] font-normal text-black dark:text-white">
                {user.appliedDate}
              </p>
            );
          }
        case 'role':
          return (
            <div className="flex flex-col">
              <p className="capitalize text-black dark:text-white">
                {cellValue}
              </p>
              <p className="text-tiny capitalize text-default-500">
                {user.team}
              </p>
            </div>
          );

        case 'startDate':
          if (type === 'leavems') {
            // const user = cellValue;
            return (
              <p className="w-full max-w-full truncate font-normal text-black dark:text-white">
                {user.startDate} ({user.startShiftName?.toLowerCase()})
              </p>
            );
          } else {
            return (
              <p className="w-full max-w-full truncate font-normal text-black dark:text-white">
                {user.startDate} ({user.startShiftName?.[0]}
                {user.startShiftName?.slice(1).toLowerCase()})
              </p>
            );
          }

        case 'endDate':
          if (type === 'leavems') {
            // const user = cellValue;
            return (
              <p className="w-full max-w-full truncate font-normal text-black dark:text-white">
                {user.endDate} ({user.endShiftName?.toLowerCase()})
              </p>
            );
          } else {
            return (
              <p className="w-full max-w-full truncate font-normal text-black dark:text-white">
                {user.endDate} ({user.endShiftName?.[0]}
                {user.endShiftName?.slice(1).toLowerCase()})
              </p>
            );
          }

        case 'startTime':
          if (type === 'otms') {
            return renderTimeInput('startTime', user);
          }
        case 'endTime':
          if (type === 'otms') {
            return renderTimeInput('endTime', user);
          }
        case 'workDayFraction':
          if (type === 'leavems') {
            // const user = cellValue;
            return (
              <p className="text-[14px] font-normal text-black dark:text-white">
                {user.workDayFraction}
              </p>
            );
          } else {
            return (
              <p className="text-[14px] font-normal text-black dark:text-white">
                {user.workDayFraction}
              </p>
            );
          }

        case 'duration':
          if (type === 'overtime') {
            const formatDuration = (duration: string) => {
              const hoursMatch = duration.match(/(\d+)h/);
              const minutesMatch = duration.match(/(\d+)m/);

              const hours = hoursMatch ? parseInt(hoursMatch[1], 10) : 0;
              const minutes = minutesMatch ? parseInt(minutesMatch[1], 10) : 0;

              const totalHours = hours + minutes / 60;
              return Number(totalHours.toFixed(2));
            };
            return (
              <p className="text-[14px] font-normal text-black dark:text-white">
                {formatDuration(user.duration)}
              </p>
            );
          } else {
            return (
              <p className="text-[14px] font-normal text-black dark:text-white">
                {user.duration}
              </p>
            );
          }

        case 'overTimeType':
          return (
            <p className="w-full max-w-full truncate font-normal text-black dark:text-white">
              {user.overTimeType}
            </p>
          );

        case 'status':
          const normalized = String(cellValue).toUpperCase();
          return (
            <Chip
              className={`gap-1 border-none capitalize text-default-600 ${
                normalized === 'REQUEST'
                  ? '[&>span:first-child]:bg-blue-500 [&>span:first-child]:before:bg-blue-500'
                  : ''
              }`}
              color={(() => {
                if (normalized === 'REQUEST') return 'default';
                if (normalized === 'PENDING' || normalized === 'REQUESTED')
                  return 'warning';
                if (
                  normalized === 'ACCEPTED' ||
                  normalized === 'APPROVED' ||
                  normalized === 'ACTIVE'
                )
                  return 'success';
                if (normalized === 'REJECTED' || normalized === 'INACTIVE')
                  return 'danger';
                return 'default';
              })()}
              size="sm"
              variant="dot"
            >
              {mapStatusLabel(String(cellValue))}
            </Chip>
          );

        case 'reason':
          return (
            <span
              className="max-w-[300px] overflow-hidden truncate whitespace-nowrap text-black dark:text-white"
              title={cellValue}
            >
              {cellValue.length > 50
                ? `${cellValue.substring(0, 35)}...`
                : cellValue}
            </span>
          );

        case 'actions':
          if (type === 'leave') {
            return (
              <div className="relative flex items-center justify-start gap-2">
                <Dropdown className="w-[120px] min-w-[120px] rounded-lg border-1 border-default-200 bg-background p-0">
                  <DropdownTrigger>
                    <Button isIconOnly radius="full" size="sm" variant="light">
                      <VerticalDotsIcon
                        className="text-default-400"
                        width={undefined}
                        height={undefined}
                      />
                    </Button>
                  </DropdownTrigger>
                  <DropdownMenu>
                    <DropdownItem
                      key="view"
                      onClick={() => handleClick(user, uid, 'view')}
                    >
                      View
                    </DropdownItem>
                    {/* ----- Keep ----- */}
                    {/* <DropdownItem
                      onClick={() => handleEditClick(user, uid, 'edit')}
                    >
                      Edit
                    </DropdownItem>
                    <DropdownItem onClick={() => handleLeaveDelete(user, uid)}>
                      Delete
                    </DropdownItem> */}
                  </DropdownMenu>
                </Dropdown>
              </div>
            );
          } else if (type === 'leavems') {
            return (
              <div className="relative flex items-center justify-end gap-2">
                <Dropdown className="border-1 border-default-200 bg-background">
                  <DropdownTrigger>
                    <Button isIconOnly radius="full" size="sm" variant="light">
                      <VerticalDotsIcon
                        className="text-default-400"
                        width={undefined}
                        height={undefined}
                      />
                    </Button>
                  </DropdownTrigger>
                  <DropdownMenu>
                    <DropdownItem
                      key={''}
                      onClick={() => {
                        handleEditOpenOnleave(user);
                      }}
                    >
                      Edit
                    </DropdownItem>
                    <DropdownItem
                      key={''}
                      onClick={() => {
                        DeleteLeavems(user, null);
                      }}
                    >
                      Delete
                    </DropdownItem>
                  </DropdownMenu>
                </Dropdown>
              </div>
            );
          } else if (type === 'overtime') {
            return (
              <div className="relative flex items-center justify-start gap-2">
                <Dropdown className="w-[120px] min-w-[120px] rounded-lg border-1 border-default-200 bg-background p-0">
                  <DropdownTrigger>
                    <Button isIconOnly radius="full" size="sm" variant="light">
                      <VerticalDotsIcon
                        className="text-default-400"
                        width={undefined}
                        height={undefined}
                      />
                    </Button>
                  </DropdownTrigger>
                  <DropdownMenu>
                    <DropdownItem
                      key={''}
                      onClick={() => {
                        handleOvertimeClick(user, null);
                      }}
                    >
                      View
                    </DropdownItem>

                    {/* ----- Keep do not delete ----- */}
                    {/* <DropdownItem
                      onClick={() => {
                        editclick(user, null);
                      }}
                    >
                      Edit
                    </DropdownItem> */}
                  </DropdownMenu>
                </Dropdown>
              </div>
            );
          } else if (type === 'otms') {
            return (
              <div className="relative flex items-center justify-end gap-2">
                <Dropdown className="border-1 border-default-200 bg-background">
                  <DropdownTrigger>
                    <Button isIconOnly radius="full" size="sm" variant="light">
                      <VerticalDotsIcon
                        className="text-default-400"
                        width={undefined}
                        height={undefined}
                      />
                    </Button>
                  </DropdownTrigger>
                  <DropdownMenu>
                    <DropdownItem
                      key={''}
                      onClick={() => handleClick(user, null, '')}
                    >
                      View
                    </DropdownItem>
                    <DropdownItem
                      key={''}
                      onPress={() => {
                        handleEditOpen(user);
                      }}
                    >
                      Edit
                    </DropdownItem>
                    <DropdownItem
                      key={''}
                      onClick={() => {
                        handleDeleteOpen(user);
                      }}
                    >
                      Delete
                    </DropdownItem>
                  </DropdownMenu>
                </Dropdown>
              </div>
            );
          } else if (type === 'ums') {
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
                        <span className="text-sm">
                          Allow Check in/out on web
                        </span>
                        <Switch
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
                          checked={user.id?.multiDevices === 'ON'}
                          onCheckedChange={() =>
                            handleToggleMultipleDevice(user)
                          }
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
          } else if (type === 'devicems') {
            if (user.status === 'PENDING' || user.status === 'Requested') {
              // Show approve/reject buttons for PENDING/Requested users
              return (
                <div className="space-x-2">
                  <div
                    className={`flex gap-2 ${
                      approveLoading || rejecteLoading ? (
                        <Loader2 className="h-5 w-5 animate-spin text-gray-500" />
                      ) : (
                        ''
                      )
                    }`}
                  >
                    <button
                      className="cursor-pointer transition hover:opacity-80"
                      disabled={approveLoading}
                      onClick={() => handleUpdateDeviceStatus('ACTIVE', user)}
                    >
                      <p className="text-[13px] text-green-500 transition-all hover:underline">
                        Approve
                      </p>
                    </button>
                    <button
                      className="cursor-pointer transition hover:opacity-80"
                      onClick={() => setDeviceToDeleteConfirm(user)}
                    >
                      <p className="text-[13px] text-red-500 transition-all hover:underline">
                        Reject
                      </p>
                    </button>
                  </div>
                </div>
              );
            } else if (user.status === 'ACTIVE') {
              return (
                <div className="">
                  <Button
                    size="sm"
                    variant="bordered"
                    className="h-7 min-w-0 justify-center rounded-md border-none border-red-500 p-2 text-[13px]"
                    isIconOnly
                    onPress={() => setDeviceToDeleteConfirm(user)}
                    disabled={deviceDeleteLoading !== null}
                  >
                    {deviceDeleteLoading === user?.deviceId ? (
                      <Loader2 className="h-4 w-4 animate-spin text-gray-500" />
                    ) : (
                      <Trash2 className="h-4 w-4 text-red-500" />
                    )}
                  </Button>
                </div>
              );
            } else {
              return <div className="flex h-8 items-center"></div>;
            }
          }

        default:
          if (
            (type === 'leavems' ||
              type === 'otms' ||
              type === 'leave' ||
              type === 'overtime') &&
            (columnKey === 'manager1' || columnKey === 'manager2')
          ) {
            const statusKey =
              columnKey === 'manager1' ? 'manager1Status' : 'manager2Status';
            const status = user[statusKey];
            const isLeavems = type === 'leavems';
            const textAlign = isLeavems ? 'text-left' : 'text-center';
            const minHeight =
              type === 'otms' && !status ? 'min-h-[40px]' : 'min-h-[20px]';

            return (
              <div
                className={`flex ${minHeight} items-center ${
                  status ? 'gap-3' : ''
                }`}
              >
                <p
                  className={`${textAlign} text-[13px] font-normal leading-tight text-black dark:text-white`}
                >
                  {typeof cellValue === 'object' && cellValue !== null
                    ? String(
                        cellValue.id ||
                          cellValue.name ||
                          cellValue.workType ||
                          '-'
                      )
                    : cellValue || '-'}
                </p>
                {status && (
                  <Chip
                    size="sm"
                    variant="flat"
                    color={
                      status === 'ACCEPTED' || status === 'APPROVED'
                        ? 'success'
                        : status === 'REJECTED'
                        ? 'danger'
                        : status === 'PENDING'
                        ? 'warning'
                        : 'default'
                    }
                    className="text-[11px]"
                  >
                    {status === 'ACCEPTED' || status === 'APPROVED'
                      ? '✓'
                      : status === 'REJECTED'
                      ? '✗'
                      : ''}
                  </Chip>
                )}
              </div>
            );
          }

          if (
            type === 'leavems' ||
            type === 'otms' ||
            type === 'leave' ||
            type === 'overtime'
          ) {
            return (
              <p className="w-full max-w-full truncate font-normal text-black dark:text-white">
                {typeof cellValue === 'object' && cellValue !== null
                  ? String(
                      cellValue.id ||
                        cellValue.name ||
                        cellValue.workType ||
                        JSON.stringify(cellValue)
                    )
                  : cellValue}
              </p>
            );
          } else if (
            (type === 'attendance' && columnKey === 'dayIs') ||
            columnKey === 'dayOfWeek'
          ) {
            return (
              <p
                className={`${
                  cellValue === 'WEEKDAY' ||
                  cellValue === 'MONDAY' ||
                  cellValue === 'TUESDAY' ||
                  cellValue === 'WEDNESDAY' ||
                  cellValue === 'THURSDAY' ||
                  cellValue === 'FRIDAY'
                    ? ''
                    : 'text-red-500'
                }`}
              >
                {typeof cellValue === 'object' && cellValue !== null
                  ? String(
                      cellValue.id || cellValue.name || cellValue.workType || ''
                    )
                  : cellValue || ''}
              </p>
            );
          } else {
            // Ensure we never render an object directly
            if (typeof cellValue === 'object' && cellValue !== null) {
              // Handle objects with id and workType (like contracts)
              if (cellValue.id && cellValue.workType) {
                return String(
                  cellValue.id ||
                    cellValue.name ||
                    cellValue.workType ||
                    JSON.stringify(cellValue)
                );
              }
              return String(
                cellValue.id || cellValue.name || JSON.stringify(cellValue)
              );
            }
            return cellValue;
          }
      }
    },
    [
      type,
      activeTab,
      selectedKeys,
      sortedItems,
      isStepUIVisible,
      editedTimes,
      currentOvertimeStep,
      formatTimeForInput,
      formatTimeTo12Hour,
      approveLoading,
      rejecteLoading,
      deviceDeleteLoading
    ]
  );

  const onRowsPerPageChange = React.useCallback((e: any) => {
    setRowsPerPage(Number(e.target.value));
    setPage(1);
  }, []);

  const onSearchChange = React.useCallback((value: any) => {
    if (value) {
      setIsSearch(true);
      setFilterValue(value);
      setPage(1);
    } else {
      setFilterValue('');
    }
  }, []);
  // Custom handler for status filter with "All" checkbox behavior
  const handleStatusFilterChange = React.useCallback(
    (keys: any) => {
      const newKeys = new Set<string>(
        Array.from(keys).map((key) => String(key))
      );
      const statusOptions = config?.statusOptions || [];
      const allStatuses = statusOptions
        .map((option: any) => option.uid)
        .filter((uid: string) => uid !== 'All');
      if (newKeys.has('All') && !statusFilter.has('All')) {
        setStatusFilter(new Set<string>(['All', ...allStatuses]));
      }
      // If "All" is being deselected
      else if (!newKeys.has('All') && statusFilter.has('All')) {
        // Deselect all statuses
        setStatusFilter(new Set<string>());
      }
      // If individual status is being selected/deselected
      else if (!newKeys.has('All')) {
        // If all individual statuses are selected, also select "All"
        const hasAllIndividual = allStatuses.every((status: string) =>
          newKeys.has(status)
        );

        if (hasAllIndividual) {
          setStatusFilter(new Set<string>(['All', ...allStatuses]));
        } else {
          setStatusFilter(newKeys);
        }
      }
      // If "All" is already selected and individual status is being deselected
      else if (newKeys.has('All') && statusFilter.has('All')) {
        // Remove "All" and keep only the individual selections
        newKeys.delete('All');
        setStatusFilter(newKeys);
      }
    },
    [statusFilter, config]
  );

  const handleLDownloadeavbalance = () => {
    // Use leaveBalancesData if available (when activeTab === 'leavebalances'), otherwise use filteredItems
    const dataToUse =
      type === 'leavems' &&
      activeTab === 'leavebalances' &&
      leaveBalancesData.length > 0
        ? leaveBalancesData
        : filteredItems;

    const updatedFilteredItems = dataToUse.map((item: any) => {
      // Extract and flatten necessary fields
      const annualLeave = item.leaveBalanceSummary?.find(
        (balance: any) => balance.leave_type_id === 'ANNUAL_LEAVE'
      );
      const maternityLeave = item.leaveBalanceSummary?.find(
        (balance: any) => balance.leave_type_id === 'MATERNITY_LEAVE'
      );
      const specialLeave = item.leaveBalanceSummary?.find(
        (balance: any) => balance.leave_type_id === 'SPECIAL_LEAVE'
      );
      const sickLeave = item.leaveBalanceSummary?.find(
        (balance: any) => balance.leave_type_id === 'SICK_LEAVE'
      );
      const workRelatedLeave = item.leaveBalanceSummary?.find(
        (balance: any) => balance.leave_type_id === 'WORK_RELATED_LEAVE'
      );
      // Map data to match new column structure with separate Entitled, Taken, Balance columns
      const mappedData = {
        fullName: item.fullName,
        hiredDate: item.hiredDate,
        position: item.position,
        // Annual leave - separate columns
        annualLeaveEntitled: annualLeave ? annualLeave.entitle || 0 : 0,
        annualLeaveTaken: annualLeave ? annualLeave.taken || 0 : 0,
        annualLeaveBalance: annualLeave ? annualLeave.available || 0 : 0,
        // Maternity leave - separate columns
        maternityLeaveEntitled: maternityLeave
          ? maternityLeave.entitle || 0
          : 0,
        maternityLeaveTaken: maternityLeave ? maternityLeave.taken || 0 : 0,
        maternityLeaveBalance: maternityLeave
          ? maternityLeave.available || 0
          : 0,
        // Special leave - separate columns
        specialLeaveEntitled: specialLeave ? specialLeave.entitle || 0 : 0,
        specialLeaveTaken: specialLeave ? specialLeave.taken || 0 : 0,
        specialLeaveBalance: specialLeave ? specialLeave.available || 0 : 0,
        // Sick leave - separate columns
        sickLeaveEntitled: sickLeave ? sickLeave.entitle || 0 : 0,
        sickLeaveTaken: sickLeave ? sickLeave.taken || 0 : 0,
        sickLeaveBalance: sickLeave ? sickLeave.available || 0 : 0,
        // Work related leave - separate columns
        workRelatedLeaveEntitled: workRelatedLeave
          ? workRelatedLeave.entitle || 0
          : 0,
        workRelatedLeaveTaken: workRelatedLeave
          ? workRelatedLeave.taken || 0
          : 0,
        workRelatedLeaveBalance: workRelatedLeave
          ? workRelatedLeave.available || 0
          : 0
      };
      return mappedData;
    });

    // Use specialized leave balance export function
    downloadLeaveBalanceExcel(updatedFilteredItems, 'leave_balances.xlsx');
  };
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
    // Generate filename with date range
    let fileName = 'reports.xlsx';

    // Try to get date range from dateValue first, then fallback to dataDate
    let fromDate, toDate;

    if (type === 'attms' && dateValue?.start && dateValue?.end) {
      fromDate = dateValue.start;
      toDate = dateValue.end;
    } else if (dateValue?.from && dateValue?.to) {
      fromDate = dateValue.from;
      toDate = dateValue.to;
    } else if (dataDate?.from && dataDate?.to) {
      fromDate = new Date(dataDate.from);
      toDate = new Date(dataDate.to);
    }

    if (fromDate && toDate) {
      const formatDateToLocal = (date: any) => {
        if (date && 'year' in date && 'month' in date && 'day' in date) {
          // Handle DateValue object (for attms)
          const day = String(date.day).padStart(2, '0');
          const month = months[date.month - 1];
          const year = date.year;
          return `${day} ${month} ${year}`;
        } else if (date instanceof Date) {
          // Handle Date object
          const day = String(date.getDate()).padStart(2, '0');
          const month = months[date.getMonth()];
          const year = date.getFullYear();
          return `${day} ${month} ${year}`;
        }
        return 'unknown';
      };
      const fromDateStr = formatDateToLocal(fromDate);
      const toDateStr = formatDateToLocal(toDate);
      // Capitalize type (optional)
      const typeLabel = type === 'attms' ? 'Attendance' : type;
      fileName = `${typeLabel}_${fromDateStr}~${toDateStr}.xlsx`;
    }
    // For attms, filter by selected users if any are selected
    let dataToDownload = filteredItems;
    if (type === 'attms' && selectedUserIds.size > 0) {
      dataToDownload = filteredItems.filter((item: any) => {
        const itemId = String(item.id?.loginId || item.id?.id);
        const isSelected = selectedUserIds.has(itemId);
        return isSelected;
      });
      fileName = fileName.replace('.xlsx', '.xlsx');
    } else if (
      (type === 'ums' || type === 'leavems' || type === 'otms') &&
      selectedKeys.size > 0
    ) {
      dataToDownload = filteredItems.filter((item: any) => {
        const itemId = String(item.id?.loginId || item.staticId);
        const isSelected = selectedKeys.has(itemId);
        return isSelected;
      });
      fileName = fileName.replace('.xlsx', '.xlsx');
    }
    // Create a mapping of field names to display names for Excel export
    const getDisplayNameMapping = () => {
      const mapping: { [key: string]: string } = {};
      columns.forEach((column: any) => {
        mapping[column.uid] = column.name;
      });
      return mapping;
    };

    const updatedFilteredItems = dataToDownload.map((item: any) => {
      if (type === 'attendance') {
        // For attendance, exclude the id field completely
        const { id, ...itemWithoutId } = item;
        return itemWithoutId;
      } else {
        // For other types, keep the id field
        return {
          ...item,
          id: item.id?.name || item.id
        };
      }
    });

    // Transform data to use display names as column headers for Excel
    const mappedData = updatedFilteredItems.map((item: any) => {
      const mapping = getDisplayNameMapping();
      const mappedItem: { [key: string]: any } = {};

      // Only include columns that are in the initialVisibleColumns for leavems
      if (type === 'leavems' || type === 'otms') {
        const visibleColumns = config.initialVisibleColumns;
        visibleColumns.forEach((columnKey: string) => {
          if (item.hasOwnProperty(columnKey)) {
            const displayName = mapping[columnKey] || columnKey;
            mappedItem[displayName] = item[columnKey];
          }
        });
      } else {
        // For other types, include all columns as before
        Object.keys(item).forEach((key) => {
          const displayName = mapping[key] || key;
          mappedItem[displayName] = item[key];
        });
      }

      return mappedItem;
    });

    downloadExcel(mappedData, fileName);
  };
  const formatDateValue = (dateValue: DateValue): string => {
    const year = dateValue.year;
    const month = String(dateValue.month).padStart(2, '0');
    const day = String(dateValue.day).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const handleDownloadWithDetail = async () => {
    let fileName = 'reports_with_detail.xlsx';
    let startDate, endDate;
    if (dateValue?.start && dateValue?.end) {
      startDate = dateValue.start;
      endDate = dateValue.end;
    } else if (dataDate?.from && dataDate?.to) {
      startDate = new Date(dataDate.from);
      endDate = new Date(dataDate.to);
    }
    if (startDate && endDate) {
      // Format date as DDMMYYYY
      const formatDateToDDMMYYYY = (date: any) => {
        if (date && 'year' in date && 'month' in date && 'day' in date) {
          // Handle DateValue object
          const day = String(date.day).padStart(2, '0');
          const month = months[date.month - 1];
          const year = date.year;
          return `${day} ${month} ${year}`;
        }
      };
      const startDateStr = formatDateToDDMMYYYY(startDate);
      const endDateStr = formatDateToDDMMYYYY(endDate);
      fileName = `Attendance_with_detail_${startDateStr}~${endDateStr}.xlsx`;
    }
    // If no users selected, download all data (may be slower for large datasets)
    let summaryData;
    let userIds;

    if (selectedUserIds.size === 0) {
      // Download all data
      summaryData = filteredItems;
      userIds = 'all'; // Special flag to indicate all users
    } else {
      // Download only selected users
      summaryData = filteredItems.filter((item: any) =>
        selectedUserIds.has(String(item.id?.loginId || item.id?.id))
      );
      userIds = Array.from(selectedUserIds).join(',');
    }
    try {
      const request = {
        startDate: formatDateValue(dateValue.start),
        endDate: formatDateValue(dateValue.end),
        loginId: userIds === 'all' ? '' : userIds, // Empty string for all users
        dvsn_CD: selectedDepartmentCode
      };
      const response = await getUserAttendanceDetailWithDetail(request);
      const detailData = response?.data?.payload || [];

      // Filter out weekend days with no attendance records
      const filteredDetailData = detailData.filter((item: any) => {
        if (!item?.date) return false;
        const isWknd = isWeekend(new Date(item.date));
        const noCheckIn =
          item.checkIn === null ||
          item.checkIn === undefined ||
          item.checkIn === '';
        const noCheckOut =
          item.checkOut === null ||
          item.checkOut === undefined ||
          item.checkOut === '';
        // Remove weekend days where user has no check-in/out records
        if (isWknd && noCheckIn && noCheckOut) return false;
        return true;
      });

      // Remove unwanted fields from detail data (id, loginId, internalId)
      const updatedFilteredItems = filteredDetailData.map((item: any) => {
        const { id, ...rest } = item;
        return rest;
      });

      // Simple fix: Map the id field to show employee name instead of ID object
      const mappedSummaryData = summaryData.map((item: any) => {
        const { id, ...rest } = item;
        return {
          Employee: id?.fullName || id?.name || 'Unknown',
          ...rest
        };
      });

      downloadExcelWithDetail(
        mappedSummaryData,
        updatedFilteredItems,
        fileName
      );
    } catch (error) {
      toast.error(
        `Download failed: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }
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
        {/* Left side - Tab buttons and Search */}
        <div className="">
          <div className="flex flex-shrink-0 items-center justify-between gap-2 pb-2">
            {/* Search */}
            {type !== 'leavebalances' &&
              type !== 'ums' &&
              type !== 'leavems' &&
              (!userRoles.includes('HR_ADMIN') || type !== 'otms') && (
                <Input
                  aria-label="Search"
                  variant="bordered"
                  isClearable
                  size="md"
                  classNames={{
                    base: 'w-full',
                    inputWrapper: 'border-1 rounded-lg h-7 min-h-7 text-[13px]',
                    clearButton: '[&>svg]:w-[0.8em] [&>svg]:h-[0.8em]'
                  }}
                  className={`w-[50%]`}
                  placeholder={tl('Search...')}
                  startContent={<SearchIcon />}
                  value={filterValue}
                  onValueChange={onSearchChange}
                />
              )}
            {/* Handle Delete button for Devicems */}
            {type === 'devicems' && selectedDeviceKeys.size > 0 && (
              <Button
                className="flex h-7 w-[80px] justify-center space-x-1 rounded-[6px] bg-red-500 p-[6px] text-sm text-white"
                onPress={() => handleBulkDeleteDevices()}
                disabled={deviceDeleteLoading !== null}
              >
                {deviceDeleteLoading === 'bulk' ? (
                  <Loader2 className="h-5 w-5 animate-spin text-gray-500" />
                ) : (
                  <>
                    <p>Delete</p>
                  </>
                )}
              </Button>
            )}
            {/* check attendance button */}
            {type === 'attendance' &&
              isEthernet &&
              !isEthernetLoading &&
              currentUserAvailableChecking === 'Y' && (
                <>
                  <Button
                    onClick={() => handleSwitchToCheckAttendance()}
                    className="h-7 rounded-lg bg-[#596AF4] px-5 text-[12px] text-white"
                  >
                    Check Attendance
                  </Button>
                </>
              )}
            {/* Tab leavems and ums */}
            <div className="flex items-center gap-2">
              {/* Tab buttons for UMS */}
              {type === 'ums' && userRoles.includes('HR_ADMIN') && (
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
              {/* Calendar, leave balances, working days and overtime balances moved to
                  /calendar and /admin/leave-ops */}
              {/* filter by department in attms, ums, leavems, otms */}
              <div className="flex items-center gap-2">
                {activeTab === 'workingdays' && (
                  <div className="flex items-center gap-2">
                    <p className="text-sm">Filter by Year</p>
                    <Select
                      aria-label="Year"
                      className="w-[120px]"
                      classNames={{
                        trigger:
                          'border rounded-lg h-7 min-h-7 px-2 bg-white dark:bg-transparent dark:text-white',
                        value: 'text-foreground'
                      }}
                      placeholder="Select Year"
                      selectedKeys={
                        workingDaysYear != null
                          ? new Set([String(workingDaysYear)])
                          : new Set()
                      }
                      onSelectionChange={(keys) => {
                        const k = Array.from(keys)[0];
                        if (k) setWorkingDaysYear(Number(k));
                      }}
                      size="sm"
                      variant="bordered"
                    >
                      {generateWorkingDaysYears().map((y) => (
                        <SelectItem key={String(y)} textValue={String(y)}>
                          {y}
                        </SelectItem>
                      ))}
                    </Select>
                  </div>
                )}
                {/* Filter by department in attms - Only HR can filter */}
                {(type === 'attms' ||
                  type === 'ums' ||
                  type === 'leavems' ||
                  (type === 'otms' &&
                    activeTab !== 'workingdays' &&
                    activeTab !== 'overtimebalances')) &&
                  userRoles &&
                  userRoles.includes('HR_ADMIN') && (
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
                            setSelectedDepartmentCode('');
                            if (onDepartmentChange) onDepartmentChange('');
                            // If the user switches back to "All Departments", clear the persisted value
                            // so leavems won't re-apply it later from localStorage.
                            if (type === 'leavems') {
                              localStorage.removeItem('leavems-department');
                            }
                            return;
                          }

                          const department = departments.find(
                            (dept) => dept.id.toString() === selectedKey
                          );
                          if (department) {
                            setSelectedDepartment(department.name);
                            setSelectedDepartmentCode(
                              department.departmentCode
                            );
                            // Only persist department for leavems; otms resets when user leaves page
                            if (type === 'leavems') {
                              localStorage.setItem(
                                'leavems-department',
                                department.departmentCode
                              );
                            }
                            if (onDepartmentChange)
                              onDepartmentChange(department.departmentCode);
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
                      {/* Role filter for UMS */}
                      {type === 'ums' && (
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
                      )}

                      {/* Position filter for UMS */}
                      {type === 'ums' && (
                        <Select
                          selectedKeys={
                            selectedPosition !== 'All Positions'
                              ? new Set([selectedPosition])
                              : new Set()
                          }
                          className="w-[150px]"
                          onSelectionChange={(keys) => {
                            const selectedKey = Array.from(keys)[0] as string;

                            if (
                              !selectedKey ||
                              selectedKey === 'All Positions'
                            ) {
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
                      )}
                    </div>
                  )}
                {/* filter this week, month, year for attms */}
                {type === 'attms' &&
                  (userRoles.includes('MANAGER_ADMIN') ||
                    userRoles.includes('HR_ADMIN')) && (
                    <div className="flex items-center gap-1">
                      <p className="text-sm">{tl('This')}</p>
                      <Select
                        className="w-[120px]"
                        placeholder={tl('Select')}
                        selectedKeys={
                          selectedKey ? new Set([selectedKey]) : new Set()
                        }
                        onSelectionChange={handleSelectionChange}
                        classNames={{
                          trigger:
                            'border rounded-lg h-7 min-h-7 px-2 bg-white dark:bg-transparent dark:text-white',
                          value: 'text-gray',
                          selectorIcon: 'text-gray-600 w-5 h-5',
                          listbox: 'p-2 shadow-lg rounded-sm [&_svg]:hidden',
                          innerWrapper: 'text-gray-600'
                        }}
                        variant="bordered"
                        size="sm"
                      >
                        <SelectItem key="this-week">{tl('Week')}</SelectItem>
                        <SelectItem key="this-month">{tl('Month')}</SelectItem>
                        <SelectItem key="this-year">{tl('Year')}</SelectItem>
                      </Select>
                      <p className="text-sm">{tl('Last')}</p>
                      <Select
                        className="w-[120px]"
                        placeholder={tl('Select')}
                        selectedKeys={
                          selectedKey ? new Set([selectedKey]) : new Set()
                        }
                        onSelectionChange={handleSelectionChange}
                        classNames={{
                          trigger:
                            'border rounded-lg h-7 min-h-7 px-2 bg-white dark:bg-transparent dark:text-white',
                          value: 'text-gray',
                          selectorIcon: 'text-gray-600 w-5 h-5',
                          listbox: 'p-2 shadow-lg rounded-sm [&_svg]:hidden',
                          innerWrapper: 'text-gray-600'
                        }}
                        variant="bordered"
                        size="sm"
                      >
                        <SelectItem key="1-month">{tl('1 month')}</SelectItem>
                        <SelectItem key="3-months">{tl('3 months')}</SelectItem>
                        <SelectItem key="1-year">{tl('1 year')}</SelectItem>
                      </Select>
                    </div>
                  )}
              </div>
              {/* Bulk action buttons for UMS tabs when users are selected */}
              {type === 'ums' &&
                (activeTab === 'user_request' || activeTab === 'unlock_user') &&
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
            {/* Date Range for ATMS - using modern DateRangePicker */}
            <div className="flex flex-1 items-center justify-end gap-1">
              {/* Calendar Navigation and Status Labels for Leavems calendar tab and leavebalances tab */}
              <div>
                {type === 'leavems' && activeTab === 'calendar' && (
                  <div className="flex justify-end gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          if (calendarRef.current) {
                            calendarRef.current.getApi().today();
                          }
                        }}
                        className="flex h-6 w-12 flex-col items-center justify-center rounded border border-[#e4e4e7] bg-white shadow-sm transition-colors hover:bg-[#f4f4f5]"
                        type="button"
                      >
                        <span className="text-xs font-normal text-[#18181b]">
                          today
                        </span>
                      </button>
                      {/* Navigation Buttons Group */}
                      <div className="flex items-center overflow-hidden rounded border border-[#e4e4e7] bg-white shadow-sm">
                        <button
                          onClick={() => {
                            if (calendarRef.current) {
                              calendarRef.current.getApi().prev();
                            }
                          }}
                          className="flex h-6 w-10 items-center justify-center border-r border-[#e4e4e7] text-[#71717a] transition-colors hover:bg-[#f4f4f5]"
                          type="button"
                        >
                          <span className="text-base font-medium">&lt;</span>
                        </button>
                        <button
                          onClick={() => {
                            if (calendarRef.current) {
                              calendarRef.current.getApi().next();
                            }
                          }}
                          className="flex h-6 w-10 items-center justify-center text-[#71717a] transition-colors hover:bg-[#f4f4f5]"
                          type="button"
                        >
                          <span className="text-base font-medium">&gt;</span>
                        </button>
                      </div>
                      {/* Month and Year Display */}
                      <span className="ml-1 whitespace-nowrap text-base font-semibold text-[#18181b] dark:text-white">
                        {currentCalendarDate.toLocaleDateString('en-US', {
                          month: 'long',
                          year: 'numeric'
                        })}
                      </span>
                    </div>
                    {/* Status Labels */}
                    <div className="flex flex-shrink-0 items-center gap-2">
                      <span className="rounded bg-[#e6f3ec] px-2 py-1 text-[13px] font-[500] text-[#00BA34]">
                        Accepted
                      </span>
                      <span className="rounded bg-[#fff4e8] px-2 py-1 text-[13px] font-[500] text-[#FF9F2D]">
                        Pending
                      </span>
                      <span className="rounded bg-[#E6F3FF] px-2 py-1 text-[13px] font-[500] text-[#0085FF]">
                        Requested
                      </span>
                      <span className="rounded bg-[#FFEBEB] px-2 py-1 text-[13px] font-[500] text-[#E92C2C]">
                        Rejected
                      </span>
                    </div>
                  </div>
                )}
                {type === 'leavems' && activeTab === 'leavebalances' && (
                  <div className="flex justify-end gap-2">
                    <Input
                      variant="bordered"
                      isClearable
                      size="md"
                      classNames={{
                        base: 'max-w-full',
                        inputWrapper:
                          'border-1 rounded-lg h-7 min-h-7 text-[13px]',
                        clearButton: '[&>svg]:w-[0.8em] [&>svg]:h-[0.8em]'
                      }}
                      className={`sm:max-w-[50%]`}
                      startContent={<SearchIcon />}
                      placeholder="Name"
                      value={searchQuery || localSearchQuery}
                      onValueChange={(value) => {
                        setLocalSearchQuery(value);
                        if (
                          setSearchQuery &&
                          typeof setSearchQuery === 'function'
                        ) {
                          setSearchQuery(value);
                        }
                      }}
                    />
                    <div className="flex items-center gap-2">
                      {userRoles.includes('HR_ADMIN') && (
                        <Button
                          color="primary"
                          onPress={() => {
                            setIsInitializeModalOpenState(true);
                            if (
                              setIsInitializeModalOpen &&
                              typeof setIsInitializeModalOpen === 'function'
                            ) {
                              setIsInitializeModalOpen(true);
                            }
                          }}
                          size="sm"
                          className="h-7 bg-[#596AF4] text-white"
                        >
                          Initialize
                        </Button>
                      )}
                      <div className="relative max-w-sm">
                        <DatePickerDemo
                          value={selectedDate}
                          onValueChange={handleDateChange}
                          renderTrigger={(date) => (
                            <div className="flex h-7 w-[130px] cursor-pointer items-center justify-center gap-4 rounded-[8px] border border-[#E4E4E7] bg-white px-[10px] py-1.5 text-sm hover:bg-[#F4F4F5] dark:bg-accent dark:hover:bg-[#2a2a2a]">
                              <span className="text-sm text-black dark:text-white">
                                {date
                                  ? format(date, 'MMM d, yyyy')
                                  : 'Pick a date'}
                              </span>
                            </div>
                          )}
                        />
                      </div>
                    </div>
                  </div>
                )}
                {type === 'otms' && activeTab === 'overtimebalances' && (
                  <div className="flex items-center justify-end gap-4">
                    <div className="flex items-center gap-2">
                      <Input
                        aria-label="Search"
                        variant="bordered"
                        isClearable
                        size="md"
                        classNames={{
                          base: 'w-full',
                          inputWrapper: 'border-1 rounded-lg h-7 min-h-7'
                        }}
                        className={`w-full`}
                        placeholder="Name"
                        startContent={<SearchIcon />}
                        value={filterValue}
                        onValueChange={onSearchChange}
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm">Month</p>
                      <Select
                        aria-label="Month"
                        className="w-[140px]"
                        classNames={{
                          trigger:
                            'border rounded-lg h-7 min-h-7 px-2 bg-white dark:bg-transparent dark:text-white',
                          value: 'text-foreground'
                        }}
                        selectedKeys={new Set([String(overtimeBalancesMonth)])}
                        onSelectionChange={(keys) => {
                          const k = Array.from(keys)[0];
                          if (k) setOvertimeBalancesMonth(Number(k));
                        }}
                        size="sm"
                        variant="bordered"
                      >
                        {OTMS_BALANCES_MONTH_NAMES.map((name, i) => (
                          <SelectItem key={String(i + 1)} textValue={name}>
                            {name}
                          </SelectItem>
                        ))}
                      </Select>
                    </div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm">Year</p>
                      <Select
                        aria-label="Year"
                        className="w-[120px]"
                        classNames={{
                          trigger:
                            'border rounded-lg h-7 min-h-7 px-2 bg-white dark:bg-transparent dark:text-white',
                          value: 'text-foreground'
                        }}
                        selectedKeys={new Set([String(overtimeBalancesYear)])}
                        onSelectionChange={(keys) => {
                          const k = Array.from(keys)[0];
                          if (k) setOvertimeBalancesYear(Number(k));
                        }}
                        size="sm"
                        variant="bordered"
                      >
                        {OTMS_BALANCES_YEARS.map((y) => (
                          <SelectItem key={String(y)} textValue={String(y)}>
                            {y}
                          </SelectItem>
                        ))}
                      </Select>
                    </div>
                    {userRoles.includes('HR_ADMIN') && (
                      <Button
                        size="sm"
                        className="h-7 bg-[#596AF4] text-white"
                        onPress={() => setIsOvertimeBalancesInitModalOpen(true)}
                      >
                        Initialize
                      </Button>
                    )}
                  </div>
                )}
              </div>
              <div>
                {(type === 'attms' ||
                  type === 'attendance' ||
                  type === 'leave' ||
                  (type === 'leavems' &&
                    activeTab !== 'calendar' &&
                    activeTab !== 'leavebalances') ||
                  type === 'overtime' ||
                  (type === 'otms' &&
                    activeTab !== 'workingdays' &&
                    activeTab !== 'overtimebalances')) && (
                  <>
                    <div className="sticky top-0 z-50 flex items-center gap-3">
                      <DateRangePicker
                        className={`relative w-[250px] rounded-lg border-[#E4E4E7] bg-transparent text-center text-sm dark:text-white ${
                          type === 'overtime' ? 'w-[200px]' : 'w-[250px]'
                        }`}
                        classNames={{
                          inputWrapper: 'h-7 min-h-7 border rounded-lg',
                          selectorButton: 'min-w-6 w-6 h-6'
                        }}
                        fullWidth
                        visibleMonths={2}
                        //granularity='day'
                        granularity={
                          type === 'overtime' ? ('month' as any) : 'day'
                        }
                        variant="bordered"
                        value={dateValue}
                        onChange={(newRange: any) => {
                          if (onDateChange) {
                            onDateChange(newRange); // ✅ update parent state
                          }
                          // Reset quick select when user manually changes date range
                          setSelectedKey(null);
                          if (typeof window !== 'undefined') {
                            localStorage.removeItem('attms-quick-select');
                          }
                        }}
                      />
                      {type === 'attendance' && (
                        <div className="flex items-center gap-2">
                          <Chip
                            size="sm"
                            variant={
                              attendanceCountFilter === 'late'
                                ? 'solid'
                                : 'flat'
                            }
                            color="warning"
                            classNames={{
                              base:
                                attendanceCountFilter === 'late'
                                  ? 'cursor-pointer'
                                  : 'cursor-pointer border border-warning-200 dark:border-warning-500/30 rounded-lg'
                            }}
                            onClick={() => {
                              if (attendanceCountFilter === 'late') {
                                setStatusFilter(getInitialStatusFilter());
                                setAttendanceCountFilter(null);
                              } else {
                                setStatusFilter(new Set(['Late Check In']));
                                setAttendanceCountFilter('late');
                              }
                            }}
                          >
                            Late: {lateCount}
                          </Chip>
                          <Chip
                            size="sm"
                            variant={
                              attendanceCountFilter === 'missed'
                                ? 'solid'
                                : 'flat'
                            }
                            color="danger"
                            classNames={{
                              base:
                                attendanceCountFilter === 'missed'
                                  ? 'cursor-pointer'
                                  : 'cursor-pointer border border-danger-200 dark:border-danger-500/30 rounded-lg'
                            }}
                            onClick={() => {
                              if (attendanceCountFilter === 'missed') {
                                setStatusFilter(getInitialStatusFilter());
                                setAttendanceCountFilter(null);
                              } else {
                                setStatusFilter(
                                  new Set([
                                    'Missed Check In',
                                    'Missed Check Out'
                                  ])
                                );
                                setAttendanceCountFilter('missed');
                              }
                            }}
                          >
                            {/* say which: a row can miss its check-in, its check-out, or both */}
                            {(() => {
                              const rows: any[] = Array.isArray(uid) ? uid : [];
                              const missIn = rows.filter(
                                (r) => r?.checkInStatus === 'Missed'
                              ).length;
                              const missOut = rows.filter(
                                (r) => r?.checkOutStatus === 'Missed'
                              ).length;
                              return missIn + missOut === missedCount
                                ? `Missed: ${missIn} in · ${missOut} out`
                                : `Missed: ${missedCount}`;
                            })()}
                          </Chip>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
              <div>
                {/* Filter */}
                {type !== 'ums' &&
                type !== 'leavebalances' &&
                type !== 'leavems' &&
                type !== 'otms' &&
                activeTab !== 'calendar' &&
                activeTab !== 'leavebalances' &&
                type !== 'overtime' &&
                type !== 'leave' &&
                // type !== 'otms' &&
                type !== 'attms' ? (
                  <Dropdown>
                    <DropdownTrigger className="hidden sm:flex">
                      <Button
                        className="h-7 bg-white px-0 dark:bg-transparent dark:text-white"
                        startContent={
                          <FilterSearch
                            variant="Bold"
                            size="16"
                            color="#596AF4"
                          />
                        }
                        endContent={<ChevronDownIcon className="text-small" />}
                        variant="flat"
                      >
                        Filter
                      </Button>
                    </DropdownTrigger>

                    <DropdownMenu
                      disallowEmptySelection
                      aria-label="Table Columns"
                      closeOnSelect={false}
                      selectedKeys={statusFilter}
                      selectionMode="multiple"
                      onSelectionChange={handleStatusFilterChange}
                    >
                      {statusOptions.map((status: any) => (
                        <DropdownItem key={status.uid} className="capitalize">
                          {tl(capitalize(status.name))}
                        </DropdownItem>
                      ))}
                    </DropdownMenu>
                  </Dropdown>
                ) : type === 'attms' ? (
                  // Manage Attendance: 8 columns by default, the per-range detail on demand
                  <Dropdown>
                    <DropdownTrigger className="hidden sm:flex">
                      <Button
                        className="h-7 bg-white px-0 dark:bg-transparent dark:text-white"
                        endContent={<ChevronDownIcon className="text-small" />}
                        variant="flat"
                      >
                        {tl('Columns')}
                      </Button>
                    </DropdownTrigger>
                    <DropdownMenu
                      disallowEmptySelection
                      aria-label="Choose columns"
                      closeOnSelect={false}
                      selectedKeys={visibleColumns}
                      selectionMode="multiple"
                      onSelectionChange={setVisibleColumns}
                      className="max-h-[60vh] overflow-y-auto"
                    >
                      {columns.map((c: any) => (
                        <DropdownItem key={c.uid}>{tl(c.name)}</DropdownItem>
                      ))}
                    </DropdownMenu>
                  </Dropdown>
                ) : (
                  <></>
                )}
              </div>
              <div className="flex items-center gap-2">
                {/* Download and handle Add Button */}
                {type === 'attendance' ||
                type === 'ums' ||
                // type === 'leavebalances' ||
                (type === 'leavems' &&
                  activeTab !== 'calendar' &&
                  activeTab !== 'leavebalances') ||
                (type === 'leavems' &&
                  activeTab === 'leavebalances' &&
                  selectedYear) ||
                (type === 'otms' &&
                  activeTab !== 'workingdays' &&
                  activeTab !== 'overtimebalances') ||
                type === 'attms' ? (
                  type === 'attms' ? (
                    <Dropdown>
                      <DropdownTrigger>
                        <Button
                          isDisabled={
                            type === 'attms'
                              ? selectedUserIds.size === 0
                              : false
                          }
                          className={`${
                            type === 'attms' ? 'min-w-14 bg-none px-0' : ''
                          } z-20 h-7 bg-white pl-2 text-black dark:bg-transparent dark:text-white`}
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
                              <path
                                fill="#129652"
                                d="M29 24.005H44V33.055H29z"
                              />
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
                          <ChevronDownIcon className="text-small" />
                        </Button>
                      </DropdownTrigger>
                      <DropdownMenu aria-label="Download options">
                        <DropdownItem
                          key="summary"
                          onClick={() => handleDownload()}
                        >
                          Download Summary
                        </DropdownItem>
                        <DropdownItem
                          key="detail"
                          onClick={() => handleDownloadWithDetail()}
                        >
                          Download with Detail
                        </DropdownItem>
                      </DropdownMenu>
                    </Dropdown>
                  ) : (
                    <Button
                      onClick={() =>
                        type === 'leavebalances' ||
                        (type === 'leavems' && activeTab === 'leavebalances')
                          ? handleLDownloadeavbalance()
                          : handleDownload()
                      }
                      className={`${
                        type === 'attms' ? 'mt-2' : ''
                      } z-20 h-7 min-w-0 bg-white px-0 text-black dark:bg-transparent dark:text-white`}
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
                  )
                ) : type === 'leavems' ||
                  type === 'otms' ||
                  type === 'devicems' ||
                  type === 'leavebalances' ? (
                  <></>
                ) : (
                  <div className="items-center justify-center">
                    <Button
                      className="h-7 items-center justify-center rounded-md bg-[#596AF4] text-white"
                      onClick={handleAddButton}
                    >
                      {type === 'leave'
                        ? tl('Request Leave')
                        : type === 'overtime'
                        ? tl('Request OT')
                        : ''}
                    </Button>
                  </div>
                )}
                {/* download excel template for salary import */}
                {type === 'otms' &&
                  activeTab !== 'workingdays' &&
                  activeTab !== 'overtimebalances' &&
                  userRoles.includes('HR_ADMIN') && (
                    <Button
                      className="h-7 items-center justify-center rounded-md bg-[#596AF4] px-2 text-white"
                      onClick={handleDownloadSalaryImportTemplate}
                    >
                      <Download className="size-4" /> Template
                    </Button>
                  )}
                {/* Overtime: Calculate (salary import); Working Day: Add New Entry */}
                {type === 'otms' &&
                  userRoles.includes('HR_ADMIN') &&
                  (activeTab === 'workingdays' ? (
                    <Button
                      className="h-7 items-center justify-center rounded-md bg-[#596AF4] text-white"
                      onPress={() => setWorkingDaysAddModalOpen(true)}
                    >
                      Add
                    </Button>
                  ) : activeTab === 'overtime' ? (
                    <Button
                      className="h-7 items-center justify-center rounded-md bg-[#596AF4] text-white"
                      onClick={handleImportSalaryFile}
                    >
                      Calculate
                    </Button>
                  ) : null)}
              </div>
            </div>
          </div>
          <div
            className={`flex items-center justify-between gap-2 ${
              type === 'ums' ? 'pb-2' : ''
            }`}
          >
            {/* Search */}
            {type === 'ums' && (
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
            )}
            {/* Bulk Role Assignment button for UMS */}
            {type === 'ums' &&
              userRoles.includes('HR_ADMIN') &&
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
                    {type == 'ums' && userRoles.includes('HR_ADMIN') && (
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
        {/* Attendance filter */}
        {type === 'attendance' && (
          <div className="flex w-full items-center justify-between gap-2 pb-2">
            <div className="flex h-7 items-center gap-0 rounded-lg border border-gray-200 px-2 shadow-md dark:border-gray-700">
              {['ALL', '5min-15min', '15min-1h', '>1h', 'Missed in / out'].map(
                (filter) => (
                  <React.Fragment key={filter}>
                    <button
                      onClick={() => {
                        setAttendanceFilter(filter);
                        onAttendanceFilterChange?.(filter);
                      }}
                      className={`cursor-pointer px-2 py-1 text-[11px] font-normal transition-colors ${
                        attendanceFilter === filter
                          ? 'font-semibold text-[#596AF4]'
                          : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200'
                      }`}
                    >
                      {filter}
                    </button>
                    {filter !== 'Missed in / out' && (
                      <span className="text-gray-300 dark:text-gray-600">
                        |
                      </span>
                    )}
                  </React.Fragment>
                )
              )}
            </div>
          </div>
        )}
        {/* Status filter tabs for leavems and otms - positioned above table */}
        {(type === 'leavems' ||
          (type === 'otms' &&
            activeTab !== 'workingdays' &&
            activeTab !== 'overtimebalances') ||
          type === 'leave' ||
          type === 'overtime') &&
          activeTab !== 'calendar' &&
          activeTab !== 'leavebalances' && (
            <div className="flex w-full items-center justify-between gap-2 pb-2">
              <div className="flex h-7 items-center gap-0 rounded-lg border border-gray-200 px-2 shadow-md dark:border-gray-700">
                <button
                  onClick={() => handleLeavemsStatusTabClick('All')}
                  className={`cursor-pointer px-1 py-2 text-[10px] font-normal transition-colors ${
                    statusFilter.has('All') ||
                    (statusFilter.size >= 4 &&
                      statusFilter.has('REQUEST') &&
                      statusFilter.has('PENDING') &&
                      (statusFilter.has('ACCEPTED') ||
                        statusFilter.has('APPROVED')) &&
                      statusFilter.has('REJECTED'))
                      ? 'font-semibold text-[#596AF4]'
                      : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200'
                  }`}
                >
                  {tl('ALL')}({statusCounts?.All})
                </button>
                <span className="text-gray-300 dark:text-gray-600">|</span>
                <button
                  onClick={() => handleLeavemsStatusTabClick('Request')}
                  className={`cursor-pointer px-1 py-2 text-[10px] font-normal transition-colors ${
                    statusFilter.has('REQUEST') && statusFilter.size === 1
                      ? 'font-semibold text-[#596AF4]'
                      : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200'
                  }`}
                >
                  {tl('REQUEST')}({statusCounts?.Request})
                </button>
                <span className="text-gray-300 dark:text-gray-600">|</span>
                <button
                  onClick={() => handleLeavemsStatusTabClick('Pending')}
                  className={`cursor-pointer px-1 py-2 text-[10px] font-normal transition-colors ${
                    statusFilter.has('PENDING') && statusFilter.size === 1
                      ? 'font-semibold text-[#596AF4]'
                      : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200'
                  }`}
                >
                  {tl('PENDING')}({statusCounts?.Pending})
                </button>
                <span className="text-gray-300 dark:text-gray-600">|</span>
                <button
                  onClick={() => handleLeavemsStatusTabClick('Accepted')}
                  className={`cursor-pointer px-1 py-2 text-[10px] font-normal transition-colors ${
                    (statusFilter.has('ACCEPTED') ||
                      statusFilter.has('APPROVED')) &&
                    !statusFilter.has('All') &&
                    !statusFilter.has('REQUEST') &&
                    !statusFilter.has('PENDING') &&
                    !statusFilter.has('REJECTED')
                      ? 'font-semibold text-[#596AF4]'
                      : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200'
                  }`}
                >
                  {tl('ACCEPTED')}({statusCounts?.Accepted})
                </button>
                <span className="text-gray-300 dark:text-gray-600">|</span>
                <button
                  onClick={() => handleLeavemsStatusTabClick('Rejected')}
                  className={`cursor-pointer px-1 py-2 text-[10px] font-normal transition-colors ${
                    statusFilter.has('REJECTED') && statusFilter.size === 1
                      ? 'font-semibold text-[#596AF4]'
                      : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200'
                  }`}
                >
                  {tl('REJECTED')}({statusCounts?.Rejected})
                </button>
              </div>
              {/* Search */}
              {(type === 'leavems' ||
                (type === 'otms' &&
                  userRoles.includes('HR_ADMIN') &&
                  activeTab !== 'workingdays')) &&
                activeTab !== 'calendar' &&
                activeTab !== 'leavebalances' && (
                  <Input
                    aria-label="Search"
                    variant="bordered"
                    isClearable
                    size="md"
                    classNames={{
                      base: 'w-full',
                      inputWrapper:
                        'border-1 rounded-lg h-7 min-h-7 text-[13px]',
                      clearButton: '[&>svg]:w-[0.8em] [&>svg]:h-[0.8em]'
                    }}
                    className={`w-full`}
                    placeholder={tl('Search...')}
                    startContent={<SearchIcon />}
                    value={filterValue}
                    onValueChange={onSearchChange}
                  />
                )}
              <div className="flex items-center gap-2">
                {/* Approve and Reject for Leavems and Otms - always visible; validation on click */}
                {((type === 'otms' &&
                  activeTab !== 'workingdays' &&
                  activeTab !== 'overtimebalances') ||
                  (type === 'leavems' &&
                    activeTab !== 'calendar' &&
                    activeTab !== 'leavebalances')) &&
                  (userRoles.includes('MANAGER_ADMIN') ||
                    userRoles.includes('HR_ADMIN')) && (
                    <div className="flex items-start space-x-2">
                      <Button
                        className="flex h-7 w-[80px] rounded-lg bg-red-600 p-[6px] text-sm font-normal text-white"
                        // nothing ticked: nothing to approve or reject
                        isDisabled={
                          !(
                            (selectedKeys as any) === 'all' ||
                            selectedKeys.size > 0
                          )
                        }
                        onPress={() =>
                          handleOpenApproveRejectConfirm(
                            type === 'leavems' ? 'leavems' : 'otms',
                            'REJECTED',
                            undefined,
                            true
                          )
                        }
                      >
                        <p>Reject</p>
                      </Button>
                      <Button
                        className="dark: flex h-7 w-[80px] rounded-lg bg-[#596AF4] p-[6px] text-sm text-white"
                        // nothing ticked: nothing to approve or reject
                        isDisabled={
                          !(
                            (selectedKeys as any) === 'all' ||
                            selectedKeys.size > 0
                          )
                        }
                        onPress={() =>
                          handleOpenApproveRejectConfirm(
                            type === 'leavems' ? 'leavems' : 'otms',
                            'ACCEPTED',
                            undefined,
                            true
                          )
                        }
                      >
                        <p>Approve</p>
                      </Button>
                    </div>
                  )}
              </div>
            </div>
          )}
      </div>
    );
  }, [
    filterValue,
    statusFilter,
    visibleColumns,
    onRowsPerPageChange,
    filteredItems.length,
    onSearchChange,
    hasSearchFilter,
    selectedKeys,
    approveLoading,
    rejecteLoading,
    deviceDeleteLoading,
    dropdownOpen,
    type,
    statusOptions,
    userRoles,
    isLoadingBtn,
    handleDownload,
    handleAddButton,
    data,
    handleImportSalaryFile
  ]);

  // Shared loading UI for table — border spinner style (animate-spin rounded-full border-b-2 border-blue-600)
  const tableLoadingContent = React.useMemo(
    () => (
      <div className="flex min-h-[200px] flex-col items-center justify-center gap-3 py-12">
        <div className="flex h-full min-h-[200px] items-center justify-center">
          <div
            className="h-6 w-6 animate-spin rounded-full border-b-2 border-blue-600"
            aria-hidden
          />
        </div>
      </div>
    ),
    []
  );

  const bottomContent = React.useMemo(() => {
    const showPagination = items.length > 0;
    return (
      <div className="flex items-center justify-between px-2 py-2">
        <span className="w-[30%] text-small text-default-400"></span>
        {showPagination && (
          <Pagination
            isCompact
            showControls
            showShadow
            color="default"
            page={page}
            total={pages}
            onChange={setPage}
          />
        )}
      </div>
    );
  }, [selectedKeys, items.length, page, pages, hasSearchFilter]);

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

  // list-style-none flex bg-white

  const bottomContentV2 = React.useMemo(() => {
    const showPagination = items.length > 0;

    return (
      <div
        className={`w-full bg-transparent ${
          type === 'leavems' ||
          type === 'otms' ||
          type === 'attms' ||
          type === 'ums' ||
          type === 'leave' ||
          type === 'overtime'
            ? 'justify-center '
            : 'justify-end'
        }`}
      >
        <div
          className={`flex w-full ${
            type === 'leavems' ||
            type === 'otms' ||
            type === 'attms' ||
            type === 'ums' ||
            type === 'leave' ||
            type === 'overtime' ||
            type === 'attendance' ||
            type === 'devicems' ||
            type === 'leavebalances'
              ? 'justify-center '
              : 'justify-end'
          }`}
        >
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

          {(type === 'leavems' ||
            type === 'otms' ||
            type === 'attms' ||
            type === 'ums' ||
            type === 'leave' ||
            type === 'overtime' ||
            type === 'attendance' ||
            type === 'devicems' ||
            type === 'leavebalances') && (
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
          )}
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

  const addNewUserIdToList = (originalIdList: Set<number>, newId: any) => {
    const newNumbers = new Set(originalIdList); // Create a copy of the current set

    if (newNumbers.has(newId)) {
      newNumbers.delete(newId);
    } else {
      newNumbers.add(newId);
    }

    setUserIdList(newNumbers);
  };

  const getAllUserIdFromData = (data: any[]): Set<any> => {
    const userId = data.map((item) => item.id.loginId);
    return new Set(userId);
  };

  return (
    <>
      {type === 'leavems' ||
      type === 'otms' ||
      type === 'attms' ||
      type === 'leavebalances' ||
      type === 'attendance' ||
      type === 'ums' ? (
        <></>
      ) : (
        <>
          {/* <div className="flex items-start justify-between">
            <div className="flex items-center justify-between space-y-2">
              <h2 className="mb-3 text-center text-2xl font-bold sm:text-3xl">
                <div className="gradient-text mr-2">
                  <div className="flex items-center gap-3">
                    <span className="text-[#596AF4] dark:text-white">
                      {type === 'leave'
                        ? 'My Leaves'
                        : type === 'overtime'
                        ? 'My Overtimes'
                        : ''}
                    </span>
                  </div>
                </div>
              </h2>
            </div>
          </div> */}
          {/* ----- Keep don't remove ----- */}
          {/* <Separator className="mb-2" /> */}
        </>
      )}

      {/* ----- Table ----- */}
      {type === 'leavebalances' ? (
        <div>
          {/* Top Content */}
          {topContent && <div>{topContent}</div>}

          <Table
            aria-label="Table"
            className="custom-scroll sticky-header-table overflow-auto rounded-lg border border-gray-300 shadow-sm" //border-[#F0F0F2]
            removeWrapper
            classNames={{
              // Phones: keep columns readable and let the table scroll sideways instead of squeezing them
              table: 'max-md:min-w-[720px]',
              th: 'first:px-3 first:rounded-none last:rounded-none px-0 text-start py-0.5 h-8 text-[12px] text-start bg-table-header dark:text-white max-md:whitespace-nowrap max-md:pr-4',
              thead: '[&>tr]:first:rounded-none [&>tr]:first:shadow-none',
              td: 'first:px-3 px-0 text-start py-0.5 h-8 text-[12px] text-start max-md:whitespace-nowrap max-md:pr-4'
            }}
            selectedKeys={selectedKeys}
            sortDescriptor={sortDescriptor}
            onSortChange={setSortDescriptor}
            bottomContent={isLoadingFetchData ? tableLoadingContent : <></>}
          >
            <TableHeader columns={headerColumns}>
              {(column: any) => (
                <TableColumn
                  key={column.uid}
                  allowsSorting={column.sortable}
                  style={{
                    color: '#52525B dark:white',
                    fontWeight: 'bold',
                    backgroundColor: 'white dark:accent',
                    borderBottom: '1px solid #F0F0F2 dark:accent',
                    borderBottomLeftRadius: '0',
                    borderBottomRightRadius: '0',
                    ...(column.uid === 'fullName'
                      ? { width: '200px', minWidth: '200px' }
                      : {}),
                    ...(column.uid === 'workRelatedLeave'
                      ? { borderTopRightRadius: '16px' }
                      : {}),
                    ...(column.uid === 'position'
                      ? { width: '200px', minWidth: '200px' }
                      : {})
                  }}
                >
                  {column.uid === 'specialLeave' ? (
                    <>
                      <span style={{ fontWeight: 'bold' }}>Special Leave</span>{' '}
                      {/* :
                      <span
                        style={{
                          color: '#52525B dark:white',
                          fontWeight: 'normal'
                        }}
                      >
                        {' '}
                        deduct from AL first
                      </span> */}
                    </>
                  ) : column.uid === 'sickLeave' ? (
                    <>
                      <span style={{ fontWeight: 'bold' }}>Sick Leave</span>
                      {/* <span
                        style={{
                          color: '#52525B dark:white',
                          fontWeight: 'normal'
                        }}
                      >
                        {' '}
                        3 days up with certificate
                      </span> */}
                    </>
                  ) : (
                    tl(column.name)
                  )}
                </TableColumn>
              )}
            </TableHeader>

            <TableBody
              style={{
                opacity: isLoadingFetchData ? 0 : 1,
                pointerEvents: isLoadingFetchData ? 'none' : 'auto'
              }}
              emptyContent={
                !isLoadingFetchData && !hasData ? (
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
              items={sortedItems}
            >
              {sortedItems.map((itemList, index) => (
                <TableRow
                  key={itemList.uid}
                  style={{
                    backgroundColor:
                      index % 2 === 0
                        ? 'transparent'
                        : '#FBFBFB dark:transparent', // transparent,#FBFBFB
                    position: 'relative',
                    zIndex: 1
                  }}
                >
                  {(columnKey) => (
                    <TableCell
                      style={{
                        ...(columnKey === 'position'
                          ? { width: '200px', minWidth: '200px' }
                          : {}),
                        ...(columnKey === 'identifier'
                          ? { paddingLeft: '30px' }
                          : {})
                      }}
                      key={columnKey}
                      onClick={() =>
                        !isLoadingFetchData &&
                        handleClick(itemList, itemList.uid, 'view')
                      }
                    >
                      {!isLoadingFetchData ? (
                        columnKey === 'annualLeave' ? (
                          <div>
                            {itemList.leaveBalanceSummary
                              ?.filter(
                                (balance: LeaveBalance) =>
                                  balance.leave_type_id === 'ANNUAL_LEAVE'
                              )
                              .map((balance: LeaveBalance) => (
                                <div
                                  key={balance.leave_type_id}
                                  className="my-1"
                                >
                                  <div className="flex space-x-1 text-center">
                                    <Tooltip
                                      content="Entitle Day"
                                      placement="top"
                                      delay={300}
                                      closeDelay={100}
                                    >
                                      <div
                                        className={`flex h-[30px] w-[30px] items-center justify-center rounded-sm border-none bg-gray-100 p-1 text-[12px] text-[#0085FF] transition-all dark:bg-accent dark:text-[#87c0f5] ${
                                          userRoles.includes('HR_ADMIN')
                                            ? 'cursor-pointer hover:bg-opacity-30'
                                            : 'cursor-default'
                                        }`}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (userRoles.includes('HR_ADMIN')) {
                                            handleOpenUpdateLeaveBalanceModal(
                                              itemList,
                                              balance
                                            );
                                          }
                                        }}
                                      >
                                        {balance.entitle}
                                      </div>
                                    </Tooltip>
                                    <Tooltip
                                      content="Taken"
                                      placement="top"
                                      delay={300}
                                      closeDelay={100}
                                    >
                                      <div className="flex h-[30px] w-[30px] items-center justify-center rounded-sm border-none bg-gray-100 p-1 text-[12px] text-[#E92C2C] dark:bg-accent dark:text-[#ee7474]">
                                        {balance.taken}
                                      </div>
                                    </Tooltip>
                                    <Tooltip
                                      content="Available"
                                      placement="top"
                                      delay={300}
                                      closeDelay={100}
                                    >
                                      <div className="flex h-[30px] w-[30px] items-center justify-center rounded-sm border-none bg-gray-100 p-1 text-[12px] text-[#00BA34] dark:bg-accent dark:text-[#9ff7b8]">
                                        {balance.available}
                                      </div>
                                    </Tooltip>
                                  </div>
                                </div>
                              ))}
                          </div>
                        ) : columnKey === 'maternityLeave' ? (
                          <div>
                            {itemList.leaveBalanceSummary
                              ?.filter(
                                (balance: LeaveBalance) =>
                                  balance.leave_type_id === 'MATERNITY_LEAVE'
                              )
                              .map((balance: LeaveBalance) => (
                                <div
                                  key={balance.leave_type_id}
                                  className="my-1"
                                >
                                  <div className="flex space-x-1 text-center">
                                    <Tooltip
                                      content="Entitle Day"
                                      placement="top"
                                      delay={300}
                                      closeDelay={100}
                                    >
                                      <div
                                        className={`flex h-[30px] w-[30px] items-center justify-center rounded-sm border-none bg-gray-100 p-1 text-[12px] text-[#0085FF] transition-all dark:bg-accent dark:text-[#87c0f5] ${
                                          userRoles.includes('HR_ADMIN')
                                            ? 'cursor-pointer hover:bg-opacity-20'
                                            : 'cursor-default'
                                        }`}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (userRoles.includes('HR_ADMIN')) {
                                            handleOpenUpdateLeaveBalanceModal(
                                              itemList,
                                              balance
                                            );
                                          }
                                        }}
                                      >
                                        {balance.entitle}
                                      </div>
                                    </Tooltip>
                                    <Tooltip
                                      content="Taken"
                                      placement="top"
                                      delay={300}
                                      closeDelay={100}
                                    >
                                      <div className="flex h-[30px] w-[30px] items-center justify-center rounded-sm border-none bg-gray-100 p-1 text-[12px] text-[#E92C2C] dark:bg-accent dark:text-[#ee7474]">
                                        {balance.taken}
                                      </div>
                                    </Tooltip>
                                    <Tooltip
                                      content="Available"
                                      placement="top"
                                      delay={300}
                                      closeDelay={100}
                                    >
                                      <div className="flex h-[30px] w-[30px] items-center justify-center rounded-sm border-none bg-gray-100 p-1 text-[12px] text-[#00BA34] dark:bg-accent dark:text-[#9ff7b8]">
                                        {balance.available}
                                      </div>
                                    </Tooltip>
                                  </div>
                                </div>
                              ))}
                          </div>
                        ) : columnKey === 'specialLeave' ? (
                          <div>
                            {itemList.leaveBalanceSummary
                              ?.filter(
                                (balance: LeaveBalance) =>
                                  balance.leave_type_id === 'SPECIAL_LEAVE'
                              )
                              .map((balance: LeaveBalance) => (
                                <div
                                  key={balance.leave_type_id}
                                  className="my-1"
                                >
                                  <div className="flex space-x-1 text-center">
                                    <Tooltip
                                      content="Entitle Day"
                                      placement="top"
                                      delay={300}
                                      closeDelay={100}
                                    >
                                      <div
                                        className={`flex h-[30px] w-[30px] items-center justify-center rounded-sm border-none bg-gray-100 p-1 text-[12px] text-[#0085FF] transition-all dark:bg-accent dark:text-[#87c0f5] ${
                                          userRoles.includes('HR_ADMIN')
                                            ? 'cursor-pointer hover:bg-opacity-20'
                                            : 'cursor-default'
                                        }`}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (userRoles.includes('HR_ADMIN')) {
                                            handleOpenUpdateLeaveBalanceModal(
                                              itemList,
                                              balance
                                            );
                                          }
                                        }}
                                      >
                                        {balance.entitle}
                                      </div>
                                    </Tooltip>
                                    <Tooltip
                                      content="Taken"
                                      placement="top"
                                      delay={300}
                                      closeDelay={100}
                                    >
                                      <div className="flex h-[30px] w-[30px] items-center justify-center rounded-sm border-none bg-gray-100 p-1 text-[12px] text-[#E92C2C] dark:bg-accent dark:text-[#ee7474]">
                                        {balance.taken}
                                      </div>
                                    </Tooltip>
                                    <Tooltip
                                      content="Available"
                                      placement="top"
                                      delay={300}
                                      closeDelay={100}
                                    >
                                      <div className="flex h-[30px] w-[30px] items-center justify-center rounded-sm border-none bg-gray-100 p-1 text-[12px] text-[#00BA34] dark:bg-accent dark:text-[#9ff7b8]">
                                        {balance.available}
                                      </div>
                                    </Tooltip>
                                  </div>
                                </div>
                              ))}
                          </div>
                        ) : columnKey === 'sickLeave' ? (
                          <div>
                            {itemList.leaveBalanceSummary
                              ?.filter(
                                (balance: LeaveBalance) =>
                                  balance.leave_type_id === 'SICK_LEAVE'
                              )
                              .map((balance: LeaveBalance) => (
                                <div
                                  key={balance.leave_type_id}
                                  className="my-1"
                                >
                                  <div className="flex space-x-1 text-center">
                                    <Tooltip
                                      content="Entitle Day"
                                      placement="top"
                                      delay={300}
                                      closeDelay={100}
                                    >
                                      <div
                                        className={`flex h-[30px] w-[30px] items-center justify-center rounded-sm border-none bg-gray-100 p-1 text-[12px] text-[#0085FF] transition-all dark:bg-[#0085FF] dark:bg-accent dark:text-[#87c0f5] ${
                                          userRoles.includes('HR_ADMIN')
                                            ? 'cursor-pointer hover:bg-opacity-20'
                                            : 'cursor-default'
                                        }`}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (userRoles.includes('HR_ADMIN')) {
                                            handleOpenUpdateLeaveBalanceModal(
                                              itemList,
                                              balance
                                            );
                                          }
                                        }}
                                      >
                                        {balance.entitle}
                                      </div>
                                    </Tooltip>
                                    <Tooltip
                                      content="Taken"
                                      placement="top"
                                      delay={300}
                                      closeDelay={100}
                                    >
                                      <div className="flex h-[30px] w-[30px] items-center justify-center rounded-sm border-none bg-gray-100 p-1 text-[12px] text-[#E92C2C] dark:bg-[#E92C2C] dark:bg-accent dark:text-[#ee7474]">
                                        {balance.taken}
                                      </div>
                                    </Tooltip>
                                    <Tooltip
                                      content="Available"
                                      placement="top"
                                      delay={300}
                                      closeDelay={100}
                                    >
                                      <div className="flex h-[30px] w-[30px] items-center justify-center rounded-sm border-none bg-gray-100 p-1 text-[12px] text-[#00BA34] dark:bg-[#00BA34] dark:bg-accent dark:text-[#9ff7b8]">
                                        {balance.available}
                                      </div>
                                    </Tooltip>
                                  </div>
                                </div>
                              ))}
                          </div>
                        ) : columnKey === 'workRelatedLeave' ? (
                          <div>
                            {itemList.leaveBalanceSummary
                              ?.filter(
                                (balance: LeaveBalance) =>
                                  balance.leave_type_id === 'WORK_RELATED_LEAVE'
                              )
                              .map((balance: LeaveBalance) => (
                                <div
                                  key={balance.leave_type_id}
                                  className="my-1"
                                >
                                  <div className="flex space-x-1 text-center">
                                    <Tooltip
                                      content="Entitle Day"
                                      placement="top"
                                      delay={300}
                                      closeDelay={100}
                                    >
                                      <div
                                        className={`flex h-[30px] w-[30px] items-center justify-center rounded-sm border-none bg-gray-100 p-1 text-[12px] text-[#0085FF] transition-all dark:bg-[#0085FF] dark:bg-accent dark:text-[#87c0f5] ${
                                          userRoles.includes('HR_ADMIN')
                                            ? 'cursor-pointer hover:bg-opacity-20'
                                            : 'cursor-default'
                                        }`}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (userRoles.includes('HR_ADMIN')) {
                                            handleOpenUpdateLeaveBalanceModal(
                                              itemList,
                                              balance
                                            );
                                          }
                                        }}
                                      >
                                        {balance.entitle}
                                      </div>
                                    </Tooltip>
                                    <Tooltip
                                      content="Taken"
                                      placement="top"
                                      delay={300}
                                      closeDelay={100}
                                    >
                                      <div className="flex h-[30px] w-[30px] items-center justify-center rounded-sm border-none bg-gray-100 p-1 text-[12px] text-[#E92C2C] dark:bg-[#E92C2C] dark:bg-accent dark:text-[#ee7474]">
                                        {balance.taken}
                                      </div>
                                    </Tooltip>
                                    <Tooltip
                                      content="Available"
                                      placement="top"
                                      delay={300}
                                      closeDelay={100}
                                    >
                                      <div className="flex h-[30px] w-[30px] items-center justify-center rounded-sm border-none bg-gray-100 p-1 text-[12px] text-[#00BA34] dark:bg-[#00BA34] dark:bg-accent dark:text-[#9ff7b8]">
                                        {balance.available}
                                      </div>
                                    </Tooltip>
                                  </div>
                                </div>
                              ))}
                          </div>
                        ) : columnKey === 'position' ? (
                          <span className="text-[#615E83] dark:text-white">
                            {itemList.position}
                          </span>
                        ) : (
                          renderCell(itemList, columnKey)
                        )
                      ) : null}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {/* Bottom Content */}
          <div className="sticky bottom-0 z-10 bg-white pt-4 dark:bg-background">
            {bottomContentV2}
          </div>
        </div>
      ) : type === 'leavems' || type === 'otms' ? (
        // allow user select simeple not hide check box
        <div className={``}>
          {/* Top Content */}
          {type === 'otms' && isStepUIVisible ? (
            <div className="flex items-center gap-2">
              <div className="text-lg font-medium">Overtime Report</div>
            </div>
          ) : (
            topContent
          )}
          {activeTab === 'calendar' ? (
            <div className="w-full">
              <div className="w-full">
                <CalendarDepartment
                  calendarRef={calendarRef}
                  onDateChange={(date) => setCurrentCalendarDate(date)}
                  departmentCode={selectedDepartmentCode}
                />
              </div>
            </div>
          ) : type === 'otms' && activeTab === 'workingdays' ? (
            <div className="w-full">
              <MonthWorkingDaysView
                selectedYear={workingDaysYear}
                onYearChange={setWorkingDaysYear}
                addModalOpen={workingDaysAddModalOpen}
                onAddModalOpenChange={setWorkingDaysAddModalOpen}
              />
            </div>
          ) : type === 'otms' && activeTab === 'overtimebalances' ? (
            <div className="w-full">
              <OvertimeBalancesView
                selectedMonth={overtimeBalancesMonth}
                selectedYear={overtimeBalancesYear}
                onMonthChange={setOvertimeBalancesMonth}
                onYearChange={setOvertimeBalancesYear}
                isInitializeModalOpenProp={isOvertimeBalancesInitModalOpen}
                setIsInitializeModalOpenProp={
                  setIsOvertimeBalancesInitModalOpen
                }
                searchQueryProp={filterValue}
                setSearchQueryProp={onSearchChange}
                canManage={userRoles?.includes('HR_ADMIN')}
                departmentCode={selectedDepartmentCode}
              />
            </div>
          ) : activeTab === 'leavebalances' ? (
            <div>
              <LeaveBalancesPage
                searchQueryProp={localSearchQuery}
                setSearchQueryProp={(value) => {
                  setLocalSearchQuery(value);
                  if (setSearchQuery && typeof setSearchQuery === 'function') {
                    setSearchQuery(value);
                  }
                }}
                selectedYearProp={selectedYear}
                handleYearChangeProp={handleYearChange}
                isInitializeModalOpenProp={isInitializeModalOpen}
                setIsInitializeModalOpenProp={(value) => {
                  setIsInitializeModalOpenState(value);
                  if (
                    setIsInitializeModalOpen &&
                    typeof setIsInitializeModalOpen === 'function'
                  ) {
                    setIsInitializeModalOpen(value);
                  }
                }}
                selectedDateProp={selectedDate}
                onDataChange={(data) => {
                  setLeaveBalancesData(data);
                }}
                departmentCode={selectedDepartmentCode}
              />
            </div>
          ) : (
            <>
              {(() => {
                const isStepMode = type === 'otms' && isStepUIVisible;
                const tableElement = (
                  <div
                    className={`custom-scroll sticky-header-table overflow-auto rounded-lg border shadow-sm`}
                  >
                    <Table
                      selectionMode="multiple"
                      aria-label="Table"
                      removeWrapper
                      isHeaderSticky
                      // color="secondary"
                      classNames={{
                        th: 'first:px-3 first:rounded-none last:rounded-none px-0 text-start py-0.5 h-8 text-[12px] text-start bg-table-header dark:text-white',
                        thead:
                          '[&>tr]:first:rounded-none [&>tr]:first:shadow-none',
                        td: 'first:px-3 px-0 text-start'
                      }}
                      selectedKeys={selectedKeys}
                      sortDescriptor={sortDescriptor}
                      // checkboxesProps={{
                      //   classNames: {
                      //     wrapper: 'custom-checkbox-wrapper',
                      //     icon: 'w-5 h-5 p-[2px] border border-[#546AF4] bg-[#546AF4] text-white checked:bg-[#546AF4] checked:border-[#546AF4] before:content-["✔"] before:text-white before:flex before:items-center before:justify-center before:font-bold'
                      //   }
                      // }}
                      onSelectionChange={
                        type === 'leavems'
                          ? handleOnSelectChanges
                          : handleOnSelectOtmsChanges
                      }
                      onSortChange={setSortDescriptor}
                      bottomContent={
                        isLoadingFetchData ? tableLoadingContent : <></>
                      }
                      onRowAction={(key) => {
                        if (!isLoadingFetchData) {
                          const item = sortedItems.find(
                            (item) =>
                              item.uid === key ||
                              item.id?.loginId === key ||
                              item.id?.id === key
                          );
                        }
                      }}
                    >
                      <TableHeader columns={headerColumns}>
                        {(column: any) => (
                          <TableColumn
                            key={column.uid}
                            align={
                              column.uid === 'reason' ||
                              column.uid === 'id' ||
                              column.uid === 'manager1' ||
                              column.uid === 'manager2'
                                ? 'start'
                                : 'center'
                            }
                            allowsSorting={column.sortable}
                          >
                            {tl(column.name)}
                          </TableColumn>
                        )}
                      </TableHeader>
                      <TableBody
                        isLoading={isLoadingFetchData}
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
                          ) : null // Hide by default
                        }
                        items={sortedItems.map((item, index) => ({
                          ...item,
                          rowIndex: index
                        }))} // inject rowIndex manually
                      >
                        {(itemList) => {
                          return (
                            <TableRow
                              key={itemList.staticId}
                              className={`group ${
                                itemList.rowIndex % 2 === 0
                                  ? 'bg-white dark:bg-background'
                                  : 'bg-gray-50 dark:bg-muted/20'
                              }`}
                              data-status={itemList.status}
                            >
                              {(columnKey) => (
                                <TableCell
                                  className={`${
                                    // type === 'leavems' ||
                                    // type === 'otms' ||
                                    type === 'attendance' || type === 'overtime'
                                      ? 'cursor-default'
                                      : 'cursor-pointer'
                                  }`}
                                  style={
                                    columnKey === 'reason'
                                      ? { width: '300px' }
                                      : columnKey === 'file'
                                      ? { width: '50px', minWidth: '50px' }
                                      : columnKey === 'manager1' ||
                                        columnKey === 'manager2'
                                      ? { width: '220px', minWidth: '220px' }
                                      : type === 'attendance' ||
                                        (type === 'overtime' &&
                                          columnKey === 'date') ||
                                        columnKey === 'workTime' ||
                                        columnKey === 'startTime' ||
                                        columnKey === 'endTime' ||
                                        columnKey === 'requestDate'
                                      ? {
                                          width: '120px',
                                          minWidth: '120px',
                                          whiteSpace: 'nowrap'
                                        }
                                      : undefined
                                  }
                                  key={columnKey}
                                  onClick={(e) => {
                                    if (
                                      type === 'otms' &&
                                      isStepUIVisible &&
                                      currentOvertimeStep === 1 &&
                                      (columnKey === 'startTime' ||
                                        columnKey === 'endTime')
                                    ) {
                                      return;
                                    }
                                    if (!isLoadingFetchData) {
                                      handleClick(
                                        itemList,
                                        itemList.uid,
                                        'view'
                                      );
                                    }
                                  }}
                                >
                                  {/* Conditionally render cell content */}
                                  {!isLoadingFetchData
                                    ? renderCell(itemList, columnKey)
                                    : null}
                                </TableCell>
                              )}
                            </TableRow>
                          );
                        }}
                      </TableBody>
                    </Table>
                  </div>
                );
                // Conditionally wrap in OvertimeStepManagement if in step mode
                return isStepMode ? (
                  <div className="mb-6">
                    <OvertimeStepManagement
                      initialStartDate={importStartDate}
                      initialEndDate={importEndDate}
                      overtimeTable={tableElement}
                      isLoading={isLoadingFetchData}
                      showStepIndicator={true}
                      onStepChange={setCurrentOvertimeStep}
                      editedTimes={editedTimes}
                      setEditedTimes={setEditedTimes}
                      refreshData={refreshData}
                      onClose={handleCloseStepUI}
                    />
                  </div>
                ) : (
                  tableElement
                );
              })()}
              {!(
                type === 'leavems' &&
                (activeTab === 'calendar' || activeTab === 'leavebalances')
              ) &&
                // Hide pagination in step 2 (upload file) for otms
                !(
                  (type === 'otms' &&
                    isStepUIVisible &&
                    currentOvertimeStep === 2) ||
                  currentOvertimeStep === 3
                ) && (
                  <div className="sticky bottom-0 z-50 bg-white pt-4 dark:bg-background">
                    {bottomContentV2}
                  </div>
                )}
            </>
          )}
        </div>
      ) : type === 'ums' || type === 'devicems' ? (
        <>
          {/* Check User Management Tab */}
          {(type === 'ums' || type === 'devicems') &&
            userRoles.includes('HR_ADMIN') && (
              <div className={``}>
                <div className={``}>
                  {topContent}
                  <div className="custom-scroll sticky-header-table overflow-x-auto rounded-lg border shadow-sm">
                    <Table
                      selectionMode={
                        type === 'leavems' ||
                        type === 'otms' ||
                        type === 'ums' ||
                        type === 'devicems' ||
                        activeTab === 'unlock_user' ||
                        activeTab === 'user_request'
                          ? 'multiple'
                          : undefined
                      }
                      aria-label="Users Table"
                      isHeaderSticky
                      removeWrapper
                      className={`w-full ${
                        type === 'leavems' ? 'cursor-default' : ''
                      }`}
                      classNames={{
                        th: 'first:px-3 first:rounded-none last:rounded-none px-0 text-start py-0.5 h-8 text-[12px] text-start bg-table-header dark:text-white',
                        thead:
                          '[&>tr]:first:rounded-none [&>tr]:first:shadow-none',
                        td: 'first:px-3 px-0 text-start'
                      }}
                      bottomContentPlacement="outside"
                      selectedKeys={
                        type === 'attms'
                          ? selectedUserIds
                          : type === 'devicems'
                          ? selectedDeviceKeys
                          : selectedKeys
                      }
                      sortDescriptor={sortDescriptor}
                      topContentPlacement="outside"
                      bottomContent={
                        isLoadingFetchData ? tableLoadingContent : <></>
                      }
                      onSelectionChange={
                        type === 'devicems'
                          ? handleOnSelectDeviceChanges
                          : type === 'attms'
                          ? handleOnSelectAttmsChanges
                          : handleOnSelectChange
                      }
                      onSortChange={setSortDescriptor}
                      onRowAction={(key) => {
                        // Navigate to detail page when row is clicked
                        if (!isLoadingFetchData) {
                          const item = sortedItems.find(
                            (item) => item.id?.userId === key
                          );
                          if (item) {
                            handleClick(item, item.uid, 'view');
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
                                  [
                                    'leavems',
                                    'attendance',
                                    'overtime'
                                  ].includes(type) ||
                                  activeTab === 'unlock_user' ||
                                  activeTab === 'user_request'
                                    ? 'cursor-default'
                                    : 'cursor-pointer'
                                }`}
                                style={
                                  columnKey === 'reason'
                                    ? { width: '500px' }
                                    : columnKey === 'file'
                                    ? { width: '50px', minWidth: '50px' }
                                    : undefined
                                }
                                key={columnKey}
                                onClick={() =>
                                  !isLoadingFetchData &&
                                  handleClick(itemList, itemList.uid, 'view')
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
                <div className="sticky bottom-0 z-50 bg-white pt-4 dark:bg-background">
                  {bottomContentV2}
                </div>
              </div>
            )}
        </>
      ) : (
        <div className="">
          <div className="flex-grow">
            {/* topContent renders the search/filter/date range */}
            {topContent}
            <div
              className={`custom-scroll sticky-header-table rounded-lg border shadow-sm ${
                type === 'attms'
                  ? 'sticky-columns-table overflow-x-auto'
                  : 'overflow-auto'
              }`}
            >
              <Table
                aria-label="Table"
                isHeaderSticky
                removeWrapper
                classNames={{
                  th:
                    type === 'attms'
                      ? 'first:px-3 first:rounded-none last:rounded-none px-3 text-start px-2 py-0.5 h-8 text-[12px] text-start bg-table-header dark:text-white'
                      : 'first:px-3 first:rounded-none last:rounded-none px-0 text-start first:px-3 py-0.5 h-8 text-[12px] text-start bg-table-header dark:text-white',
                  thead: '[&>tr]:first:rounded-none [&>tr]:first:shadow-none',
                  ...(type === 'attms' && {
                    base: 'min-w-[1400px]',
                    table: 'min-w-full'
                  }),
                  td:
                    type === 'attms'
                      ? 'first:px-3 px-3 text-start'
                      : 'first:px-3 px-0 text-start'
                }}
                className={`w-full ${
                  type === 'leavems' ? 'cursor-default' : ''
                }`}
                bottomContentPlacement="outside"
                selectedKeys={type === 'attms' ? selectedUserIds : selectedKeys}
                topContentPlacement="outside"
                bottomContent={isLoadingFetchData ? tableLoadingContent : <></>}
                onSortChange={setSortDescriptor}
                selectionMode={type === 'attms' ? 'multiple' : undefined}
                onSelectionChange={
                  type === 'attms' ? handleOnSelectAttmsChanges : undefined
                }
                onRowAction={(key) => {
                  // Navigate to detail page when row is clicked
                  if (!isLoadingFetchData) {
                    const item = sortedItems.find(
                      (item) =>
                        item.uid === key ||
                        item.id?.loginId === key ||
                        item.id?.id === key
                    );
                    if (item) {
                      handleClick(item, item.uid, 'view');
                    }
                  }
                }}
              >
                <TableHeader columns={headerColumns}>
                  {(column: any) => (
                    <TableColumn
                      key={column.uid}
                      align={column.uid === 'actions' ? 'center' : 'start'}
                      // style={
                      //   column.uid === 'reason'
                      //     ? { width: '300px' }
                      //     : type === 'attendance' ||
                      //       (type === 'overtime' && column.uid === 'date') ||
                      //       column.uid === 'workTime' ||
                      //       column.uid === 'startTime' ||
                      //       column.uid === 'endTime' ||
                      //       column.uid === 'requestDate'
                      //     ? { width: '120px', minWidth: '120px' }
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
                  items={sortedItems.map((item, index) => ({
                    ...item,
                    rowIndex: index
                  }))} // inject rowIndex manually
                >
                  {(itemList) => (
                    <TableRow
                      key={
                        type === 'attms'
                          ? String(itemList.id?.loginId || itemList.id?.id)
                          : itemList.uid || `row-${itemList.rowIndex}`
                      }
                      className={
                        itemList.rowIndex % 2 === 0
                          ? 'bg-white dark:bg-background'
                          : 'bg-gray-50 dark:bg-muted/20'
                      }
                    >
                      {(columnKey) => (
                        <TableCell
                          key={columnKey}
                          className={`${
                            [
                              'leavems',
                              'attendance',
                              // 'overtime',
                              'devicems'
                            ].includes(type)
                              ? 'cursor-default'
                              : 'cursor-pointer'
                          }`}
                          style={{
                            ...(columnKey === 'reason'
                              ? { width: '300px' }
                              : {}),
                            ...(columnKey === 'file'
                              ? { width: '50px', minWidth: '50px' }
                              : {}),
                            ...(type === 'attms' && columnKey === 'id'
                              ? { width: '200px', minWidth: '200px' }
                              : {}),
                            ...(type === 'attendance' ||
                            (type === 'overtime' && columnKey === 'date') ||
                            columnKey === 'startTime' ||
                            columnKey === 'endTime' ||
                            columnKey === 'requestDate'
                              ? {
                                  width: '120px',
                                  minWidth: '120px',
                                  whiteSpace: 'nowrap'
                                }
                              : {}),
                            ...(columnKey === 'workTime'
                              ? {
                                  width: '200px',
                                  minWidth: '200px',
                                  whiteSpace: 'nowrap'
                                }
                              : {})
                          }}
                          onClick={(e) => {
                            if (!isLoadingFetchData) {
                              e.stopPropagation();
                              handleClick(itemList, itemList.uid, 'view');
                            }
                          }}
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
          <div
            className={`sticky bottom-0 z-50 bg-white pt-4 dark:bg-background`}
          >
            {bottomContentV2}
          </div>
        </div>
      )}

      {/* Modal user attendance detail */}
      <UserAttendanceDetail
        isOpen={isModalAttDetialOpen}
        onClose={() => setModalAttDetialOpen(false)}
        selectedId={selectedId}
      />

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

      {/* Modal edit Leave management */}
      {isModifyModalOpen && (
        <Modal
          isOpen={isModifyModalOpen}
          onOpenChange={() => setIsModifyModalOpen(false)}
          style={{ width: '500px' }}
        >
          <ModalContent>
            <>
              <ModalHeader className="flex flex-col gap-1">
                Modify Status Leave
              </ModalHeader>
              <ModalBody>
                <p>Status of user</p>
                <Select
                  items={users}
                  style={{ width: '389px' }}
                  value={isStatus}
                  labelPlacement="outside"
                  placeholder={isStatus || 'Select a status'}
                  onSelectionChange={(status) =>
                    handleStatusOnLeaveChange(status)
                  }
                  className="max-w-xs"
                >
                  {statuses.map((status: string) => (
                    <SelectItem key={status} textValue={status}>
                      <div className="flex items-center gap-2">
                        <div className="flex flex-col">
                          <span className="text-small">{status}</span>
                        </div>
                      </div>
                    </SelectItem>
                  ))}
                </Select>
              </ModalBody>
              <ModalFooter>
                <div
                  className="flex items-center gap-4"
                  style={{ width: '155px' }}
                >
                  <Button
                    size="sm"
                    onClick={handleClose}
                    color="default"
                    className="rounded-md border border-gray-300 px-4 py-2 hover:bg-gray-200"
                  >
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    color="primary"
                    className="hover:bg-primary-dark rounded-md bg-primary px-4 py-2 text-white shadow focus:ring-primary"
                    isLoading={isLoading}
                    onClick={handleUpdateStatusLeave}
                  >
                    Update
                  </Button>
                </div>
              </ModalFooter>
            </>
          </ModalContent>
        </Modal>
      )}

      {/* Modle edit */}
      {isEditModalOpen && (
        <Modal
          isOpen={isEditModalOpen}
          onOpenChange={() => setIsEditModalOpen(false)}
          style={{ width: '500px' }}
        >
          <ModalContent>
            <>
              <ModalHeader className="flex flex-col gap-1">
                Modify Status
              </ModalHeader>
              <ModalBody>
                <p>Status of user</p>
                <Select
                  items={users}
                  style={{ width: '389px' }}
                  value={isStatus}
                  labelPlacement="outside"
                  placeholder={isStatus || 'Select a status'}
                  onSelectionChange={(status) => handleStatusChange(status)}
                  className="max-w-xs"
                >
                  {statuses.map((status: string) => (
                    <SelectItem key={status} textValue={status}>
                      <div className="flex items-center gap-2">
                        <div className="flex flex-col">
                          <span className="text-small">{status}</span>
                        </div>
                      </div>
                    </SelectItem>
                  ))}
                </Select>
              </ModalBody>
              <ModalFooter>
                <div
                  className="flex items-center gap-4"
                  style={{ width: '155px' }}
                >
                  <Button size="sm" onClick={handleClose}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    style={{ background: '#4771ff' }}
                    // onPress={handleClose}
                    isLoading={isLoading}
                    onClick={() =>
                      handleUpdateStatus(isStatus, selectedOverTimeId)
                    }
                  >
                    Update
                  </Button>
                </div>
              </ModalFooter>
            </>
          </ModalContent>
        </Modal>
      )}

      {/*Delete Leave Management  */}
      <Modal
        isOpen={isDeleteModalOpen}
        // onOpenChange={handleClose}
        onOpenChange={() => setIsDeleteModalOpen(false)}
        style={{ width: '500px' }}
      >
        <ModalContent>
          <>
            <ModalHeader className="flex flex-col gap-1">
              Are you sure you want to delete this
            </ModalHeader>
            <ModalBody>
              <p
                style={{
                  flex: '1',
                  display: 'flex',
                  flexDirection: 'column',
                  margin: 'auto 6px'
                }}
              >
                This action will delete.<br></br>
                You can not undo this action.
              </p>
            </ModalBody>
            <ModalFooter>
              <div
                className="flex items-center gap-4"
                style={{ width: '155px' }}
              >
                <Button size="sm" onPress={handleClose}>
                  No
                </Button>
                <Button
                  size="sm"
                  style={{ background: 'rgb(255 71 91)' }}
                  onPress={handleClose}
                  onClick={handleDeleteOverTime}
                  isLoading={isLoading}
                >
                  Yes
                </Button>
              </div>
            </ModalFooter>
          </>
        </ModalContent>
      </Modal>

      {/* Modle delete */}
      {isDeleteModalOpen && (
        <Modal
          isOpen={isDeleteModalOpen}
          onOpenChange={() => setIsDeleteModalOpen(false)}
          style={{ width: '500px' }}
        >
          <ModalContent>
            <>
              <ModalHeader className="flex flex-col gap-1">
                Are you sure you want to delete this
              </ModalHeader>
              <ModalBody>
                <p
                  style={{
                    flex: '1',
                    display: 'flex',
                    flexDirection: 'column',
                    margin: 'auto 6px'
                  }}
                >
                  This action will delete.<br></br>
                  You can not undo this action.
                </p>
              </ModalBody>
              <ModalFooter>
                <div
                  className="flex items-center gap-4"
                  style={{ width: '155px' }}
                >
                  <Button
                    size="sm"
                    onPress={handleClose}
                    color="default"
                    className="rounded-md border border-gray-300 px-4 py-2 hover:bg-gray-200"
                    onClick={() => setIsDeleteModalOpen(false)}
                  >
                    No
                  </Button>
                  <Button
                    size="sm"
                    color="primary"
                    className="hover:bg-primary-dark rounded-md bg-primary px-4 py-2 text-white shadow focus:ring-primary"
                    onClick={handleDeleteOverTime}
                    isLoading={isLoading}
                  >
                    Yes
                  </Button>
                </div>
              </ModalFooter>
            </>
          </ModalContent>
        </Modal>
      )}

      {/* Confirm delete single device (Devicems) */}
      {deviceToDeleteConfirm && (
        <Modal
          isOpen={!!deviceToDeleteConfirm}
          onOpenChange={(open) => !open && setDeviceToDeleteConfirm(null)}
          style={{ width: '500px' }}
        >
          <ModalContent>
            <>
              <ModalHeader className="flex flex-col gap-1">
                Delete this device?
              </ModalHeader>
              <ModalBody className="py-0">
                <p className="text-sm text-default-600">
                  Are you sure you want to delete this device
                  {deviceToDeleteConfirm?.userName && (
                    <>
                      {' '}
                      <strong>{deviceToDeleteConfirm?.userName}</strong>
                    </>
                  )}
                  ? This action cannot be undone.
                </p>
              </ModalBody>
              <ModalFooter className="pb-4">
                <div
                  className="flex items-center gap-2"
                  style={{ width: '155px' }}
                >
                  <Button
                    size="sm"
                    color="default"
                    className="h-7 rounded-md border border-gray-300 px-4 py-2 hover:bg-gray-200"
                    onPress={() => setDeviceToDeleteConfirm(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    color="danger"
                    className="h-7 rounded-md bg-red-500 px-4 py-2 text-white hover:bg-red-600"
                    onPress={handleConfirmDeleteDevice}
                    isLoading={
                      deviceDeleteLoading === deviceToDeleteConfirm?.deviceId
                    }
                  >
                    Delete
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

      {/* Confirm Approve/Reject Modal */}
      <ConfirmApproveRejectModal
        isOpen={isConfirmApproveRejectModalOpen}
        onClose={() => {
          setIsConfirmApproveRejectModalOpen(false);
          setPendingApproveRejectAction(null);
        }}
        pendingAction={pendingApproveRejectAction}
        selectedKeysCount={selectedKeys.size}
        isLoading={isLoading}
        approveLoading={approveLoading}
        rejectLoading={rejecteLoading}
        onConfirm={handleConfirmApproveReject}
      />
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

      {/* Update Leave Balance Modal */}
      <UpdateLeaveBalanceModal
        isOpen={isUpdateLeaveBalanceModalOpen}
        setIsOpen={(open) => {
          setIsUpdateLeaveBalanceModalOpen(open);
          if (!open) {
            // Reset state when modal closes
            setSelectedLeaveBalanceItem(null);
          }
        }}
        selectedLeaveBalanceItem={selectedLeaveBalanceItem}
        setIsReload={setIsReload}
        refreshData={refreshData}
      />

      {isOpenUpdateModel && (
        <ModalComponent
          isOpen={isOpenUpdateModel}
          setIsOpen={setIsOpenUpdateModel}
          param={paramid}
          setIsReload={setIsReload}
        />
      )}

      {isOpenViewModel && (
        <OverTimeDetail
          isOpen={isOpenViewModel}
          setIsOpen={setIsOpenViewModel}
          param={paramid}
          refreshData={refreshData}
          type={type}
        />
      )}

      {/* Overtime popup */}
      {isOpenAddModel && (
        <AddOverTime
          isOpen={isOpenAddModel}
          setIsOpen={setModalOpen}
          setIsReload={setIsReload}
        />
      )}

      {isOpenleaveModel && (
        <LeaveDetail
          isOpen={isOpenleaveModel}
          setIsOpen={setIsOpenleaveViewModel}
          param={paramid}
          mode={isViewMode}
          setIsReload={setIsReload}
          refreshData={refreshData}
          type={type}
        />
      )}

      {isOpenleaveDeleteModel && (
        <DeleteLeave
          isOpen={isOpenleaveDeleteModel}
          setIsOpen={setIsOpenleaveDeleteModel}
          param={paramid}
        />
      )}

      {/* Leave request popup */}
      {isOpenAddleaveModel && (
        <AddLeave
          isOpen={isOpenAddleaveModel}
          setIsOpen={setIsOpenAddleaveViewModel}
          setIsReload={setIsReload}
        />
      )}
      {/* Attendance Modal */}
      {isAttendanceModalOpen && (
        <AttendanceScan
          isOpen={isAttendanceModalOpen}
          onOpenChange={setIsAttendanceModalOpen}
          setIsReload={setIsReload}
          refreshData={refreshData}
        />
      )}

      {/* Date Selection Modal - Shown before step UI */}
      <DateSelectionModal
        isOpen={isDateSelectionModalOpen}
        onClose={() => {
          setIsDateSelectionModalOpen(false);
          // Reset dates when modal is closed
          setImportStartDate('');
          setImportEndDate('');
        }}
        startDate={importStartDate}
        endDate={importEndDate}
        onStartDateChange={setImportStartDate}
        onEndDateChange={setImportEndDate}
        onConfirm={handleDateSelectionConfirm}
      />
      {/* file modal */}
      <Modal
        isOpen={isFileOpen}
        onOpenChange={(open) => {
          if (!open && fileUrl) {
            URL.revokeObjectURL(fileUrl);
            setFileUrl(null);
          }
          setIsFileOpen(open);
        }}
        size="lg"
        className="rounded-lg"
      >
        <ModalContent>
          <ModalBody className="flex justify-center px-0 py-0">
            {isImage && fileUrl ? (
              <img
                src={fileUrl}
                alt={fileName ?? 'preview'}
                className="max-h-[70vh] max-w-full rounded"
              />
            ) : (
              <div className="flex flex-col items-center gap-3">
                <File className="h-10 w-10 text-gray-500" />
                <p className="text-sm">{fileName}</p>
                <Button
                  color="primary"
                  onClick={() => {
                    if (!fileUrl || !fileName) return;
                    const link = document.createElement('a');
                    link.href = fileUrl;
                    link.download = fileName;
                    link.click();
                  }}
                >
                  Download
                </Button>
              </div>
            )}
          </ModalBody>
        </ModalContent>
      </Modal>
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
