'use client';
import {
  checkInAttendance,
  checkOutAttendance,
  attendancesByUser
} from '@/features/attendance/api/attendances';
import { login } from '@/features/auth/api/signin';
import { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import { useUserSession } from '@/features/auth/api/UserSession';
import { updateToken } from '@/lib/api/ihttp';
import { Modal, ModalContent, ModalBody } from '@nextui-org/react';
import { HStack, PinInput, PinInputField } from '@chakra-ui/react';
import AppLogo from '@/components/brand/AppLogo';
import { toast } from 'react-hot-toast';
import { getAssetPath } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Loading } from '@/components/ui/skeletons';
interface AttendanceScanProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  setIsReload?: (reload: boolean) => void;
  refreshData?: () => void;
}

export default function AttendanceScan({
  isOpen,
  onOpenChange,
  setIsReload,
  refreshData
}: AttendanceScanProps) {
  const [isProcessingAttendance, setIsProcessingAttendance] = useState(false);
  const [isProcessingAttendanceOut, setIsProcessingAttendanceOut] =
    useState(false);
  const [localRefreshData, setLocalRefreshData] = useState(false);
  const [attendanceData, setAttendanceData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isInitialized, setIsInitialized] = useState(false);
  const [otpPopUp, setOtpPopUp] = useState(false);
  const [pinValues, setPinValues] = useState(['', '', '', '', '', '']);
  const [checkInLoading, setCheckInLoading] = useState(false);
  const [checkOutLoading, setCheckOutLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [attendanceType, setAttendanceType] = useState<
    'checkin' | 'checkout' | null
  >(null);
  const [isOtpVerifying, setIsOtpVerifying] = useState(false);
  const [lastOtpSubmitted, setLastOtpSubmitted] = useState('');
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isVerificationBlocked = useRef(false);
  const isFromPaste = useRef(false);
  const { userSessionCustom } = useUserSession();

  // Use the token from localStorage that the ihttps interceptor expects
  const [user_token, setUserToken] = useState<string | null>(null);

  // Set token after component mounts to avoid hydration mismatch
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('tid');
      setUserToken(token);
      setIsInitialized(true);
    }
  }, []);

  // Fetch attendance data
  useEffect(() => {
    const fetchAttendanceData = async () => {
      try {
        setLoading(true);

        if (!user_token) {
          throw new Error('No authentication token available');
        }

        // Set the global token for the ihttps interceptor
        if (typeof window !== 'undefined') {
          localStorage.setItem('tid', user_token);
          updateToken(user_token);
        }

        const today = new Date().toISOString().split('T')[0]; // Format as YYYY-MM-DD
        const attendanceResponse = await attendancesByUser({
          startDate: today,
          endDate: today
        });
        setAttendanceData(attendanceResponse?.data);
      } catch (error: any) {
        setAttendanceData(null);
      } finally {
        setLoading(false);
      }
    };

    // Only fetch data after initialization and if we have a token
    if (isInitialized) {
      if (user_token) {
        fetchAttendanceData();
      } else {
        setLoading(false);
      }
    }
  }, [user_token, isInitialized]);

  // Send OTP for attendance
  const sendOtpForAttendance = async (type: 'checkin' | 'checkout') => {
    if (!userSessionCustom?.userId) {
      // Show error toast
      toast.error('User information not available');
      return;
    }
    // Set loading state for the specific button clicked
    if (type === 'checkin') {
      setCheckInLoading(true);
    } else {
      setCheckOutLoading(true);
    }
    try {
      const response = await login({
        userId: userSessionCustom.userId,
        useInttId: userSessionCustom.useInttId || userSessionCustom.use_intt_id
      });

      if (response?.status === 200) {
        // Show success toast
        toast.success('OTP sent successfully!');
        setAttendanceType(type);
        setOtpPopUp(true);
      } else {
        // Show error toast
        toast.error('Failed to send OTP');
      }
    } catch (error: any) {
      // Show error toast
      toast.error(error?.response?.data?.message || 'Failed to send OTP');
    } finally {
      // Clear loading state for the specific button
      if (type === 'checkin') {
        setCheckInLoading(false);
      } else {
        setCheckOutLoading(false);
      }
    }
  };

  // Handle OTP Verification
  const handleOtpVerify = async (otp: string) => {
    // Prevent duplicate API calls
    if (isOtpVerifying) {
      return;
    }

    // Prevent submitting the same OTP multiple times
    if (lastOtpSubmitted === otp) {
      return;
    }

    if (!userSessionCustom?.userId || !attendanceType) {
      // Show error toast
      toast.error('Invalid request');
      return;
    }

    setIsOtpVerifying(true);
    isVerificationBlocked.current = true;
    setLastOtpSubmitted(otp);

    // Set loading state for the specific attendance type
    if (attendanceType === 'checkin') {
      setCheckInLoading(true);
    } else {
      setCheckOutLoading(true);
    }
    try {
      const request = {
        userId: userSessionCustom.userId,
        useInttId: userSessionCustom.useInttId || userSessionCustom.use_intt_id,
        otpCode: otp
      };

      let response;
      if (attendanceType === 'checkin') {
        response = await checkInAttendance(request);
      } else {
        response = await checkOutAttendance(request);
      }

      // Show success toast
      toast.success(response?.data?.message);

      // Refresh attendance data (optional - don't show errors)
      try {
        const today = new Date().toISOString().split('T')[0];
        const attendanceResponse = await attendancesByUser({
          startDate: today,
          endDate: today
        });
        setAttendanceData(attendanceResponse?.data);
      } catch (refreshError) {
        // Don't show error for attendance refresh - it's optional
        console.log('Attendance refresh failed:', refreshError);
      }
      setLocalRefreshData(true);
      setIsReload?.(true);
      setOtpPopUp(false);
      setTimeout(() => {
        // Close the modal and refresh data
        onOpenChange(false);
        if (refreshData) {
          refreshData();
        }
        if (setIsReload) {
          setIsReload(true);
        }
      }, 500);
    } catch (error: any) {
      setIsOtpVerifying(false);
      isVerificationBlocked.current = false;
      setLastOtpSubmitted(''); // Reset to allow re-submission after error
      toast.error(error?.data?.message);

      // Clear fields only if OTP came from paste, keep fields if typed
      if (isFromPaste.current) {
        setPinValues(['', '', '', '', '', '']);
      }
    } finally {
      // Clear loading state for the specific attendance type
      if (attendanceType === 'checkin') {
        setCheckInLoading(false);
      } else {
        setCheckOutLoading(false);
      }
    }
  };

  // Handle Check In
  const handleCheckIn = async () => {
    await sendOtpForAttendance('checkin');
  };

  // Handle Check Out
  const handleCheckOut = async () => {
    await sendOtpForAttendance('checkout');
  };

  // Handle OTP Input Change
  const handlePinChange = (index: number, value: string) => {
    // If user is clearing a field, reset the verification state to allow new input
    if (value === '') {
      setIsOtpVerifying(false);
      isVerificationBlocked.current = false;
    }

    // Don't allow input changes while OTP verification is in progress
    if (isOtpVerifying || isVerificationBlocked.current) {
      return;
    }

    // Only allow single digits or empty string
    if (value && !/^\d$/.test(value)) {
      return;
    }

    const newPinValues = [...pinValues];
    newPinValues[index] = value;
    setPinValues(newPinValues);

    // Mark that this OTP came from typing (not paste)
    isFromPaste.current = false;

    // Check if all 6 digits are filled and valid
    const allFilled = newPinValues.every((pin) => pin !== '');
    const allDigits = newPinValues.every((pin) => /^\d$/.test(pin));

    if (allFilled && allDigits && newPinValues.length === 6) {
      const otp = newPinValues.join('');
      if (/^\d{6}$/.test(otp)) {
        // Clear any existing timeout
        if (debounceTimeoutRef.current) {
          clearTimeout(debounceTimeoutRef.current);
        }
        // Set a new timeout to debounce rapid changes
        debounceTimeoutRef.current = setTimeout(() => {
          handleOtpVerify(otp);
        }, 300);
      }
    }
  };

  // Handle paste event for PIN input
  const handlePinPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    // Don't allow paste while OTP verification is in progress
    if (isOtpVerifying || isVerificationBlocked.current) {
      return;
    }

    const pastedData = e.clipboardData.getData('text').replace(/\D/g, ''); // Remove non-digits

    if (pastedData.length === 6) {
      const newPinValues = pastedData.split('');
      setPinValues(newPinValues);

      // Mark that this OTP came from paste
      isFromPaste.current = true;

      // Auto-submit after paste with debouncing
      // Clear any existing timeout
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
      // Set a new timeout to debounce rapid changes
      debounceTimeoutRef.current = setTimeout(() => {
        handleOtpVerify(pastedData);
      }, 300);
    } else if (pastedData.length > 0) {
      // Handle partial paste
      const newPinValues = [...pinValues];
      for (let i = 0; i < Math.min(pastedData.length, 6); i++) {
        newPinValues[i] = pastedData[i];
      }
      setPinValues(newPinValues);

      // Auto-submit if all fields are filled
      if (newPinValues.every((pin) => pin !== '')) {
        // Clear any existing timeout
        if (debounceTimeoutRef.current) {
          clearTimeout(debounceTimeoutRef.current);
        }
        // Set a new timeout to debounce rapid changes
        debounceTimeoutRef.current = setTimeout(() => {
          handleOtpVerify(newPinValues.join(''));
        }, 300);
      }
    }
  };

  // Resend OTP
  const resendOtp = async () => {
    if (!attendanceType) {
      toast.error('Invalid request');
      return;
    }

    // Clear any pending timeouts
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
      debounceTimeoutRef.current = null;
    }

    // Clear OTP fields when resending
    setPinValues(['', '', '', '', '', '']);
    setIsOtpVerifying(false); // Reset verification state
    isVerificationBlocked.current = false; // Unblock input
    isFromPaste.current = false; // Reset paste flag
    setLastOtpSubmitted(''); // Reset last submitted OTP

    setResendLoading(true);
    try {
      await sendOtpForAttendance(attendanceType);
    } catch (error) {
      toast.error('Failed to resend OTP');
    } finally {
      setResendLoading(false);
    }
  };
  // Don't render main content until initialized to prevent hydration mismatch
  // This ensures server and client render the same content initially
  if (!isInitialized) {
    return (
      // the scan card: photo and name, then the check-in / check-out pair
      <Loading className="p-6">
        <Skeleton className="mb-4 h-6 w-40" />
        <div className="mb-6 flex items-center gap-4">
          <Skeleton className="h-20 w-20 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-4 w-1/4" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-6">
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
      </Loading>
    );
  }

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      size="2xl"
      backdrop="blur"
      className="w-[450px] dark:border"
    >
      <ModalContent>
        <ModalBody className="p-6">
          {/* Header with Close Button */}
          <div className="mb-4 flex items-center justify-between">
            <h1 className="text-xl font-semibold">Attendance Scan</h1>
          </div>

          {/* Main Card */}
          <div className="bg-white dark:bg-transparent">
            {/* User Information Section */}
            <div className="mb-6 flex items-center space-x-4">
              <div className="relative">
                <Image
                  src={userSessionCustom?.prfl_PHTG || '/default_profile.png'}
                  alt="Profile"
                  width={90}
                  height={90}
                  className="h-20 w-20 rounded-full object-cover"
                />
              </div>
              <div className="flex-1">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                  {userSessionCustom?.flnm || 'User'}
                </h2>
                <p className="text-sm text-gray-500 dark:text-white">
                  {userSessionCustom?.dvsn_NM || 'Department'}
                </p>
                <p className="text-sm text-gray-500 dark:text-white">
                  {userSessionCustom?.jbcl_NM || 'Position'}
                </p>
              </div>
            </div>

            {/* Attendance Section */}
            <div className="grid grid-cols-2 gap-6">
              {/* Check In Section */}
              <div className="text-center">
                <div className="mb-3 flex space-x-2">
                  <button
                    onClick={handleCheckIn}
                    disabled={
                      isProcessingAttendance ||
                      checkInLoading ||
                      attendanceData?.payload?.attendance?.[0]?.checkIn !== null
                    }
                    className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-200 text-gray-600 disabled:opacity-50"
                  >
                    {checkInLoading ? (
                      <div className="h-5 w-5 animate-spin rounded-full border-b-2 border-blue-600"></div>
                    ) : (
                      <Image
                        src={getAssetPath('/svg/in.svg')}
                        alt="Check In"
                        width={20}
                        height={20}
                      />
                    )}
                  </button>
                  <div className="text-center">
                    <p className="text-sm font-medium text-gray-900 dark:text-white">
                      {loading ? (
                        <Skeleton className="h-4 w-16" />
                      ) : (
                        attendanceData?.payload?.attendance?.[0]?.checkIn ||
                        '00:00:00'
                      )}
                    </p>
                    <p className="text-start text-xs font-medium text-green-600">
                      Check-In
                    </p>
                  </div>
                </div>
              </div>

              {/* Check Out Section */}
              <div className="text-center">
                <div className="mb-3 flex justify-center space-x-2">
                  <button
                    onClick={handleCheckOut}
                    disabled={isProcessingAttendanceOut || checkOutLoading}
                    className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-200 text-blue-600 disabled:opacity-50"
                  >
                    {checkOutLoading ? (
                      <div className="h-5 w-5 animate-spin rounded-full border-b-2 border-blue-600"></div>
                    ) : (
                      <Image
                        src={getAssetPath('/svg/out.svg')}
                        alt="Check Out"
                        width={20}
                        height={20}
                      />
                    )}
                  </button>
                  <div className="text-center">
                    <p className="text-sm font-medium text-gray-900 dark:text-white">
                      {loading ? (
                        <Skeleton className="h-4 w-16" />
                      ) : (
                        attendanceData?.payload?.attendance?.[0]?.checkOut ||
                        '00:00:00'
                      )}
                    </p>
                    <p className="text-xs font-medium text-orange-500">
                      Check-Out
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* OTP Modal */}
          <Modal
            backdrop="blur"
            size="2xl"
            isOpen={otpPopUp}
            onOpenChange={setOtpPopUp}
            hideCloseButton
            className="w-[450px]"
          >
            <ModalContent>
              {(onClose) => (
                <ModalBody>
                  <div className="flex flex-col items-center justify-center gap-4 p-4">
                    <AppLogo size={56} />
                    <p className="text-black dark:text-white">
                      One-Time Password
                    </p>
                    <HStack>
                      <PinInput>
                        {pinValues.map((value, index) => (
                          <PinInputField
                            key={index}
                            value={value}
                            onChange={(e: any) =>
                              handlePinChange(index, e.target.value)
                            }
                            onPaste={handlePinPaste}
                            style={{
                              width: '40px',
                              height: '40px',
                              textAlign: 'center',
                              fontSize: '20px',
                              margin: '5px',
                              borderRadius: '5px',
                              border: '1px solid #ccc'
                            }}
                          />
                        ))}
                      </PinInput>
                    </HStack>
                    <p className="flex items-center justify-center text-[14px] text-black dark:text-white">
                      Have not received it yet?
                      <div
                        className="ml-2 cursor-pointer text-primary underline"
                        onClick={resendOtp}
                      >
                        {resendLoading ? (
                          <div className="flex items-center gap-2">
                            <div className="custom-loader"></div>
                            <div>Loading...</div>
                          </div>
                        ) : (
                          'Resend Code'
                        )}
                      </div>
                    </p>
                  </div>
                </ModalBody>
              )}
            </ModalContent>
          </Modal>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}
