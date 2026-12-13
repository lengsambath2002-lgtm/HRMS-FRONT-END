'use client';
import { tx } from '@/lib/i18n/tableKm';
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
  Spinner,
  Textarea
} from '@nextui-org/react';
import React, { useEffect, useState } from 'react';
import {
  overTimeRequestByID,
  upDateNewStatusOvertime
} from '@/features/overtime/api/overTime';
import { parseDate } from '@internationalized/date';
import toast from 'react-hot-toast';
import { useSelector } from 'react-redux';
import { RootState } from '@/app/service/Redux/store/store';
import { ConfirmApproveRejectModal } from '@/components/modal/ConfirmApproveRejectModal';
const OverTimeDetail = ({
  isOpen,
  setIsOpen,
  param,
  refreshData,
  type
}: {
  isOpen: boolean;
  setIsOpen: any;
  param: any;
  refreshData?: () => void;
  type: string;
}) => {
  const closeModal = () => setIsOpen(false);
  const [leaveDetailList, setleaveDetailList] = useState<any>({});
  const [isApproveLoading, setIsApproveLoading] = useState(false);
  const [isRejectLoading, setIsRejectLoading] = useState(false);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [pendingApproveRejectAction, setPendingApproveRejectAction] = useState<{
    type: 'leavems' | 'otms';
    action: 'ACCEPTED' | 'REJECTED';
    user?: any;
    isBulk?: boolean;
  } | null>(null);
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
    if (userRoles.includes('HR_ADMIN')) {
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
  const handleListOT = async () => {
    try {
      const response = await overTimeRequestByID(param);
      var transformedData = response?.data.payload;

      setleaveDetailList(transformedData);
      return response;
    } catch (error) {
      return error;
    }
  };

  useEffect(() => {
    if (!isOpen || !param) return;
    handleListOT();
  }, [param, isOpen]);

  // Prevent first-render placeholders until the payload is loaded.
  if (!leaveDetailList || Object.keys(leaveDetailList).length === 0)
    return <></>;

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
    const formatted = d
      ? d.toLocaleDateString('en-US', {
          month: 'long',
          day: 'numeric',
          year: 'numeric'
        })
      : '—';

    return (
      <div className="pointer-events-none flex w-full items-center justify-between rounded-[8px] border px-[10px] py-1.5 text-sm dark:border dark:bg-background">
        <span className="min-w-0 truncate text-sm text-gray-500 dark:text-white">
          {formatted}
        </span>
      </div>
    );
  }

  const formatDate = (date?: string) => {
    if (!date || date === '0001-01-01') return '-';

    const d = new Date(`${date}T00:00:00`);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();

    return `${day}/${month}/${year}`;
  };

  const handleUpdateStatusOvertime = async (user: any, status: any) => {
    if (status === 'ACCEPTED') {
      setIsApproveLoading(true);
    } else {
      setIsRejectLoading(true);
    }
    try {
      const overtimeIds = Array.isArray(user.id) ? user.id : [user.id];
      const response = await upDateNewStatusOvertime(overtimeIds, status);
      if (status === 'ACCEPTED') {
        toast.success('Overtime request approved successfully.');
      } else {
        toast.success('Overtime request rejected successfully.');
      }
      setIsOpen(false);
      refreshData?.();
      return response;
    } catch (error: any) {
      toast.error(`${error?.data?.message}`);
      setIsApproveLoading(false);
      setIsRejectLoading(false);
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
      await handleUpdateStatusOvertime(
        leaveDetailList,
        pendingApproveRejectAction.action
      );
    } finally {
      setIsConfirmModalOpen(false);
      setPendingApproveRejectAction(null);
    }
  };
  const approverList = leaveDetailList?.approver ?? [];
  const approverCount = approverList.length;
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
          body: 'overflow-y-auto max-h-[calc(90vh-120px)] custom-scroll',
          wrapper: 'overflow-hidden'
        }}
      >
        <ModalContent className="flex-col overflow-hidden">
          {(closeModal) => (
            <>
              <ModalHeader className="flex flex-col gap-1 px-5 py-3">
                {/* View OverTime Request */}
                <span className="text-[16px] font-medium capitalize">
                  {leaveDetailList?.user?.fullName} (
                  {leaveDetailList?.user?.internal_id})
                </span>
              </ModalHeader>
              <ModalBody className="custom-scroll px-4 py-1">
                <div className="flex items-start">
                  <p className="min-w-[100px] pt-2 text-sm text-black dark:text-white">
                    {tx('Overtime Type')}
                  </p>
                  <div className="flex w-full flex-wrap items-center gap-4">
                    <div className="flex h-9 w-full items-center rounded-lg border border-gray-200 px-2 dark:border dark:bg-background">
                      <span className="truncate text-sm text-black dark:text-white">
                        {leaveDetailList?.overTimeType}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-start">
                  <label className="min-w-[100px] pt-2 text-sm text-black dark:text-white">
                    {tx('Overtime Date')}
                  </label>
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-4">
                      {/* <ReadOnlyDateField iso={leaveDetailList?.startDate} /> */}
                      <ReadOnlyDateField iso={leaveDetailList?.overtimeDate} />
                    </div>
                  </div>
                </div>

                <div className="flex items-start">
                  <label className="min-w-[90px] pt-2 text-sm text-black dark:text-white">
                    Time
                  </label>
                  <div className="flex-1">
                    <div className="flex gap-2">
                      <input
                        type="time"
                        readOnly={true}
                        className="flex-1 rounded-lg border border-gray-200 bg-transparent px-3 py-1.5 text-sm text-black dark:border-neutral-600 dark:bg-background dark:text-white"
                        defaultValue={leaveDetailList?.startTime}
                      />
                      <input
                        type="time"
                        readOnly
                        className="flex-1 rounded-lg border border-gray-200 bg-transparent px-3 py-1.5 text-sm text-black dark:border-neutral-600 dark:bg-background dark:text-white"
                        defaultValue={leaveDetailList?.endTime}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-start">
                  <label className="min-w-[90px] pt-2 text-sm text-black dark:text-white">
                    {tx('Duration')}
                  </label>
                  <div className="flex-1">
                    <div className="flex max-w-full cursor-default items-center justify-between gap-2 rounded-lg border px-[10px] py-1.5 dark:border dark:bg-background">
                      <span className="min-w-0 flex-1 truncate text-sm text-black dark:text-white">
                        {leaveDetailList?.duration}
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
                                manager.loginId ?? manager.id ?? `appr-${index}`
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
                                  title={manager.fullName || manager.name || ''}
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
                {/* <p className="text-sm text-black dark:text-white">Referrer</p>
                <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 dark:border dark:bg-transparent">
                  {referrer ? (
                    <div className="flex items-center justify-between rounded-md bg-white px-4 py-3 shadow-sm dark:border dark:bg-transparent">
                      <div className="flex flex-col">
                        <span className="text-sm font-medium text-gray-800 dark:text-white">
                          {referrer.fullName || referrer.name}
                        </span>
                      </div>
                      <div className="flex flex-col items-end">
                        {referrerStatus === 'APPROVED' && (
                          <>
                            <span className="text-xs text-gray-400">
                              {tx('Approved Date')}
                            </span>
                            <span className="text-sm font-medium text-green-600 dark:text-white">
                              {formatDate(referrerDate)}
                            </span>
                          </>
                        )}

                        {referrerStatus === 'REJECTED' && (
                          <>
                            <span className="text-xs text-gray-400">
                              {tx('Rejected Date')}
                            </span>
                            <span className="text-sm font-medium text-red-600 dark:text-white">
                              {formatDate(referrerDate)}
                            </span>
                          </>
                        )}

                        {referrerStatus === 'PENDING' && (
                          <span className="text-sm font-medium text-gray-500 dark:text-white">
                            -
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400">
                      {tx('No referrer assigned')}
                    </p>
                  )}
                </div> */}
              </ModalBody>
              {type === 'otms' &&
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
                                type: 'otms',
                                action: 'REJECTED',
                                user: { id: leaveDetailList?.user },
                                isBulk: false
                              });
                              setIsConfirmModalOpen(true);
                            }}
                          >
                            <p>{tx('Reject')}</p>
                          </Button>
                          {!isApprovedByCurrentManager(leaveDetailList) && (
                            <Button
                              className="dark: flex h-8 w-[90px] justify-center space-x-1 rounded-lg bg-[#596AF4] p-[6px] text-sm text-white"
                              onPress={() => {
                                setPendingApproveRejectAction({
                                  type: 'otms',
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
                                  type: 'otms',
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
                    {/* )} */}
                  </ModalFooter>
                )}
            </>
          )}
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

export default OverTimeDetail;
