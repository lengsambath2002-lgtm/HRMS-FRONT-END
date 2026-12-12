'use client';
import Link from 'next/link';
import {
  Button,
  ModalBody,
  ModalContent,
  ModalHeader,
  User,
  Divider,
  Input
} from '@nextui-org/react';
import ThemeToggle from '@/components/layout/ThemeToggle/theme-toggle';
import { Modal, Avatar } from '@nextui-org/react';
import { cn } from '@/lib/utils';
import Image from 'next/image';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import debounce from 'lodash.debounce';
import { HStack, PinInput, PinInputField } from '@chakra-ui/react';
import {
  authorized,
  detailUser,
  isAccountSync,
  login,
  updateNewPassword
} from '@/backend/auth/signin';
import { usePathname, useRouter } from 'next/navigation';
import { useSidebar } from '@/hooks/useSidebar';
import AppLogo, { ProductWordmark } from '@/components/brand/AppLogo';
import { useBranding } from '@/hooks/useBranding';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/app/service/Redux/store/store';
import {
  clear_session,
  get_session,
  get_userRole,
  clear_userRole
} from '@/app/service/Redux/userDataSlice';
import React, { useEffect, useState, useRef } from 'react';
import {
  Bell,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  RotateCcw,
  MapPin,
  Menu,
  Monitor,
  Moon,
  Smartphone,
  Sun,
  UserIcon
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { usePhone } from '@/lib/device';
import { usePageTitle } from '@/hooks/usePageTitle';
import { navItems } from '@/constants/data';
import { useUserSession } from '@/backend/auth/UserSession';
import LanguageSwitcher from './LanguageSwitcher';
import {
  useI18n,
  clearLocalStorageKeepPreferences
} from '@/lib/i18n/LanguageProvider';
import Approval from '@/app/(auth)/approval/page';
import toast from 'react-hot-toast';
import { getSession } from '@/backend/ihttp';
import LocationSettingsModal from '@/components/modal/LocationSettingsModal';
import { getLoggedInUserSummary } from '@/backend/login';
import { getRules } from '@/backend/rules';
import { removeAccount } from '@/backend/userManage';
import NotificationPanel from '@/components/notification/NotificationPanel';
import { MOCK_MODE } from '@/lib/mock/core';
import { resetMockData } from '@/lib/mock/db';
import { getApprover } from '@/backend/managerapproved';
import { Switch } from '@/components/ui/switch';
import { useWebPush } from '@/hooks/useWebPush';
import {
  Popover,
  PopoverTrigger,
  PopoverContent
} from '@/components/ui/popover';
import { InfoCircle } from 'iconsax-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  listPublicAppVersion,
  type ListPublicAppVersionResponse
} from '@/backend/kosignstore';
import { errorMessage as apiErrorMessage } from '@/backend/management';
/** Renders **bold** parts of a translated sentence. */
function boldText(text: string) {
  return text
    .split(/\*\*(.+?)\*\*/g)
    .map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));
}

export default function Header() {
  const router = useRouter();
  const {
    userSessionCustom,
    setUserSession,
    loading: sessionLoading
  } = useUserSession();
  // The signed-in user's company (used by the email-code and password flows below)
  const myOrgId: string | undefined =
    userSessionCustom?.use_intt_id || userSessionCustom?.useInttId;
  const { t } = useI18n();
  const { menuCount, setMobileOpen } = useSidebar();
  const showMenuButton = menuCount > 0;
  const [loadingBtn, setLoadingBtn] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [otpId, setOtpId] = useState('');
  const [otpPopUp, setOtpPopUp] = useState(false);
  const [removeAccountOtpPopUp, setRemoveAccountOtpPopUp] = useState(false);
  const [locationSettingsOpen, setLocationSettingsOpen] = useState(false);
  const [mloading, setMLoading] = useState(false);
  const [attempt, setAttempt] = useState(5);
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [password, setPassword] = useState('');
  const [pinValues, setPinValues] = useState(['', '', '', '', '', '']);
  const [removeAccountPinValues, setRemoveAccountPinValues] = useState([
    '',
    '',
    '',
    '',
    '',
    ''
  ]);
  const previousPinValuesRef = useRef(['', '', '', '', '', '']);
  const [pinInputKey, setPinInputKey] = useState(0);
  const currentInputRef = useRef(['', '', '', '', '', '']);
  const [isOtpVerifying, setIsOtpVerifying] = useState(false);
  const [isRemoveAccountVerifying, setIsRemoveAccountVerifying] =
    useState(false);
  const [isRemoveAccountLoading, setIsRemoveAccountLoading] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isRemoveAccountConfirmed, setIsRemoveAccountConfirmed] =
    useState(false);
  const [isButtonSendCodeDisable, setIsButtonSendCodeDisable] = useState(true); // Disable button initially
  const [passwordError, setPasswordError] = useState(''); // State to hold error message
  const [lastOtpSubmitted, setLastOtpSubmitted] = useState('');
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isVerificationBlocked = useRef(false);
  const isFromPaste = useRef(false);
  const [userRoles, setUserRoles] = useState<string[]>(['USER']);
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const pathname = usePathname();
  const [currentUserData, setCurrentUserData] = useState<any>(null);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [isPoliciesOpen, setIsPoliciesOpen] = useState(false);
  // the company's leave rules, loaded the first time the leave policy tip opens
  const [leaveRules, setLeaveRules] = useState<any>(null);
  useEffect(() => {
    if (!isPoliciesOpen || leaveRules) return;
    getRules()
      .then((r) => setLeaveRules(r.data?.payload?.leave ?? {}))
      .catch(() => setLeaveRules({}));
  }, [isPoliciesOpen, leaveRules]);
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);
  const [mobileAppOpen, setMobileAppOpen] = useState(false);
  const [appVersionData, setAppVersionData] = useState<
    ListPublicAppVersionResponse['data'] | null
  >(null);
  const [appVersionLoading, setAppVersionLoading] = useState(false);

  const fetchAppVersion = async () => {
    setAppVersionLoading(true);
    try {
      const res = await listPublicAppVersion({ app_id: 19, os_type: 'web' });
      if (res?.status && res?.data) setAppVersionData(res.data);
      else setAppVersionData(null);
    } catch {
      setAppVersionData(null);
      toast.error('Failed to load app versions');
    } finally {
      setAppVersionLoading(false);
    }
  };

  const openMobileAppPopup = () => {
    setMobileAppOpen(true);
    if (!appVersionData) fetchAppVersion();
  };

  // Web push notification hook
  const {
    isSubscribed,
    isSupported,
    isLoading: isPushLoading,
    subscribe,
    unsubscribe
  } = useWebPush();
  const [managers, setManagers] = useState<{ managerName: string }[]>([]);
  const reduxUserRoles = useSelector(
    (state: RootState) => state.usersLMS.userRole
  );

  // Preload profile image for faster loading
  useEffect(() => {
    if (
      currentUserData?.prfl_PHTG &&
      currentUserData.prfl_PHTG !== '/default_profile.png'
    ) {
      // Check if image is already cached
      const cachedImage = localStorage.getItem(
        `profile_image_${currentUserData.userId}`
      );
      if (cachedImage) {
        setImageLoaded(true);
        setImageError(false);
        return;
      }

      const img = new window.Image();
      img.crossOrigin = 'anonymous'; // Enable CORS for better caching
      img.onload = () => {
        setImageLoaded(true);
        setImageError(false);
        // Cache the image URL for faster loading next time
        if (currentUserData?.userId) {
          localStorage.setItem(
            `profile_image_${currentUserData.userId}`,
            currentUserData.prfl_PHTG
          );
        }
      };
      img.onerror = () => {
        setImageError(true);
        setImageLoaded(false);
      };
      img.src = currentUserData.prfl_PHTG;
    } else {
      setImageLoaded(true);
      setImageError(false);
    }
  }, [currentUserData?.prfl_PHTG, currentUserData?.userId]);

  // Check authentication status including localStorage token
  useEffect(() => {
    const checkAuth = () => {
      const hasSession = !!userSessionCustom;
      const hasToken =
        typeof window !== 'undefined' && !!localStorage.getItem('tid');
      const hasAccess =
        typeof window !== 'undefined' &&
        (!!localStorage.getItem('access') ||
          !!sessionStorage.getItem('access'));

      // Check if we're on the signin page
      const isOnSigninPage =
        typeof window !== 'undefined' && window.location.pathname === '/signin';

      // If we're on signin page, we should not be authenticated
      if (isOnSigninPage) {
        setIsAuthenticated(false);
        return;
      }

      // If we have a token but no session yet, we should still show as authenticated
      // This handles the case where the session is still loading
      const isAuth = hasSession || (hasToken && hasAccess);
      setIsAuthenticated(isAuth);
    };

    checkAuth();
    // also on page change: after signing in, the app moves from /signin to the home page
  }, [userSessionCustom, pathname]);

  // const isButtonSendCodeDisable = !password || loadingBtn;

  const otpOpen = () => {
    setOtpPopUp(true);
    // Reset pin values when opening OTP modal
    setPinValues(['', '', '', '', '', '']);
  };
  const otpCloss = () => setOtpPopUp(false);

  const removeAccountOtpOpen = () => {
    setRemoveAccountOtpPopUp(true);
    // Reset pin values when opening remove account OTP modal
    setRemoveAccountPinValues(['', '', '', '', '', '']);
    // Reset confirmation checkbox
    setIsRemoveAccountConfirmed(false);
  };
  const removeAccountOtpClose = () => {
    setRemoveAccountOtpPopUp(false);
    setIsRemoveAccountConfirmed(false);
  };
  const onOpen = () => {
    setIsDropdownOpen(false);
    // Delay modal open so dropdown can close and release focus first (avoids aria-hidden on focused element)
    requestAnimationFrame(() => setIsOpen(true));
  };
  const onClose = () => setIsOpen(false);
  const onOpenChange = (open: any) => {
    setIsOpen(open);
    if (open) setIsDropdownOpen(false);
    if (!open) {
      setPassword('');
      setPasswordError('');
      setIsPasswordVisible(false);
      setIsButtonSendCodeDisable(true);
      setIsPasswordFocused(false);
      setIsRemoveAccountConfirmed(false);
    }
  };
  const openLocationSettings = () => {
    setIsDropdownOpen(false);
    setLocationSettingsOpen(true);
  };
  const closeLocationSettings = () => setLocationSettingsOpen(false);
  const dispatch = useDispatch();

  // Check role - use Redux state if available, otherwise fall back to local state
  const hasRole = (role: string) => {
    // If still loading, return false to prevent showing admin features
    if (isLoading) {
      return false;
    }
    const currentUserRoles =
      reduxUserRoles && reduxUserRoles.length > 0 ? reduxUserRoles : userRoles;
    return currentUserRoles.includes(role);
  };

  const fetchLoggedInUserData = async () => {
    try {
      setIsLoading(true);
      const response = await getLoggedInUserSummary(userSessionCustom?.token);
      const roles = response.data.payload.roles;
      const availableChecking = response.data.payload.availableChecking;

      dispatch(get_userRole(roles));
      setUserRoles(roles);

      // Store availableChecking in localStorage for access by other components
      if (availableChecking) {
        localStorage.setItem('availableChecking', availableChecking);
      }
    } catch (error) {
      // console.error('Error fetching user summary:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    // Always fetch data on mount if we have a token
    if (userSessionCustom?.token) {
      fetchLoggedInUserData();
    } else {
      setIsLoading(false);
    }
  }, [userSessionCustom?.token]);

  // Fetch manager approvers
  useEffect(() => {
    const fetchManagers = async () => {
      if (!userSessionCustom?.token) {
        return;
      }
      try {
        const response = await getApprover();
        const payload = response.data.payload;
        if (payload?.managers) {
          const mappedManagers = payload.managers.map((manager: any) => ({
            managerName: manager.managerName || ''
          }));
          setManagers(mappedManagers);
        }
      } catch (error: any) {
        // Silently fail - managers are optional
        // console.error('Error fetching managers:', error?.message ?? error?.data?.message ?? error);
      }
    };

    fetchManagers();
  }, [userSessionCustom?.token]);
  const showToast = debounce((message) => {
    toast.error(message);
  }, 100);

  // On click log out
  const handleLogout = async () => {
    // clear session from Redux
    dispatch(clear_session());
    dispatch(clear_userRole());

    // Clear all authentication data from localStorage
    localStorage.removeItem('tid');
    localStorage.removeItem('authToken');
    localStorage.removeItem('access');
    localStorage.removeItem('isSave');

    // Clear all authentication data from sessionStorage
    sessionStorage.removeItem('access');
    sessionStorage.removeItem('tid');
    sessionStorage.removeItem('authToken');

    // Clear any cached profile images
    if (currentUserData?.userId) {
      localStorage.removeItem(`profile_image_${currentUserData.userId}`);
    }

    // clear user session
    setUserSession(null);

    // Reset local states
    setCurrentUserData(null);
    setIsAuthenticated(false);
    setImageLoaded(false);
    setImageError(false);

    // Trigger storage event to sync across tabs
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'access',
        newValue: null
      })
    );

    router.push('/signin');
  };

  // Update sendOtp to log more details
  const sendOtp = async () => {
    if (!userSessionCustom?.userId || userSessionCustom.userId.trim() === '') {
      toast.error('ID (userId) is required.');
      return;
    }

    const otpId = userSessionCustom.userId; // Get userId from session or context
    setLoadingBtn(true);

    try {
      const isSync = await isAccountSync(otpId, myOrgId);
      if (!isSync.data) {
        setLoadingBtn(false);
        showToast('Account is not synchronized');
        return;
      }

      const res = await login({ userId: otpId, useInttId: myOrgId });

      if (res.status === 200) {
        const user = await detailUser(otpId, myOrgId);
        let maskedEmail = user.data.payload.eml.replace(
          /(?<=.{4})(.*)(?=\d{2}@)/,
          (match: string) => '*'.repeat(match.length)
        );
        toast.success(
          `Your OTP-Code has been securely delivered to your inbox: ${maskedEmail}`
        );
        setOtpPopUp(true);
        setLoadingBtn(false);
      } else {
        toast.error('Internal Server Error.');
        setOtpPopUp(false);
        setLoadingBtn(false);
      }
    } catch (error) {
      setLoadingBtn(false);
      toast.error('This user is not registered yet.');
      toast.error(`OTP request error: ${apiErrorMessage(error)}`);
    }
  };

  // Handle Remove Account OTP Verification
  const handleRemoveAccountOtpVerify = async (otp: string) => {
    // Prevent duplicate API calls
    if (isRemoveAccountVerifying) {
      return;
    }
    setIsRemoveAccountVerifying(true);
    try {
      const response = await removeAccount(
        userSessionCustom.userId,
        myOrgId,
        otp
      );
      if (response) {
        toast.success(response.message);
        // Clear all data and redirect to signin
        await handleLogout();
        setRemoveAccountOtpPopUp(false);
      }
    } catch (error: any) {
      setIsRemoveAccountVerifying(false);
      toast.error(error?.data?.message);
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
    if (!userSessionCustom?.userId || userSessionCustom.userId.trim() === '') {
      toast.error('ID (userId) is required.');
      return;
    }

    const otpId = userSessionCustom.userId; // Get userId from session or context
    if (!userSessionCustom?.token) {
      toast.error('Session expired. Please log in again.');
      return;
    }

    setIsOtpVerifying(true);
    isVerificationBlocked.current = true;
    setLastOtpSubmitted(otp);
    try {
      const response = await authorized({
        userId: otpId,
        useInttId: myOrgId,
        optCode: otp
        // redirect: true
      });

      if (response.status === 200) {
        const updateResponse = await updateNewPassword(
          userSessionCustom.userId,
          myOrgId,
          password,
          userSessionCustom.token
        )
          .then((updateResponse) => {
            setOtpPopUp(false);
            setIsOpen(false);
            // Clear password-related states after successful update
            setPassword('');
            setPasswordError('');
            setIsPasswordVisible(false);
            setIsButtonSendCodeDisable(true);
            setIsOtpVerifying(false);
            router.push('/');
            toast.success('Password updated successfully', updateResponse);
          })
          .catch((error) => {
            setIsOtpVerifying(false);
            toast.error(error.response.data.message);
          });
      } else {
        setIsOtpVerifying(false);
        toast.error(response.data.message);
      }
    } catch (error: any) {
      setIsOtpVerifying(false);
      isVerificationBlocked.current = false;
      setLastOtpSubmitted(''); // Reset to allow re-submission after error
      // Don't clear storage on OTP verification failure - only show error
      // This prevents the "No authentication token found" error on subsequent attempts
      toast.error(`${error.response?.data?.message}`);

      // Clear fields only if OTP came from paste, keep fields if typed
      if (isFromPaste.current) {
        setPinValues(['', '', '', '', '', '']);
        previousPinValuesRef.current = ['', '', '', '', '', ''];
        currentInputRef.current = ['', '', '', '', '', ''];
      }
    }
  };

  // Handle Remove Account OTP Input Change
  const handleRemoveAccountPinChange = (index: number, value: string) => {
    // Don't allow input changes while OTP verification is in progress
    if (isRemoveAccountVerifying) {
      return;
    }

    // Only allow single digits or empty string
    if (value && !/^\d$/.test(value)) {
      return;
    }

    const newPinValues = [...removeAccountPinValues];
    newPinValues[index] = value;
    setRemoveAccountPinValues(newPinValues);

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
          handleRemoveAccountOtpVerify(otp);
        }, 300);
      }
    }
  };

  // Handle Remove Account paste event for PIN input
  const handleRemoveAccountPinPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    // Don't allow paste while OTP verification is in progress
    if (isRemoveAccountVerifying) {
      return;
    }
    const pastedData = e.clipboardData.getData('text').replace(/\D/g, ''); // Remove non-digits

    if (pastedData.length === 6) {
      const newPinValues = pastedData.split('');
      setRemoveAccountPinValues(newPinValues);

      // Clear any existing timeout
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
      // Set a new timeout to debounce rapid changes
      debounceTimeoutRef.current = setTimeout(() => {
        handleRemoveAccountOtpVerify(pastedData);
      }, 300);
    } else if (pastedData.length > 0) {
      // Handle partial paste
      const newPinValues = [...removeAccountPinValues];
      for (let i = 0; i < Math.min(pastedData.length, 6); i++) {
        newPinValues[i] = pastedData[i];
      }
      setRemoveAccountPinValues(newPinValues);

      // Auto-submit if all fields are filled
      if (newPinValues.every((pin) => pin !== '')) {
        setTimeout(() => {
          handleRemoveAccountOtpVerify(newPinValues.join(''));
        }, 100);
      }
    }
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

    // If user is clearing a field, reset the verification state to allow new input
    if (value === '') {
      setIsOtpVerifying(false);
      isVerificationBlocked.current = false;
    }

    // Store current values before any changes
    const currentValues = [...pinValues];
    if (value === '' && currentValues.every((pin) => pin === '')) {
      const restoredValues = [...previousPinValuesRef.current];
      restoredValues[index] = ''; // Only clear the specific field
      setPinValues(restoredValues);
      previousPinValuesRef.current = restoredValues;
      currentInputRef.current = [...restoredValues];
      return;
    }

    // Update ref with current values before making changes
    previousPinValuesRef.current = [...pinValues];
    const newPinValues = [...pinValues];
    newPinValues[index] = value;
    setPinValues(newPinValues);
    // Update the current input ref with the actual input value
    currentInputRef.current[index] = value;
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
      // Update ref to prevent clearing issues
      previousPinValuesRef.current = newPinValues;
      setPinInputKey((prev) => prev + 1);

      // Mark that this OTP came from paste
      isFromPaste.current = true;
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
      // Update ref to prevent clearing issues
      previousPinValuesRef.current = newPinValues;
      setPinInputKey((prev) => prev + 1);

      // Auto-submit if all fields are filled
      if (newPinValues.every((pin) => pin !== '')) {
        setTimeout(() => {
          handleOtpVerify(newPinValues.join(''));
        }, 100);
      }
    }
  };
  // Send OTP for remove account
  const sendRemoveAccountOtp = async (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    if (!userSessionCustom?.userId || userSessionCustom.userId.trim() === '') {
      toast.error('ID (userId) is required.');
      return;
    }

    const otpId = userSessionCustom.userId;
    setIsRemoveAccountLoading(true);

    try {
      const isSync = await isAccountSync(otpId, myOrgId);
      if (!isSync.data) {
        setIsRemoveAccountLoading(false);
        setIsDropdownOpen(false);
        showToast('Account is not synchronized');
        return;
      }

      const res = await login({ userId: otpId, useInttId: myOrgId });

      if (res.status === 200) {
        const user = await detailUser(otpId, myOrgId);
        let maskedEmail = user.data.payload.eml.replace(
          /(?<=.{4})(.*)(?=\d{2}@)/,
          (match: string) => '*'.repeat(match.length)
        );
        toast.success(
          `Your OTP-Code has been securely delivered to your inbox: ${maskedEmail}`
        );
        setRemoveAccountOtpPopUp(true);
        setIsRemoveAccountLoading(false);
        setIsDropdownOpen(false); // Close dropdown when OTP modal opens
      } else {
        toast.error('Internal Server Error.');
        setRemoveAccountOtpPopUp(false);
        setIsRemoveAccountLoading(false);
        setIsDropdownOpen(false); // Close dropdown on error
      }
    } catch (error) {
      setIsRemoveAccountLoading(false);
      setIsDropdownOpen(false); // Close dropdown on error
      toast.error('This user is not registered yet.');
      toast.error(`OTP request error: ${apiErrorMessage(error)}`);
    }
  };

  // Handle checkbox change for remove account confirmation
  const handleRemoveAccountConfirmation = (checked: boolean) => {
    setIsRemoveAccountConfirmed(checked);
  };

  // Resend OTP for remove account
  const resendRemoveAccountOtp = () => {
    const otpId = userSessionCustom?.userId;

    if (!otpId) {
      toast.error('ID (userId) is required.');
      return;
    }

    // Clear any pending timeouts
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
      debounceTimeoutRef.current = null;
    }

    // Clear OTP fields when resending
    setRemoveAccountPinValues(['', '', '', '', '', '']);
    setPinInputKey((prev) => prev + 1);
    setIsRemoveAccountVerifying(false); // Reset verification state
    setLastOtpSubmitted(''); // Reset last submitted OTP

    if (attempt > 0) {
      setMLoading(true);

      login({ userId: otpId, useInttId: myOrgId })
        .then((res) => {
          if (res.status === 200) {
            toast.success('Your OTP code is on its way. Check your messages!');
            setRemoveAccountOtpPopUp(true);
            setMLoading(false);
          } else {
            toast.error('Internal Server Error.');
            setRemoveAccountOtpPopUp(false);
            setMLoading(false);
          }
        })
        .catch((error) => {
          setRemoveAccountOtpPopUp(false);
          setMLoading(false);
          toast.error('This user is not registered yet.');
        });
    }
  };

  const resendOtp = () => {
    const otpId = userSessionCustom?.userId; // Get otpId from session or context

    if (!otpId) {
      toast.error('ID (userId) is required.');
      return;
    }
    // Clear any pending timeouts
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
      debounceTimeoutRef.current = null;
    }
    // Clear OTP fields when resending
    setPinValues(['', '', '', '', '', '']);
    previousPinValuesRef.current = ['', '', '', '', '', ''];
    setPinInputKey((prev) => prev + 1);
    setIsOtpVerifying(false); // Reset verification state
    isVerificationBlocked.current = false; // Unblock input
    isFromPaste.current = false; // Reset paste flag
    setLastOtpSubmitted(''); // Reset last submitted OTP

    if (attempt > 0) {
      setMLoading(true);

      login({ userId: otpId, useInttId: myOrgId })
        .then((res) => {
          if (res.status === 200) {
            toast.success('Your OTP code is on its way. Check your messages!');
            setOtpPopUp(true);
            setMLoading(false);
          } else {
            toast.error('Internal Server Error.');
            setOtpPopUp(false);
            setMLoading(false);
          }
        })
        .catch((error) => {
          setOtpPopUp(false);
          setMLoading(false);
          toast.error('This user is not registered yet.');
        });
    }
  };

  const togglePasswordVisibility = () => {
    setIsPasswordVisible(!isPasswordVisible);
  };

  // Password validation
  const validatePasswordConditions = (password: any) => {
    const trimmed = typeof password === 'string' ? password.trim() : '';
    if (!trimmed) {
      return '';
    }
    if (password.length < 6) {
      return 'Password must be at least 6 characters.';
    }
    if (!/[a-z]/.test(password)) {
      return 'Must include at least one lowercase letter.';
    }
    if (!/[A-Z]/.test(password)) {
      return 'Must include at least one uppercase letter.';
    }
    if (!/\d/.test(password)) {
      return 'Must include at least one number.';
    }
    if (!/[!@#$%^&*]/.test(password)) {
      return 'Must include at least one special character (!@#$%^&*).';
    }
    return ''; // No error
  };

  // Handle password change
  const handlePasswordChange = (e: any) => {
    const newPassword = e.target.value;
    setPassword(newPassword);

    // Check password conditions and enable/disable button accordingly
    const errorMessage = validatePasswordConditions(newPassword);
    setPasswordError(errorMessage); // Set error message if any

    // Disable button when password is empty or invalid
    if (!newPassword.trim() || errorMessage) {
      setIsButtonSendCodeDisable(true);
    } else {
      setIsButtonSendCodeDisable(false);
    }
  };

  // Clear local and session storage if url redirect to signin
  React.useEffect(() => {
    const checkSession = async () => {
      try {
        // Check current URL path
        const currentPath = window.location.pathname;

        // If redirecting to signin page, clear all storage
        if (currentPath === '/signin' || currentPath.includes('signin')) {
          sessionStorage.clear();
          clearLocalStorageKeepPreferences();
          return;
        }

        const session = await getSession();
        if (!session) {
          sessionStorage.clear();
          clearLocalStorageKeepPreferences();
        }
      } catch (error) {
        sessionStorage.clear();
        clearLocalStorageKeepPreferences();
      }
    };
    checkSession();
  }, [router]);

  const handleNavigation = (path: string) => {
    // Clear local storage when navigating to login or signup
    if (path === '/signin' || path.includes('signin')) {
      // Clear all storage before navigation for signin
      clearLocalStorageKeepPreferences();
      sessionStorage.clear();
      // Also clear any auth tokens specifically
      localStorage.removeItem('tid');
      localStorage.removeItem('authToken');
      // Clear Redux session
      dispatch(clear_session());
      // Clear user session
      setUserSession(null);
    } else if (path === '/signup' || path.includes('signup')) {
      clearLocalStorageKeepPreferences();
      sessionStorage.clear();
    }
    router.push(path);
  };

  // Get user data with fallback - make it reactive to session changes
  const getUserData = () => {
    if (userSessionCustom) {
      return userSessionCustom;
    }

    // Fallback to localStorage if userSessionCustom is not available
    try {
      // Always check localStorage first for cross-tab compatibility
      let serializedSession: any =
        typeof window !== 'undefined'
          ? localStorage.getItem('access') || ''
          : '';

      // If not in localStorage, check sessionStorage as fallback
      if (!serializedSession) {
        const status =
          typeof window !== 'undefined'
            ? localStorage.getItem('isSave') || ''
            : '';

        if (status === 'true') {
          serializedSession =
            typeof window !== 'undefined'
              ? localStorage.getItem('access') || ''
              : '';
        } else {
          serializedSession =
            typeof window !== 'undefined'
              ? sessionStorage.getItem('access') || ''
              : '';
        }
      }

      if (serializedSession) {
        const deserializedSession = JSON.parse(serializedSession);
        return deserializedSession;
      }
    } catch (error) {
      console.error('Error parsing session from storage:', error);
    }

    return null;
  };

  // Update user data when session changes
  useEffect(() => {
    // Get user data immediately without delay
    const userData = getUserData();
    setCurrentUserData(userData);

    // Listen for storage changes to sync user data across tabs
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'access' || e.key === 'tid' || e.key === 'isSave') {
        // If access is cleared (logout), immediately clear all states
        if (e.key === 'access' && (e.newValue === null || e.newValue === '')) {
          setCurrentUserData(null);
          setIsAuthenticated(false);
          setImageLoaded(false);
          setImageError(false);
        } else {
          const userData = getUserData();
          setCurrentUserData(userData);
        }
      }
    };

    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [userSessionCustom]);

  // Page titles shown after the CO-HR wordmark: the same (translated) name as the page's sidebar item
  const titleMap: Record<string, string> = {
    '/': 'summary',
    '/summary/attendance': 'attendance',
    '/summary/leave': 'leave',
    '/summary/overtime': 'overtime',
    '/admin/leavems': 'leavems',
    '/admin/otms': 'otms',
    '/admin/attms': 'attms',
    '/admin/devicems': 'devicems'
  };
  // keeps the company's brand colour (--brand) applied on every page
  useBranding(
    typeof window !== 'undefined' ? localStorage.getItem('tid') : null
  );
  // The top bar is the platform's (CO-HR); the signed-in company's logo and name are in the sidebar.
  const right: string | undefined = titleMap[pathname]
    ? t(`nav.${titleMap[pathname]}`).toUpperCase()
    : undefined;

  // Phones: the top bar shows the page name (from the page's own header, else its menu item).
  const phone = usePhone();
  const pageTitle = usePageTitle((s) => s.title);
  const navMatch = (navItems as { href: string; label: string }[])
    .filter((i) =>
      i.href === '/'
        ? pathname === '/'
        : pathname === i.href || pathname.startsWith(i.href + '/')
    )
    .sort((a, b) => b.href.length - a.href.length)[0];
  const phoneTitle =
    pageTitle ||
    (pathname === '/profile' || pathname.startsWith('/profile/')
      ? t('profile.title')
      : navMatch
      ? t(`nav.${navMatch.label}`)
      : '');
  const { theme, setTheme } = useTheme();

  if (sessionLoading) {
    return (
      <div className="supports-backdrop-blur:bg-background/60 fixed left-0 right-0 top-0 z-20 border-b bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <nav className="flex h-16 items-center justify-between px-4">
          <div className="hidden lg:block">
            <span className="flex items-center gap-2 text-[16px] font-semibold text-black dark:text-white">
              <div className="h-8 w-8 animate-pulse rounded-full bg-gray-300"></div>
              <div className="h-4 w-64 animate-pulse rounded bg-gray-300"></div>
            </span>
          </div>
          <div className="mr-8 flex items-center gap-2">
            <div className="h-6 w-20 animate-pulse rounded bg-gray-300"></div>
            <div className="h-6 w-40 animate-pulse rounded bg-gray-300"></div>
          </div>
        </nav>
      </div>
    );
  }

  return (
    <div className="supports-backdrop-blur:bg-background/60 fixed left-0 right-0 top-0 z-20 border-b bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur">
      <nav className="flex h-16 items-center justify-between px-4">
        <div className="hidden lg:block">
          <span className="flex items-center gap-3 text-[15px] font-semibold text-gray-500 dark:text-gray-300">
            <ProductWordmark size={32} />
            {right && (
              <span className="h-5 w-px bg-gray-200 dark:bg-gray-700" />
            )}
            {right}
            {pathname === '/' && (
              <Popover open={isPoliciesOpen} onOpenChange={setIsPoliciesOpen}>
                <PopoverTrigger asChild>
                  <h2
                    className="cursor-pointer text-center text-2xl font-bold sm:text-3xl"
                    onMouseEnter={() => setIsPoliciesOpen(true)}
                    onMouseLeave={() => setIsPoliciesOpen(false)}
                  >
                    <span className="gradient-text mr-2">
                      <span className="flex items-center gap-2 text-[#596AF4] dark:text-white">
                        <InfoCircle
                          variant="Outline"
                          size="20"
                          className="text-gray-400 transition-colors hover:text-[#596AF4]"
                        />
                      </span>
                    </span>
                  </h2>
                </PopoverTrigger>
                <PopoverContent
                  className="w-100 rounded-lg p-0 dark:bg-background"
                  side="bottom"
                  align="start"
                  sideOffset={8}
                  onMouseEnter={() => setIsPoliciesOpen(true)}
                  onMouseLeave={() => setIsPoliciesOpen(false)}
                >
                  <div className="max-w-sm p-4">
                    <h3 className="mb-3 text-base font-semibold text-black dark:text-white">
                      {t('leaveTip.title')}
                    </h3>
                    <ul className="list-disc space-y-2 pl-5 text-sm">
                      <li>{boldText(t('leaveTip.annual'))}</li>
                      <li>{boldText(t('leaveTip.special'))}</li>
                      {leaveRules?.specialMaxDays != null && (
                        <li>
                          {t('leaveTip.specialMax', {
                            n: String(leaveRules.specialMaxDays)
                          })}
                        </li>
                      )}
                      {leaveRules?.sickMinDays != null && (
                        <li>
                          {t('leaveTip.sickMin', {
                            n: String(leaveRules.sickMinDays)
                          })}
                        </li>
                      )}
                    </ul>
                    <Link
                      href="/policies"
                      className="mt-3 inline-block text-sm font-medium text-[#596AF4] hover:underline"
                    >
                      {t('leaveTip.more')} →
                    </Link>
                  </div>
                </PopoverContent>
              </Popover>
            )}
          </span>
        </div>
        {/* Phones: the page name in place of the menu button and logo */}
        {isAuthenticated && phone ? (
          <h1 className="min-w-0 flex-1 truncate pr-3 text-lg font-bold text-gray-900 dark:text-white">
            {phoneTitle}
          </h1>
        ) : (
          /* Small screens: the sidebar is hidden, so the menu opens from here */
          <div className="flex items-center gap-2 lg:!hidden">
            {isAuthenticated && showMenuButton && (
              <button
                type="button"
                aria-label={t('nav.openMenu')}
                onClick={() => setMobileOpen(true)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800 md:!hidden"
              >
                <Menu size={22} />
              </button>
            )}
            <ProductWordmark size={28} markOnlyOnPhone />
          </div>
        )}

        <div className="flex items-center gap-2 sm:mr-8">
          {isAuthenticated ? (
            <>
              {/* Mobile App Download (phones: in the profile menu) */}
              {!phone && (
                <button
                  type="button"
                  onClick={openMobileAppPopup}
                  aria-label={t('common.mobileApp')}
                  className="flex items-center gap-2 rounded-full border border-gray-200 bg-white px-2.5 py-2 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 sm:px-4"
                >
                  <Smartphone className="h-4 w-4" />
                  <span className="hidden sm:inline">
                    {t('common.mobileApp')}
                  </span>
                </button>
              )}
              {!phone && <LanguageSwitcher />}
              {!phone && (
                <div className="hidden h-6 w-px bg-gray-200 dark:bg-gray-700 sm:block" />
              )}
              {/* Notification Panel */}
              <NotificationPanel />

              {/* Profile Dropdown */}
              <DropdownMenu
                open={isDropdownOpen}
                onOpenChange={setIsDropdownOpen}
              >
                <DropdownMenuTrigger asChild>
                  <User
                    as="button"
                    avatarProps={{
                      isBordered: false,
                      className: 'flex-shrink-0',
                      src:
                        imageError || !currentUserData?.prfl_PHTG
                          ? '/default_profile.png'
                          : currentUserData.prfl_PHTG,
                      showFallback: !imageLoaded || imageError,
                      fallback:
                        currentUserData?.flnm?.charAt(0)?.toUpperCase() || 'U'
                    }}
                    classNames={{
                      base: 'max-w-[180px]',
                      name: 'truncate block w-full',
                      // phones: the photo only, so the top bar fits
                      wrapper: 'hidden min-w-0 flex-1 sm:inline-flex'
                    }}
                    name={currentUserData?.flnm || 'User'}
                    description={
                      reduxUserRoles && reduxUserRoles.length > 0
                        ? (reduxUserRoles.includes('HR_ADMIN')
                            ? 'HR'
                            : reduxUserRoles[0]
                          )?.split('_')[0] || 'USER'
                        : 'USER'
                    }
                  />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64 p-1.5">
                  {/* Who is signed in */}
                  <DropdownMenuLabel className="flex items-center gap-3 px-2 py-2 font-normal">
                    <Avatar
                      size="sm"
                      className="flex-shrink-0"
                      src={
                        imageError || !currentUserData?.prfl_PHTG
                          ? '/default_profile.png'
                          : currentUserData.prfl_PHTG
                      }
                      showFallback={!imageLoaded || imageError}
                      name={
                        currentUserData?.flnm?.charAt(0)?.toUpperCase() || 'U'
                      }
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                        {currentUserData?.flnm || 'User'}
                      </p>
                      {currentUserData?.eml && (
                        <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                          {currentUserData.eml}
                        </p>
                      )}
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      className="cursor-pointer gap-2.5 px-2 py-2"
                      onClick={() => router.push('/profile')}
                    >
                      <UserIcon className="h-4 w-4 text-gray-500 dark:text-gray-400" />
                      <span className="dark:text-white">
                        {t('profile.title')}
                      </span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="cursor-pointer gap-2.5 px-2 py-2"
                      onClick={onOpen}
                    >
                      <Bell className="h-4 w-4 text-gray-500 dark:text-gray-400" />
                      <span className="dark:text-white">
                        {t('profile.accountMenu')}
                      </span>
                    </DropdownMenuItem>
                    {hasRole('HR_ADMIN') && (
                      <DropdownMenuItem
                        className="cursor-pointer gap-2.5 px-2 py-2"
                        onClick={openLocationSettings}
                      >
                        <MapPin className="h-4 w-4 text-gray-500 dark:text-gray-400" />
                        <span className="dark:text-white">
                          {t('profile.companyLocation')}
                        </span>
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuGroup>
                  {phone && (
                    <>
                      <DropdownMenuSeparator />
                      {/* the menu button is gone from the phone top bar; the full menu opens from here */}
                      {showMenuButton && (
                        <DropdownMenuItem
                          className="cursor-pointer gap-2.5 px-2 py-2"
                          onClick={() => setMobileOpen(true)}
                        >
                          <Menu className="h-4 w-4 text-gray-500 dark:text-gray-400" />
                          <span className="dark:text-white">
                            {t('nav.allMenus')}
                          </span>
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem
                        className="cursor-pointer gap-2.5 px-2 py-2"
                        onClick={openMobileAppPopup}
                      >
                        <Smartphone className="h-4 w-4 text-gray-500 dark:text-gray-400" />
                        <span className="dark:text-white">
                          {t('common.mobileApp')}
                        </span>
                      </DropdownMenuItem>
                      {/* Language and theme: segmented choices, the menu stays open */}
                      <div className="flex items-center justify-between gap-3 px-2 py-2">
                        <span className="text-sm text-gray-700 dark:text-gray-200">
                          {t('common.language')}
                        </span>
                        <LanguageSwitcher />
                      </div>
                      <div className="flex items-center justify-between gap-3 px-2 py-2">
                        <span className="text-sm text-gray-700 dark:text-gray-200">
                          {t('common.theme')}
                        </span>
                        <div
                          role="radiogroup"
                          aria-label={t('common.theme')}
                          className="flex items-center rounded-full border border-gray-200 bg-white p-0.5 shadow-sm dark:border-gray-700 dark:bg-gray-800"
                        >
                          {(
                            [
                              ['light', Sun, t('common.themeLight')],
                              ['dark', Moon, t('common.themeDark')],
                              ['system', Monitor, t('common.themeSystem')]
                            ] as const
                          ).map(([value, Icon, label]) => {
                            const active = (theme || 'system') === value;
                            return (
                              <button
                                key={value}
                                type="button"
                                role="radio"
                                aria-checked={active}
                                aria-label={label}
                                title={label}
                                onClick={() => setTheme(value)}
                                className={cn(
                                  'flex h-8 w-9 items-center justify-center rounded-full transition-colors',
                                  active
                                    ? 'bg-[#4F46E5] text-white'
                                    : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'
                                )}
                              >
                                <Icon className="h-4 w-4" />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}
                  {MOCK_MODE && (
                    <DropdownMenuItem
                      className="cursor-pointer gap-2 py-2"
                      onClick={() => {
                        // demo only: back to the sample data, then sign in again
                        resetMockData();
                        toast.success(t('demo.resetDone'));
                        handleLogout();
                      }}
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>{t('demo.reset')}</span>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="cursor-pointer gap-2.5 px-2 py-2 text-red-600 focus:bg-red-50 focus:text-red-700 dark:text-red-400 dark:focus:bg-red-950/40 dark:focus:text-red-300"
                    onClick={handleLogout}
                  >
                    <LogOut className="h-4 w-4" />
                    <span>{t('profile.logOut')}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
                {/* <div className='flex items-center gap-2'> */}
                {!phone && (
                  <div className="flex flex-col items-center justify-center">
                    <ThemeToggle />
                  </div>
                )}
                {/* </div> */}
              </DropdownMenu>
            </>
          ) : (
            // If no session, show Mobile App, Sign In and Sign Up buttons
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openMobileAppPopup}
                aria-label={t('common.mobileApp')}
                className="flex items-center gap-2 rounded-full border border-gray-200 bg-white px-2.5 py-2 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700 sm:px-4"
              >
                <Smartphone className="h-4 w-4" />
                <span className="hidden sm:inline">
                  {t('common.mobileApp')}
                </span>
              </button>
              <LanguageSwitcher />
            </div>
          )}
          {/* <ThemeToggle /> */}
        </div>
      </nav>
      <>
        <Modal
          isOpen={isOpen}
          onOpenChange={onOpenChange}
          backdrop="blur"
          classNames={{
            backdrop:
              'z-50 bg-overlay/50 backdrop-opacity-disabled w-screen h-screen fixed inset-0 !backdrop-blur-0',
            wrapper: '!overflow-x-visible'
          }}
        >
          <ModalContent className="flex max-h-[90vh] flex-col">
            {(onClose) => (
              <>
                <ModalHeader className="flex flex-shrink-0 flex-col items-center leading-[24px]">
                  <Avatar
                    src={currentUserData?.prfl_PHTG}
                    className="h-24 w-24"
                    alt="User Image"
                  />
                  <h3 className="mt-4 text-[16px] font-normal text-[#000000] dark:text-white">
                    {currentUserData?.flnm}
                  </h3>
                  <p className="text-[14px] font-normal text-[#666666]">
                    {currentUserData?.jbcl_NM}
                  </p>
                </ModalHeader>
                <ModalBody className="custom-scroll min-h-0 flex-1 gap-0 overflow-y-auto px-6">
                  <Divider className="my-2" />
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[14px] font-normal text-[#666666]">
                        Department
                      </span>
                      <span className="text-[14px] font-normal text-[#000000] dark:text-white">
                        {currentUserData?.dvsn_NM}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[14px] font-normal text-[#666666]">
                        Email Address
                      </span>
                      <span className="text-[14px] font-normal text-[#000000] dark:text-white">
                        {currentUserData?.eml}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[14px] font-normal text-[#666666]">
                        Phone Number
                      </span>
                      <span className="text-[14px] font-normal text-[#000000] dark:text-white">
                        {currentUserData?.clph_NO}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[14px] font-normal text-[#666666]">
                        Manager 1
                      </span>
                      <span className="text-[14px] font-normal text-[#000000] dark:text-white">
                        {managers[0]?.managerName || '-'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[14px] font-normal text-[#666666]">
                        Manager 2
                      </span>
                      <span className="text-[14px] font-normal text-[#000000] dark:text-white">
                        {managers[1]?.managerName || '-'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[14px] font-normal text-[#666666]">
                        Push Notifications
                      </span>
                      <div className="flex items-center gap-2">
                        {!isSupported ? (
                          <span className="text-[12px] text-[#999999] dark:text-gray-400">
                            Not supported
                          </span>
                        ) : (
                          <Switch
                            color="success"
                            checked={isSubscribed}
                            onCheckedChange={async (checked) => {
                              try {
                                if (checked) {
                                  await subscribe();
                                  toast.success(
                                    'Web push subscription registered successfully.'
                                  );
                                } else {
                                  await unsubscribe();
                                  toast.success(
                                    'Web push subscription unregistered successfully.'
                                  );
                                }
                              } catch (error: any) {
                                toast.error(
                                  error?.message ||
                                    'Failed to update push notifications'
                                );
                              }
                            }}
                            disabled={isPushLoading}
                          />
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Divider className="my-2" />
                      <span className="text-[14px] font-normal text-[#000000] dark:text-white">
                        Set New Password
                      </span>
                      <div className="flex gap-2">
                        <div className="relative mt-2 w-full">
                          <div className="relative">
                            <Input
                              size="md"
                              type={isPasswordVisible ? 'password' : 'text'}
                              fullWidth
                              required
                              classNames={{
                                inputWrapper: `!bg-danger-0 data-[hover=true]:!bg-danger-0 group-data-[focus=true]:!bg-danger-0 rounded-lg border dark:bg-background dark:border
                                  `,
                                input: '!text-black dark:!text-white'
                              }}
                              value={password}
                              placeholder={
                                password || isPasswordFocused ? '' : 'Password'
                              }
                              onFocus={() => setIsPasswordFocused(true)}
                              onBlur={() => {
                                setIsPasswordFocused(false);
                                const err =
                                  validatePasswordConditions(password);
                                setPasswordError(err);
                              }}
                              onChange={handlePasswordChange}
                              isInvalid={!!passwordError}
                            />
                            <div
                              className="absolute inset-y-0 right-0 flex cursor-pointer items-center pr-3"
                              onClick={togglePasswordVisibility}
                            >
                              {!isPasswordVisible ? (
                                <EyeOff className="h-5 w-5 text-gray-500" />
                              ) : (
                                <Eye className="h-5 w-5 text-gray-500" />
                              )}
                            </div>
                          </div>
                        </div>
                        <Button
                          size="md"
                          color="primary"
                          className={`mt-2 h-10 rounded-lg transition-colors duration-300 
                          ${
                            isButtonSendCodeDisable
                              ? 'cursor-not-allowed bg-gray-300 text-gray-500 dark:border dark:bg-background'
                              : 'bg-blue-500 text-white hover:bg-blue-600'
                          }`}
                          disabled={isButtonSendCodeDisable}
                          onClick={sendOtp}
                        >
                          {loadingBtn ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            'Verify'
                          )}
                        </Button>
                      </div>
                      {
                        <p className="text-[12px] text-[#f31260]" role="alert">
                          {passwordError}
                        </p>
                      }
                    </div>
                    {/* Remove Account Section */}
                    <div className="space-y-4 pb-2">
                      <Divider className="my-2" />
                      <div className="space-y-4">
                        <div className="flex items-center space-x-3">
                          <input
                            type="checkbox"
                            id="removeAccountConfirm"
                            checked={isRemoveAccountConfirmed}
                            onChange={(e) =>
                              handleRemoveAccountConfirmation(e.target.checked)
                            }
                            className="h-4 w-4 rounded border-gray-300 text-red-500 focus:ring-2 focus:ring-red-500"
                          />
                          <label
                            htmlFor="removeAccountConfirm"
                            className="cursor-pointer text-sm font-medium text-[#000000] dark:text-white"
                          >
                            I confirm to delete my account
                          </label>
                        </div>
                        <div className="flex justify-center">
                          <Button
                            size="md"
                            color="danger"
                            className="h-[40px] w-full rounded-lg bg-black text-white hover:bg-gray-800 disabled:bg-gray-300 disabled:text-gray-500 dark:border dark:bg-background"
                            onClick={sendRemoveAccountOtp}
                            disabled={
                              isRemoveAccountLoading ||
                              !isRemoveAccountConfirmed
                            }
                          >
                            {isRemoveAccountLoading ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              'Delete Account'
                            )}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </ModalBody>
              </>
            )}
          </ModalContent>
        </Modal>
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
              <>
                <ModalBody>
                  <div className="flex flex-col items-center justify-center gap-4 p-4">
                    <AppLogo size={56} />
                    <p className="text-black dark:text-white">{`One-Time Password`}</p>
                    <HStack>
                      <PinInput key={pinInputKey}>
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
                      {attempt <= 0 ? (
                        <div
                          className="ml-2 cursor-pointer text-primary underline"
                          onClick={resendOtp}
                        >
                          Resend Code
                        </div>
                      ) : (
                        <span
                          onClick={resendOtp}
                          className="ml-2 cursor-pointer text-primary underline"
                        >
                          {mloading ? (
                            <div className="flex items-center gap-2">
                              <div className="custom-loader"></div>
                              <div>Loading...</div>
                            </div>
                          ) : (
                            'Resend Code'
                          )}
                        </span>
                      )}
                    </p>
                  </div>
                </ModalBody>
              </>
            )}
          </ModalContent>
        </Modal>

        {/* Remove Account OTP Modal */}
        <Modal
          backdrop="blur"
          size="2xl"
          isOpen={removeAccountOtpPopUp}
          onOpenChange={setRemoveAccountOtpPopUp}
          hideCloseButton
          className="w-[450px]"
        >
          <ModalContent>
            {(onClose) => (
              <>
                <ModalBody>
                  <div className="flex flex-col items-center justify-center gap-4 p-4">
                    <AppLogo size={56} />
                    <p className="text-black dark:text-white">{`Remove Account - One-Time Password`}</p>
                    <HStack>
                      <PinInput key={pinInputKey}>
                        {removeAccountPinValues.map((value, index) => (
                          <PinInputField
                            key={index}
                            value={value}
                            onChange={(e: any) =>
                              handleRemoveAccountPinChange(
                                index,
                                e.target.value
                              )
                            }
                            onPaste={handleRemoveAccountPinPaste}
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
                      {attempt <= 0 ? (
                        <div
                          className="ml-2 cursor-pointer text-primary underline"
                          onClick={resendRemoveAccountOtp}
                        >
                          Resend Code
                        </div>
                      ) : (
                        <span
                          onClick={resendRemoveAccountOtp}
                          className="ml-2 cursor-pointer text-primary underline"
                        >
                          {mloading ? (
                            <div className="flex items-center gap-2">
                              <div className="custom-loader"></div>
                              <div>Loading...</div>
                            </div>
                          ) : (
                            'Resend Code'
                          )}
                        </span>
                      )}
                    </p>
                  </div>
                </ModalBody>
              </>
            )}
          </ModalContent>
        </Modal>

        {/* Mobile App Download Dialog */}
        <Dialog open={mobileAppOpen} onOpenChange={setMobileAppOpen}>
          <DialogContent className="max-w-md border bg-white p-0 dark:bg-gray-900">
            <DialogHeader className="border-b border-gray-200 px-6 py-4 dark:border-gray-700">
              <DialogTitle className="text-left text-lg font-semibold tracking-tight text-gray-900 dark:text-white">
                Download Now
              </DialogTitle>
            </DialogHeader>
            <div className="px-6 pb-6 pt-1">
              {appVersionLoading ? (
                <div className="flex min-h-[280px] items-center justify-center">
                  <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
                </div>
              ) : appVersionData ? (
                <Tabs defaultValue="aos" className="w-full">
                  <TabsList className="mb-4 grid h-10 w-full grid-cols-2 rounded-lg border border-gray-200 bg-gray-100/80 px-1 dark:border-gray-700 dark:bg-gray-800/50">
                    <TabsTrigger
                      value="aos"
                      className="rounded-md px-4 py-1 text-sm font-medium transition-all data-[state=active]:bg-white data-[state=active]:font-semibold data-[state=active]:text-green-700 data-[state=active]:shadow-sm dark:data-[state=active]:bg-gray-800 dark:data-[state=active]:text-green-400"
                    >
                      <span className="flex items-center gap-2">
                        <svg
                          className="h-4 w-4"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                        >
                          <path d="M6 18c0 .55.45 1 1 1h1v3.5c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5V19h2v3.5c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5V19h1c.55 0 1-.45 1-1V8H6v10zM3.5 8C2.67 8 2 8.67 2 9.5v7c0 .83.67 1.5 1.5 1.5S5 17.33 5 16.5v-7C5 8.67 4.33 8 3.5 8zm17 0c-.83 0-1.5.67-1.5 1.5v7c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5v-7c0-.83-.67-1.5-1.5-1.5zm-4.5-5.5c0 1.38-1.12 2.5-2.5 2.5S11 3.88 11 2.5 12.12 0 13.5 0 16 1.12 16 2.5z" />
                        </svg>
                        Android
                      </span>
                    </TabsTrigger>
                    <TabsTrigger
                      value="ios"
                      className="rounded-md px-4 py-1 text-sm font-medium transition-all data-[state=active]:bg-white data-[state=active]:font-semibold data-[state=active]:text-gray-900 data-[state=active]:shadow-sm dark:data-[state=active]:bg-gray-800 dark:data-[state=active]:text-white"
                    >
                      <span className="flex items-center gap-2">
                        <svg
                          className="h-4 w-4"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                        >
                          <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
                        </svg>
                        iOS
                      </span>
                    </TabsTrigger>
                  </TabsList>
                  <TabsContent value="aos" className="mt-0">
                    {(() => {
                      const playStoreUrl =
                        process.env.NEXT_PUBLIC_PLAY_STORE_URL || '';
                      const systemEnv = process.env.SYSTEM_ENV;

                      let link = playStoreUrl;

                      // SYSTEM_ENV = 0 → use first dev build from kosignstore response
                      if (systemEnv === '0' && appVersionData?.aos?.length) {
                        const firstWithDev = appVersionData.aos.find(
                          (item) => item.develop?.file_path
                        );
                        const target =
                          firstWithDev ?? appVersionData.aos[0] ?? null;

                        if (target) {
                          link =
                            target.develop?.file_path ??
                            target.real?.file_path ??
                            playStoreUrl;
                        }
                      }

                      const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                        link
                      )}`;

                      return (
                        <div className="flex flex-col items-center rounded-xl border border-gray-200 bg-green-50/50 py-6 dark:border-gray-700 dark:bg-green-950/20">
                          {/* eslint-disable-next-line @next/next/no-img-element -- external QR API URL */}
                          <img
                            src={qrUrl}
                            alt="Android QR Code"
                            className="mb-4 h-[180px] w-[180px] rounded-lg border border-gray-200 bg-white shadow-sm"
                          />
                          <a
                            href={link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex w-full max-w-[240px] items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-green-500 to-green-600 px-4 py-3 text-sm font-semibold text-white shadow transition hover:from-green-600 hover:to-green-700"
                          >
                            <svg
                              className="h-5 w-5"
                              viewBox="0 0 24 24"
                              fill="currentColor"
                            >
                              <path d="M6 18c0 .55.45 1 1 1h1v3.5c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5V19h2v3.5c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5V19h1c.55 0 1-.45 1-1V8H6v10zM3.5 8C2.67 8 2 8.67 2 9.5v7c0 .83.67 1.5 1.5 1.5S5 17.33 5 16.5v-7C5 8.67 4.33 8 3.5 8zm17 0c-.83 0-1.5.67-1.5 1.5v7c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5v-7c0-.83-.67-1.5-1.5-1.5zm-4.5-5.5c0 1.38-1.12 2.5-2.5 2.5S11 3.88 11 2.5 12.12 0 13.5 0 16 1.12 16 2.5z" />
                            </svg>
                            AOS
                          </a>
                        </div>
                      );
                    })()}
                  </TabsContent>
                  <TabsContent value="ios" className="mt-0">
                    {(() => {
                      const systemEnv = process.env.SYSTEM_ENV;

                      // SYSTEM_ENV = 1 → always use App Store link
                      if (systemEnv === '1') {
                        const appStoreUrl =
                          'https://apps.apple.com/us/app/wehr-mobile/id6753329018';
                        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                          appStoreUrl
                        )}`;

                        return (
                          <div className="flex flex-col items-center rounded-xl border border-gray-200 bg-gray-50/80 py-6 dark:border-gray-700 dark:bg-gray-800/50">
                            {/* eslint-disable-next-line @next/next/no-img-element -- external QR API URL */}
                            <img
                              src={qrUrl}
                              alt="iOS App Store QR Code"
                              className="mb-4 h-[180px] w-[180px] rounded-lg border border-gray-200 bg-white shadow-sm"
                            />
                            <a
                              href={appStoreUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex w-full max-w-[240px] items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-gray-700 to-gray-900 px-4 py-3 text-sm font-semibold text-white shadow transition hover:from-gray-800 hover:to-gray-950 dark:from-gray-600 dark:to-gray-800"
                            >
                              <svg
                                className="h-5 w-5"
                                viewBox="0 0 24 24"
                                fill="currentColor"
                              >
                                <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
                              </svg>
                              iOS
                            </a>
                          </div>
                        );
                      }

                      // SYSTEM_ENV = 0 → use first dev build from kosignstore response
                      const firstIos = appVersionData.ios?.[0];
                      if (!firstIos) {
                        return (
                          <p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                            No iOS version available.
                          </p>
                        );
                      }

                      const link =
                        firstIos.develop?.file_path ?? firstIos.real?.file_path;

                      if (!link) {
                        return (
                          <p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                            No iOS version available.
                          </p>
                        );
                      }

                      const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                        link
                      )}`;

                      return (
                        <div className="flex flex-col items-center rounded-xl border border-gray-200 bg-gray-50/80 py-6 dark:border-gray-700 dark:bg-gray-800/50">
                          {/* eslint-disable-next-line @next/next/no-img-element -- external QR API URL */}
                          <img
                            src={qrUrl}
                            alt="iOS QR Code"
                            className="mb-4 h-[180px] w-[180px] rounded-lg border border-gray-200 bg-white shadow-sm"
                          />
                          <a
                            href={link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex w-full max-w-[240px] items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-gray-700 to-gray-900 px-4 py-3 text-sm font-semibold text-white shadow transition hover:from-gray-800 hover:to-gray-950 dark:from-gray-600 dark:to-gray-800"
                          >
                            <svg
                              className="h-5 w-5"
                              viewBox="0 0 24 24"
                              fill="currentColor"
                            >
                              <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
                            </svg>
                            iOS
                          </a>
                        </div>
                      );
                    })()}
                  </TabsContent>
                </Tabs>
              ) : (
                <p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                  No app versions available.
                </p>
              )}
            </div>
          </DialogContent>
        </Dialog>

        {/* Location Settings Modal */}
        <LocationSettingsModal
          isOpen={locationSettingsOpen}
          onOpenChange={setLocationSettingsOpen}
          token={userSessionCustom?.token}
        />
      </>
    </div>
  );
}
