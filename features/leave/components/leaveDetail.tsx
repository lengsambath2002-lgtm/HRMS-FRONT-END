'use client';
import { tx } from '@/lib/i18n/tableKm';
import { getLeaveById, updateMyLeave } from '@/features/leave/api/leave';
import {
  Button,
  DatePicker,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  Textarea
} from '@nextui-org/react';
import React, { useEffect, useState } from 'react';
import { parseDate } from '@internationalized/date';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import Image from 'next/image';
import { getAssetPath } from '@/lib/utils';
import { getApprover } from '@/features/requests/api/managerapproved';
import {
  showToast,
  upDateNewStatusLeave
} from '@/features/leave/api/leaveManage';
import { useSelector } from 'react-redux';
import { RootState } from '@/app/service/Redux/store/store';
import { refreshLeavePendingCount } from '@/lib/deviceRefresh';
import { getFile } from '@/features/leave/api/leave';
import { ChevronDownIcon, File } from 'lucide-react';
import { ConfirmApproveRejectModal } from '@/components/modal/ConfirmApproveRejectModal';
import { errorMessage } from '@/features/employees/api/management';

const LEAVE_TYPE_LABELS: Record<string, string> = {
  ANNUAL_LEAVE: 'Annual Leave',
  SICK_LEAVE: 'Sick Leave',
  SPECIAL_LEAVE: 'Special Leave',
  MATERNITY_LEAVE: 'Maternity Leave',
  WORK_RELATED_LEAVE: 'Work Related Leave'
};

function parseIsoToLocalDate(iso?: string): Date | undefined {
  if (!iso) return undefined;
  const day = iso.split('T')[0];
  const parts = day.split('-').map(Number);
  const y = parts[0];
  const m = parts[1];
  const d = parts[2];
  if (!y || !m || !d) return undefined;
  return new Date(y, m - 1, d);
}

function ReadOnlyDateField({ iso }: { iso?: string }) {
  const d = parseIsoToLocalDate(iso);
  const formatted = d ? format(d, 'MMMM d, yyyy') : '—';
  return (
    <div
      className="pointer-events-none flex w-full select-none items-center justify-between rounded-[8px] border px-[10px] py-1.5 text-sm dark:border dark:bg-background"
      aria-readonly
    >
      <span className="min-w-0 truncate text-sm text-gray-500 dark:text-white">
        {formatted}
      </span>
    </div>
  );
}

const LeaveDetail = ({
  isOpen,
  setIsOpen,
  param,
  mode,
  setIsReload,
  refreshData,
  type
}: {
  isOpen: boolean;
  setIsOpen: any;
  param: any;
  mode: any;
  setIsReload: (value: boolean) => void;
  refreshData?: () => void;
  type: string;
}) => {
  const closeModal = () => setIsOpen(false);
  const [leaveDetailList, setleaveDetailList] = useState<any>();
  const [isLoading, setIsLoading] = useState(false);
  //state for approve and reject button
  const [isApproveLoading, setIsApproveLoading] = useState(false);
  const [isRejectLoading, setIsRejectLoading] = useState(false);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [pendingApproveRejectAction, setPendingApproveRejectAction] = useState<{
    type: 'leavems' | 'otms';
    action: 'ACCEPTED' | 'REJECTED';
    user?: any;
    isBulk?: boolean;
  } | null>(null);

  // Get user roles and session from Redux
  const userRoles = useSelector((state: RootState) => state.usersLMS.userRole);
  const session = useSelector((state: RootState) => state.usersLMS.session);
  const referrer = leaveDetailList?.referrers;
  const referrerId = referrer?.loginId;

  const referrerApprovedRecord = leaveDetailList?.managerApproved?.find(
    (a: { loginId: string; dateTime: string }) => a.loginId === referrerId
  );

  const referrerRejectedRecord = leaveDetailList?.managerRejected?.find(
    (r: { loginId: string; dateTime: string }) => r.loginId === referrerId
  );

  const referrerStatus = referrerApprovedRecord
    ? 'APPROVED'
    : referrerRejectedRecord
    ? 'REJECTED'
    : 'PENDING';

  const referrerDate =
    referrerApprovedRecord?.dateTime || referrerRejectedRecord?.dateTime;

  // Get current user's loginId from session/localStorage
  const getCurrentUserLoginId = (): string => {
    // Try to get from session/localStorage
    if (typeof window !== 'undefined') {
      try {
        const accessData =
          localStorage.getItem('access') || sessionStorage.getItem('access');
        if (accessData) {
          const sessionData = JSON.parse(accessData);
          return sessionData?.userId || '';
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

  const normalizeId = (v: any): string => {
    if (v === undefined || v === null) return '';
    return String(v).trim().toLowerCase();
  };

  const getRequestOwnerLoginId = (request: any): string => {
    const u = request?.user;
    return u?.loginId;
  };

  const isCurrentUserRequestOwner = (request: any): boolean => {
    const currentUserLoginId = normalizeId(getCurrentUserLoginId());
    const ownerLoginId = normalizeId(getRequestOwnerLoginId(request));
    if (!currentUserLoginId || !ownerLoginId) return false;
    return currentUserLoginId === ownerLoginId;
  };

  const canCurrentUserViewAttachment = (request: any): boolean => {
    if (
      userRoles?.includes('HR_ADMIN') ||
      userRoles?.includes('MANAGER_ADMIN')
    ) {
      return true;
    }
    return isCurrentUserRequestOwner(request);
  };

  // Check if current user has already approved this request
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

  // Check if current user can approve this request
  const canUserApproveRequest = (request: any): boolean => {
    if (!request?.approver) return false;

    // Get current user's loginId from session
    const currentUserLoginId = getCurrentUserLoginId();
    if (!currentUserLoginId) return false;
    // If user is admin, allow everything
    if (userRoles?.includes('HR_ADMIN')) {
      return true;
    }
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
  };

  const handleLeaveById = async () => {
    try {
      const response = await getLeaveById(param);
      var transformedData = response?.data.payload;

      setleaveDetailList(transformedData);
      return response;
    } catch (error: any) {
      showToast(`${error?.response?.message}`);
      // console.log('transformedData error: ', error);
      return error;
    }
  };
  const handleselectOption = (e: any) => {
    const newSelectVal = e.target.value;
    const defaultVal = leaveDetailList.startShift;
    if (newSelectVal === '') {
      setleaveDetailList((prevState: any) => ({
        ...prevState,
        startShift: defaultVal
      }));
    } else {
      setleaveDetailList((prevState: any) => ({
        ...prevState,
        startShift: newSelectVal
      }));
    }
  };
  const handleEndShift = (e: any) => {
    const newSelectVal = e.target.value;
    const defaultvalue = leaveDetailList.endShift;
    if (newSelectVal === '') {
      setleaveDetailList((prevState: any) => ({
        ...prevState,
        endShift: defaultvalue
      }));
    } else {
      setleaveDetailList((prevState: any) => ({
        ...prevState,
        endShift: newSelectVal
      }));
    }
  };
  const handleInputTextChange = (e: any) => {
    const newValue = e.target.value;
    const defaultValue = leaveDetailList.reason;

    if (newValue === '') {
      setleaveDetailList((prevState: any) => ({
        ...prevState,
        reason: defaultValue
      }));
    } else {
      setleaveDetailList((prevState: any) => ({
        ...prevState,
        reason: newValue
      }));
    }
  };

  const handleLeaveType = (e: any) => {
    const newValue = e.target.value;
    const defaultValue = leaveDetailList.leaveTypeId;

    if (newValue === '') {
      setleaveDetailList((prevState: any) => ({
        ...prevState,
        leaveTypeId: defaultValue
      }));
    } else {
      setleaveDetailList((prevState: any) => ({
        ...prevState,
        leaveTypeId: newValue
      }));
    }
  };
  //get approved and reference
  const [approvedata, setData] = useState<any>([]);
  const [referancedata, setreference] = useState<any>('');
  useEffect(() => {
    const fetchManagerApprover = async () => {
      try {
        const response = await getApprover();
        const payload = response.data.payload;
        // Add null checks for the payload structure
        if (!payload) {
          showToast('No manager approver data available');
          return;
        }
        // Safely access referrerLoginId with null check
        const referrenceId = payload.referrerLoginId?.loginId || '';
        // Safely map managers with null check
        const mappedManagers =
          payload?.managers?.map((manager: any) => ({
            managerId: manager.managerId,
            managerName: manager.managerName,
            loginId: manager.loginId,
            relationshipType: manager.relationshipType,
            fullName: '', // Empty as per requirement
            position: '', // Empty as per requirement
            department: '' // Empty as per requirement
          })) || [];

        const newPayload = [...mappedManagers];
        setData(newPayload);
        setreference(referrenceId);
      } catch (error) {
        toast.error(`Error fetching manager approver: ${errorMessage(error)}`);
        // console.error('Error fetching manager approver:', error);
      } finally {
        // showToast('Loading completed');
        //setLoading(false);
      }
    };

    if (type !== 'leavebalances') {
      fetchManagerApprover();
    }
  }, []);

  const [approvedmanager, setapprovedmanager] = useState<any>([]);
  useEffect(() => {
    if (approvedata && approvedata.length > 0) {
      const loginIds = approvedata.map((data: any) => data.loginId);
      setapprovedmanager(loginIds);
    }
  }, [approvedata]);

  const formatDate = (date?: string) => {
    if (!date || date === '0001-01-01') return '-';

    const d = new Date(`${date}T00:00:00`);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();

    return `${day}/${month}/${year}`;
  };

  const handleUpdate = async () => {
    const requsetBody = {
      leaveTypeId: leaveDetailList.leaveTypeId,
      startDate: leaveDetailList.startDate,
      endDate: leaveDetailList.endDate,
      reason: leaveDetailList.reason,
      startShift: leaveDetailList.startShift,
      endShift: leaveDetailList.endShift,
      approverLoginId: approvedmanager,
      referrerLoginIds: referancedata
    };

    try {
      const response = (await updateMyLeave(param, requsetBody)) as {
        status: number;
        data: { message: string };
        message: string;
      };
      if (response.status === 500) {
        toast.error(response.data.message);
      } else if (response.status === 200) {
        toast.success(response.data.message);
      }
      setIsOpen(false);
      setIsReload(true);
    } catch (error) {
      setIsReload(false);
      showToast(`Error updating leave: ${errorMessage(error)}`);
      // console.error('Error:', error);
    }
  };
  // useEffect(() => {
  //   handleListOT();
  //   //console.log('leaveDetailList updated:', leaveDetailList.requestDate);

  //   //console.log("leaveDetailList", leaveDetailList)
  // }, [param]);

  const handleUpdateStatusLeave = async (user: any, status: any) => {
    if (status === 'ACCEPTED') {
      setIsApproveLoading(true);
    } else {
      setIsRejectLoading(true);
    }
    try {
      const response = await upDateNewStatusLeave(status, user.id);
      if (status === 'ACCEPTED') {
        toast.success('Leave request approved successfully.');
        refreshData?.();
      } else {
        toast.success('Leave request rejected successfully.');
        refreshData?.();
      }
      // Refresh the navigation pending count
      refreshLeavePendingCount();
      setIsOpen(false);
      return response;
    } catch (error: any) {
      showToast(`${error?.data?.message}`);
      setIsLoading(false);
    } finally {
      if (status === 'ACCEPTED') {
        setIsApproveLoading(false);
      } else {
        setIsRejectLoading(false);
      }
    }
  };

  const handleConfirmApproveReject = async () => {
    if (!pendingApproveRejectAction || !leaveDetailList) return;
    try {
      await handleUpdateStatusLeave(
        leaveDetailList,
        pendingApproveRejectAction.action
      );
    } finally {
      setIsConfirmModalOpen(false);
      setPendingApproveRejectAction(null);
    }
  };

  const handleDateChange = () => {
    toast.error('Cannot Choose date');
  };
  const handleTimeChange = () => {
    toast.error('Cannot Choose Time');
  };

  // Check if file is an image
  const isImageFile = (filename: string): boolean => {
    if (!filename) return false;
    const imageExtensions = [
      '.jpg',
      '.jpeg',
      '.png',
      '.gif',
      '.webp',
      '.bmp',
      '.svg'
    ];
    const lowerFilename = filename.toLowerCase();
    return imageExtensions.some((ext) => lowerFilename.endsWith(ext));
  };

  // Handle file click
  const handleFileClick = async (filename: string) => {
    if (!filename) return;

    const loadingToast = toast.loading('Loading file...');
    try {
      const response = await getFile(filename);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);

      if (isImageFile(filename)) {
        // ✅ Show image in modal
        setPreviewImageUrl(url);
        setIsPreviewOpen(true);
      } else {
        // ✅ Download file
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }

      toast.dismiss(loadingToast);

      // Clean up object URL after a delay to avoid memory leaks
      setTimeout(() => {
        if (!isImageFile(filename)) window.URL.revokeObjectURL(url);
      }, 100);
    } catch (error) {
      toast.dismiss(loadingToast);
      toast.error('Failed to access file. Please try again.');
    }
  };

  useEffect(() => {
    if ((type === 'leave' || type === 'leavems') && param) {
      handleLeaveById();
    }
  }, [param, mode, type, isOpen]);

  if (!leaveDetailList) return <></>;

  const canViewAttachment = canCurrentUserViewAttachment(leaveDetailList);

  const durationDisplay = (() => {
    const v = leaveDetailList?.workDayFraction;
    if (v === undefined || v === null || v === '') return '—';
    const n = typeof v === 'number' ? v : parseFloat(String(v));
    if (Number.isNaN(n)) return String(v);
    const dayWord = n < 1 || n === 1 ? 'day' : 'days';
    return `${n.toFixed(1)} ${dayWord}`;
  })();

  const statusDisplay =
    leaveDetailList?.status === 'REQUEST'
      ? 'Request'
      : leaveDetailList?.status === 'ACCEPTED'
      ? 'Accepted'
      : leaveDetailList?.status === 'REJECTED'
      ? 'Rejected'
      : leaveDetailList?.status === 'PENDING'
      ? 'Pending'
      : leaveDetailList?.status ?? '—';

  const approverList = leaveDetailList?.approver ?? [];
  const approverCount = approverList.length;
  /** 1–2 managers: fill row; 3+: fixed columns + horizontal scroll */
  const useApproverScroll = approverCount >= 3;

  return (
    <>
      <Modal
        isOpen={isOpen}
        onOpenChange={closeModal}
        // isDismissable={false}
        isKeyboardDismissDisabled={true}
        classNames={{
          base: 'max-h-[90vh] overflow-hidden',
          body: 'overflow-y-auto custom-scroll',
          wrapper: 'overflow-hidden'
        }}
      >
        <ModalContent className="flex-col overflow-hidden">
          {(closeModal) => (
            <>
              <ModalHeader className="flex flex-col gap-1 px-4 py-3">
                {/* {mode === 'view' ? 'View leave request' : 'Edit Leave Request'} */}
                <span className="text-[16px] font-medium capitalize">
                  {leaveDetailList?.user?.fullName} (
                  {leaveDetailList?.user?.internal_id})
                </span>
              </ModalHeader>
              {mode === 'view' ? (
                <ModalBody className="custom-scroll px-4 py-1">
                  <div className="flex items-start">
                    <label className="min-w-[90px] pt-2 text-sm text-black dark:text-white">
                      {tx('Leave type')}
                    </label>
                    <div className="flex w-full flex-wrap items-center gap-4">
                      <div className="flex h-9 w-full items-center rounded-lg border border-gray-200 px-2 dark:border dark:bg-background">
                        <span className="truncate text-sm text-black dark:text-white">
                          {LEAVE_TYPE_LABELS[leaveDetailList?.leaveTypeId] ??
                            leaveDetailList?.leaveTypeId ??
                            '—'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start">
                    <label className="min-w-[90px] pt-2 text-sm text-black dark:text-white">
                      {tx('Start Date')}
                    </label>
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-4">
                        <ReadOnlyDateField iso={leaveDetailList?.startDate} />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start">
                    <label className="min-w-[90px] pt-2 text-sm text-black dark:text-white">
                      {tx('End Date')}
                    </label>
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-4">
                        <ReadOnlyDateField iso={leaveDetailList?.endDate} />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start">
                    <label className="min-w-[90px] pt-2 text-sm text-black dark:text-white">
                      {tx('Duration')}
                    </label>
                    <div className="flex-1">
                      <div className="flex max-w-full cursor-default items-center justify-between gap-2 rounded-lg border px-[10px] py-1.5 dark:border dark:bg-background">
                        <Image
                          src={getAssetPath('/svg/timeicon.svg')}
                          alt=""
                          width={16}
                          height={16}
                          className="hidden shrink-0 dark:invert"
                        />
                        <span className="min-w-0 flex-1 truncate text-sm text-black dark:text-white">
                          {durationDisplay}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start">
                    <label className="min-w-[90px] pt-2 text-sm text-black dark:text-white">
                      {tx('Approver')}
                    </label>
                    <div
                      className={`min-w-0 flex-1 rounded-lg border border-[#d4d4d8] dark:border-neutral-600 ${
                        useApproverScroll
                          ? 'custom-scroll overflow-x-auto overflow-y-hidden'
                          : 'overflow-hidden'
                      }`}
                    >
                      <div
                        className={`flex min-h-full divide-x divide-[#d4d4d8] dark:divide-neutral-600 ${
                          useApproverScroll ? 'w-max' : 'w-full'
                        }`}
                      >
                        {approverList.length > 0 ? (
                          approverList.map((manager: any, index: number) => {
                            const approved =
                              leaveDetailList.managerApproved?.some(
                                (a: { loginId: string }) =>
                                  a.loginId === manager.loginId
                              );
                            const rejected =
                              leaveDetailList.managerRejected?.some(
                                (r: { loginId: string }) =>
                                  r.loginId === manager.loginId
                              );
                            const actionDate =
                              leaveDetailList.managerApproved?.find(
                                (a: { loginId: string; dateTime: string }) =>
                                  a.loginId === manager.loginId
                              )?.dateTime ||
                              leaveDetailList.managerRejected?.find(
                                (r: { loginId: string; dateTime: string }) =>
                                  r.loginId === manager.loginId
                              )?.dateTime;

                            return (
                              <div
                                key={
                                  manager.loginId ??
                                  manager.id ??
                                  `appr-${index}`
                                }
                                className={`flex flex-col text-sm ${
                                  useApproverScroll
                                    ? 'w-[150px] shrink-0 sm:w-[168px]'
                                    : 'min-w-0 flex-1 basis-0'
                                }`}
                              >
                                <div className="font-lg border-b border-[#d4d4d8] bg-[#f4f4f5] px-2 py-1.5 text-center text-xs text-black dark:border-neutral-600 dark:bg-neutral-800 dark:text-white">
                                  <span
                                    className="block truncate"
                                    title={`Manager ${index + 1}`}
                                  >
                                    Manager {index + 1}
                                  </span>
                                </div>
                                <div className="flex min-h-[36px] w-full min-w-0 flex-1 items-center justify-center border-b border-[#d4d4d8] bg-white px-2 py-1 text-blue-600 dark:border-neutral-600 dark:bg-background dark:text-blue-400">
                                  <span
                                    className="block w-full truncate text-center text-[13px]"
                                    title={
                                      manager.fullName || manager.name || ''
                                    }
                                  >
                                    {manager.fullName || manager.name}
                                  </span>
                                </div>
                                <div
                                  className={`flex min-h-[30px] items-center justify-center bg-white px-2 py-1 text-center text-xs tabular-nums dark:bg-background ${
                                    approved
                                      ? 'text-green-600 dark:text-green-400'
                                      : rejected
                                      ? 'text-red-600 dark:text-red-400'
                                      : 'text-black dark:text-white'
                                  }`}
                                  aria-label={
                                    approved || rejected
                                      ? formatDate(actionDate)
                                      : 'Pending approval'
                                  }
                                >
                                  {approved || rejected
                                    ? formatDate(actionDate)
                                    : '\u00a0'}
                                </div>
                              </div>
                            );
                          })
                        ) : (
                          <div
                            className={`flex flex-col text-sm ${
                              useApproverScroll
                                ? 'w-[150px] shrink-0 sm:w-[168px]'
                                : 'w-full min-w-0 flex-1 basis-0'
                            }`}
                          >
                            <div className="flex min-h-[32px] flex-1 items-center justify-center border-[#d4d4d8] bg-white px-2 text-xs text-gray-400 dark:border-neutral-600 dark:text-neutral-500">
                              {tx('No manager assigned')}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start">
                    <label className="min-w-[90px] pt-2 text-sm text-black dark:text-white">
                      {tx('Reason')}
                    </label>
                    <div className="flex-1">
                      <div className="mb-1 min-h-[80px] whitespace-pre-wrap rounded-md border border-[#E4E4E7] bg-background px-3 py-2 text-sm text-black dark:border dark:text-white">
                        {leaveDetailList?.reason?.trim()
                          ? leaveDetailList.reason
                          : '—'}
                      </div>
                    </div>
                  </div>

                  {(leaveDetailList?.leaveTypeId === 'SICK_LEAVE' ||
                    leaveDetailList?.leaveTypeId === 'SPECIAL_LEAVE') &&
                    leaveDetailList?.file && (
                      <div className="flex items-start">
                        <label className="min-w-[90px] pt-2 text-sm text-black dark:text-white">
                          {tx('Attachment')}
                        </label>
                        <div className="flex-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!canViewAttachment) {
                                return;
                              }
                              handleFileClick(leaveDetailList.file);
                            }}
                            className={`flex w-full max-w-md items-center gap-2 rounded-[8px] border border-[#E4E4E7] px-[10px] py-2 text-left text-sm text-blue-600 dark:border dark:bg-[#222222] dark:text-blue-400 ${
                              !canViewAttachment
                                ? 'cursor-default'
                                : 'cursor-pointer hover:bg-gray-50 hover:text-blue-800 hover:underline'
                            }`}
                            title={leaveDetailList.file}
                            aria-label={leaveDetailList.file}
                          >
                            <File className="h-4 w-4 shrink-0" />
                            <span className="truncate">
                              {leaveDetailList.file}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}

                  {/* <div className="flex items-start">
                    <label className="min-w-[100px] pt-2 text-sm text-black dark:text-white">
                      {tx('Request date')}
                    </label>
                    <div className="flex-1">
                      <ReadOnlyDateField iso={leaveDetailList?.appliedDate} />
                    </div>
                  </div>

                  <div className="flex items-start">
                    <label className="min-w-[100px] pt-2 text-sm text-black dark:text-white">
                      {tx('Status')}
                    </label>
                    <div className="flex-1">
                      <div className="flex h-9 max-w-[320px] items-center rounded-lg border border-gray-200 px-3 dark:border dark:bg-background">
                        <span className="text-sm text-black dark:text-white">
                          {statusDisplay}
                        </span>
                      </div>
                    </div>
                  </div> */}
                </ModalBody>
              ) : (
                <ModalBody>
                  <p className="text-sm text-black dark:text-white">
                    {' '}
                    {tx('Start Date')}
                  </p>
                  <DatePicker
                    value={
                      leaveDetailList?.startDate
                        ? (parseDate(leaveDetailList?.startDate) as any)
                        : undefined
                    }
                    onChange={(value: any) => {
                      if (!value) {
                        showToast('Date is null or undefined');
                        // console.error('Date is null or undefined');
                        return;
                      }

                      let formattedDate;
                      try {
                        // Convert to string and split ISO date
                        const dateString = value.toString();
                        formattedDate = dateString.split('T')[0];
                      } catch (error) {
                        showToast(`Error formatting date:, ${error}`);
                        // console.error('Error formatting date:', error);
                        return;
                      }

                      setleaveDetailList({
                        ...leaveDetailList,
                        requestDate: formattedDate
                      });
                    }}
                  />
                  <p className="text-sm text-black dark:text-white">
                    {' '}
                    {tx('End Date')}
                  </p>
                  <DatePicker
                    value={
                      leaveDetailList?.endDate
                        ? (parseDate(leaveDetailList?.endDate) as any)
                        : undefined
                    }
                    onChange={(value: any) => {
                      if (!value) {
                        showToast(`Date is null or undefined`);
                        // console.error('Date is null or undefined');
                        return;
                      }

                      let formattedDate;
                      try {
                        // Convert to string and split ISO date
                        const dateString = value.toString();
                        formattedDate = dateString.split('T')[0];
                      } catch (error) {
                        showToast(`Error formatting date:, ${error}`);
                        // console.error('Error formatting date:', error);
                        return;
                      }

                      setleaveDetailList({
                        ...leaveDetailList,
                        requestDate: formattedDate
                      });
                    }}
                  />
                  <p className="text-sm text-black dark:text-white">
                    {tx('Start Shift')}
                  </p>
                  <Select
                    size="md"
                    className="w-full"
                    placeholder={tx('Please Select Type')}
                    variant="faded"
                    defaultSelectedKeys={[
                      leaveDetailList?.startShift
                        ? leaveDetailList.startShift
                        : 'Hello'
                    ]}
                    onChange={handleselectOption}
                  >
                    <SelectItem key="MORNING" value="MORNING">
                      MORNING
                    </SelectItem>
                    <SelectItem key="AFTERNOON" value="AFTERNOON">
                      {tx('Afternoon')}
                    </SelectItem>
                  </Select>
                  <p className="text-sm text-black dark:text-white">
                    {tx('End Shift')}
                  </p>
                  <Select
                    size="md"
                    className="w-full"
                    placeholder={tx('Please Select Type')}
                    variant="faded"
                    defaultSelectedKeys={[leaveDetailList?.endShift]}
                    onChange={handleEndShift}
                  >
                    <SelectItem key="MORNING" value="MORNING">
                      MORNING
                    </SelectItem>
                    <SelectItem key="AFTERNOON" value="AFTERNOON">
                      AFTERNOON
                    </SelectItem>
                  </Select>
                  <p className="text-sm text-black dark:text-white">
                    {tx('Reason')}
                  </p>
                  <Textarea
                    variant="faded"
                    disableAnimation
                    disableAutosize
                    classNames={{
                      input: 'resize-y min-h-[80px]'
                    }}
                    defaultValue={leaveDetailList?.reason}
                    onChange={handleInputTextChange}
                  />
                  <p className="text-sm text-black dark:text-white">
                    {tx('Type')}
                  </p>
                  <Select
                    size="md"
                    className="w-full"
                    placeholder={tx('Please Select Type')}
                    variant="faded"
                    defaultSelectedKeys={[
                      leaveDetailList?.leaveTypeId
                        ? leaveDetailList.leaveTypeId
                        : 'Hello'
                    ]}
                    onChange={handleLeaveType}
                  >
                    <SelectItem key="SICK_LEAVE" value="SICK_LEAVE">
                      SICK_LEAVE
                    </SelectItem>
                    <SelectItem key="SPECIAL_LEAVE" value="SPECIAL_LEAVE">
                      SPECIAL_LEAVE
                    </SelectItem>
                    <SelectItem key="ANNUAL_LEAVE" value="ANNUAL_LEAVE">
                      ANNUAL_LEAVE
                    </SelectItem>
                    <SelectItem key="MATERNITY_LEAVE" value="MATERNITY_LEAVE">
                      MATERNITY_LEAVE
                    </SelectItem>
                  </Select>
                </ModalBody>
              )}
              {mode === 'view' ? (
                <>
                  {/* Approve/Reject: only on leavems (not Leave tab). Admin: always. Manager: only when approver for this request. */}
                  {type === 'leavems' &&
                    (userRoles?.includes('HR_ADMIN') ||
                      (userRoles?.includes('MANAGER_ADMIN') &&
                        canUserApproveRequest(leaveDetailList))) && (
                      <ModalFooter className="px-5">
                        <div className="flex justify-end gap-2">
                          {(leaveDetailList?.status === 'REQUEST' ||
                            leaveDetailList?.status === 'PENDING') && (
                            <>
                              <Button
                                className="flex h-8 w-[90px] justify-center space-x-1 rounded-lg bg-red-600 p-[6px] text-sm text-white"
                                onPress={() => {
                                  setPendingApproveRejectAction({
                                    type: 'leavems',
                                    action: 'REJECTED',
                                    user: { id: leaveDetailList?.user },
                                    isBulk: false
                                  });
                                  setIsConfirmModalOpen(true);
                                }}
                              >
                                <p>{tx('Reject')}</p>
                              </Button>
                              {/* Show Approve button only if user hasn't already approved */}
                              {!isApprovedByCurrentManager(leaveDetailList) && (
                                <Button
                                  className="dark: flex h-8 w-[90px] justify-center space-x-1 rounded-[6px] bg-[#596AF4] p-[6px] text-sm text-white"
                                  onPress={() => {
                                    setPendingApproveRejectAction({
                                      type: 'leavems',
                                      action: 'ACCEPTED',
                                      user: { id: leaveDetailList?.user },
                                      isBulk: false
                                    });
                                    setIsConfirmModalOpen(true);
                                  }}
                                >
                                  <p>{tx('Approve')}</p>
                                </Button>
                              )}
                            </>
                          )}
                          {leaveDetailList?.status === 'ACCEPTED' &&
                            userRoles.includes('HR_ADMIN') && (
                              <>
                                <Button
                                  className="flex h-7 w-[90px] justify-center space-x-1 rounded-lg bg-red-600 p-[6px] text-sm text-white"
                                  onPress={() => {
                                    setPendingApproveRejectAction({
                                      type: 'leavems',
                                      action: 'REJECTED',
                                      user: { id: leaveDetailList?.user },
                                      isBulk: false
                                    });
                                    setIsConfirmModalOpen(true);
                                  }}
                                >
                                  <p>{tx('Reject')}</p>
                                </Button>
                              </>
                            )}
                        </div>
                      </ModalFooter>
                    )}
                </>
              ) : (
                <ModalFooter>
                  <Button
                    size="sm"
                    color="default"
                    className="rounded-2xl border border-gray-300 px-4 py-2 hover:bg-gray-200"
                    onPress={closeModal}
                  >
                    Cancle
                  </Button>
                  <Button
                    color="primary"
                    size="sm"
                    className="hover:bg-primary-dark rounded-md bg-primary bg-transparent px-4 py-2 text-white shadow focus:ring-primary dark:text-white"
                    onClick={handleUpdate}
                  >
                    {tx('Update')}
                  </Button>
                </ModalFooter>
              )}
            </>
          )}
        </ModalContent>
      </Modal>
      <Modal
        isOpen={isPreviewOpen}
        onOpenChange={() => setIsPreviewOpen(false)}
        size="xl"
      >
        <ModalContent>
          <img
            src={previewImageUrl!}
            alt="Preview"
            className="max-h-[90vh] max-w-full object-contain"
          />
        </ModalContent>
      </Modal>
      <ConfirmApproveRejectModal
        isOpen={isConfirmModalOpen}
        onClose={() => {
          setIsConfirmModalOpen(false);
          setPendingApproveRejectAction(null);
        }}
        pendingAction={pendingApproveRejectAction}
        selectedKeysCount={1}
        isLoading={false}
        approveLoading={isApproveLoading}
        rejectLoading={isRejectLoading}
        onConfirm={handleConfirmApproveReject}
      />
    </>
  );
};

export default LeaveDetail;
