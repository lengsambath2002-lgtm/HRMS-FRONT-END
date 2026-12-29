'use client';
import { SESSION_UPDATED } from '@/lib/sessionUpdate';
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
import {
  authorized,
  isAccountSync,
  login,
  updateNewPassword
} from '@/features/auth/api/signin';
import { usePathname, useRouter } from 'next/navigation';
import { useSidebar } from '@/hooks/useSidebar';
import { ProductWordmark } from '@/components/brand/AppLogo';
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
  LogOut,
  RotateCcw,
  MapPin,
  Menu,
  UserIcon,
  ShieldCheck
} from 'lucide-react';
import AuthenticatorDialog from '@/features/auth/components/AuthenticatorDialog';
import { useInApp, usePhone } from '@/lib/device';
import { useAccountMenu } from '@/features/profile/hooks/useAccountMenu';
import MobileAppDialog from '@/components/layout/MobileAppDialog';
import { useTabTitle } from '@/hooks/useTabTitle';
import { usePageTitle } from '@/hooks/usePageTitle';
import { navItems } from '@/constants/data';
import { useUserSession } from '@/features/auth/api/UserSession';
import LanguageSwitcher from './LanguageSwitcher';
import {
  useI18n,
  clearLocalStorageKeepPreferences
} from '@/lib/i18n/LanguageProvider';
import Approval from '@/app/(auth)/approval/page';
import toast from 'react-hot-toast';
import { getSession } from '@/lib/api/ihttp';
import { getLoggedInUserSummary } from '@/features/auth/api/login';
import { getRules } from '@/features/policies/api/rules';
import { removeAccount } from '@/features/employees/api/userManage';
import NotificationPanel from '@/features/notifications/components/NotificationPanel';
import AccountOtpDialog from '@/components/layout/account/AccountOtpDialog';
import { Spinner } from '@/components/ui/skeletons';
import { usePageBack } from '@/components/layout/pageBack';
import { ArrowLeft } from 'iconsax-react';
import { MOCK_MODE } from '@/lib/mock/core';
import { resetMockData } from '@/lib/mock/db';
import { getApprover } from '@/features/requests/api/managerapproved';
import { Switch } from '@/components/ui/switch';
import { useWebPush } from '@/features/notifications/hooks/useWebPush';
import {
  Popover,
  PopoverTrigger,
  PopoverContent
} from '@/components/ui/popover';
import { InfoCircle } from 'iconsax-react';
import { errorMessage as apiErrorMessage } from '@/features/employees/api/management';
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
  const [, setPinInputKey] = useState(0);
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
  const [twoFaOpen, setTwoFaOpen] = useState(false);
  const closeTwoFa = React.useCallback(() => setTwoFaOpen(false), []);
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
  const openMobileAppPopup = () => setMobileAppOpen(true);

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
  // Check-in locations (several, each with its own range and QR code) are set up in Settings.
  // The old single company location dialog edited a field check-in no longer reads.
  const openLocationSettings = () => {
    setIsDropdownOpen(false);
    router.push('/admin/snp?tab=attendance&sub=methods');
  };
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
      toast.error(t('ui.acct.idRequired'));
      return;
    }

    const otpId = userSessionCustom.userId; // Get userId from session or context
    setLoadingBtn(true);

    try {
      const isSync = await isAccountSync(otpId, myOrgId);
      if (!isSync.data) {
        setLoadingBtn(false);
        showToast(t('ui.acct.notSynced'));
        return;
      }

      const res = await login({ userId: otpId, useInttId: myOrgId });

      if (res.status === 200) {
        // the code reply already carries the masked email
        const maskedEmail = res.data?.payload?.eml || '';
        toast.success(
          maskedEmail
            ? t('signin.otpSentTo', { email: maskedEmail })
            : t('signin.otpSent')
        );
        setOtpPopUp(true);
        setLoadingBtn(false);
      } else {
        toast.error(t('ui.acct.serverError'));
        setOtpPopUp(false);
        setLoadingBtn(false);
      }
    } catch (error) {
      setLoadingBtn(false);
      toast.error(t('ui.acct.notRegistered'));
      toast.error(
        t('ui.acct.otpRequestError', { msg: apiErrorMessage(error) })
      );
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
      toast.error(t('ui.acct.idRequired'));
      return;
    }

    const otpId = userSessionCustom.userId; // Get userId from session or context
    if (!userSessionCustom?.token) {
      toast.error(t('ui.acct.sessionExpired'));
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
            toast.success(t('ui.acct.passwordUpdated'));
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

  // One OTP field (AccountOtpDialog): the code as a string, kept in the same 6-slot state, and
  // verified the same way as before once all 6 digits are there.
  const handleOtpCode = (code: string) => {
    const deleting = code.length < pinValues.join('').length;
    if (deleting) {
      setIsOtpVerifying(false);
      isVerificationBlocked.current = false;
    } else if (isOtpVerifying || isVerificationBlocked.current) {
      return;
    }
    const next = Array.from({ length: 6 }, (_, i) => code[i] ?? '');
    setPinValues(next);
    previousPinValuesRef.current = next;
    currentInputRef.current = [...next];
    isFromPaste.current = false;
    if (/^\d{6}$/.test(code)) {
      if (debounceTimeoutRef.current) clearTimeout(debounceTimeoutRef.current);
      debounceTimeoutRef.current = setTimeout(() => handleOtpVerify(code), 300);
    }
  };
  const handleRemoveAccountOtpCode = (code: string) => {
    if (isRemoveAccountVerifying) return;
    const next = Array.from({ length: 6 }, (_, i) => code[i] ?? '');
    setRemoveAccountPinValues(next);
    if (/^\d{6}$/.test(code)) {
      if (debounceTimeoutRef.current) clearTimeout(debounceTimeoutRef.current);
      debounceTimeoutRef.current = setTimeout(
        () => handleRemoveAccountOtpVerify(code),
        300
      );
    }
  };

  // Send OTP for remove account
  const sendRemoveAccountOtp = async (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    if (!userSessionCustom?.userId || userSessionCustom.userId.trim() === '') {
      toast.error(t('ui.acct.idRequired'));
      return;
    }

    const otpId = userSessionCustom.userId;
    setIsRemoveAccountLoading(true);

    try {
      const isSync = await isAccountSync(otpId, myOrgId);
      if (!isSync.data) {
        setIsRemoveAccountLoading(false);
        setIsDropdownOpen(false);
        showToast(t('ui.acct.notSynced'));
        return;
      }

      const res = await login({ userId: otpId, useInttId: myOrgId });

      if (res.status === 200) {
        // the code reply already carries the masked email
        const maskedEmail = res.data?.payload?.eml || '';
        toast.success(
          maskedEmail
            ? t('signin.otpSentTo', { email: maskedEmail })
            : t('signin.otpSent')
        );
        setRemoveAccountOtpPopUp(true);
        setIsRemoveAccountLoading(false);
        setIsDropdownOpen(false); // Close dropdown when OTP modal opens
      } else {
        toast.error(t('ui.acct.serverError'));
        setRemoveAccountOtpPopUp(false);
        setIsRemoveAccountLoading(false);
        setIsDropdownOpen(false); // Close dropdown on error
      }
    } catch (error) {
      setIsRemoveAccountLoading(false);
      setIsDropdownOpen(false); // Close dropdown on error
      toast.error(t('ui.acct.notRegistered'));
      toast.error(
        t('ui.acct.otpRequestError', { msg: apiErrorMessage(error) })
      );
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
      toast.error(t('ui.acct.idRequired'));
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
            toast.success(t('ui.acct.otpResent'));
            setRemoveAccountOtpPopUp(true);
            setMLoading(false);
          } else {
            toast.error(t('ui.acct.serverError'));
            setRemoveAccountOtpPopUp(false);
            setMLoading(false);
          }
        })
        .catch((error) => {
          setRemoveAccountOtpPopUp(false);
          setMLoading(false);
          toast.error(t('ui.acct.notRegistered'));
        });
    }
  };

  const resendOtp = () => {
    const otpId = userSessionCustom?.userId; // Get otpId from session or context

    if (!otpId) {
      toast.error(t('ui.acct.idRequired'));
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
            toast.success(t('ui.acct.otpResent'));
            setOtpPopUp(true);
            setMLoading(false);
          } else {
            toast.error(t('ui.acct.serverError'));
            setOtpPopUp(false);
            setMLoading(false);
          }
        })
        .catch((error) => {
          setOtpPopUp(false);
          setMLoading(false);
          toast.error(t('ui.acct.notRegistered'));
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
      return t('ui.acct.pwMin');
    }
    if (!/[a-z]/.test(password)) {
      return t('ui.acct.pwLower');
    }
    if (!/[A-Z]/.test(password)) {
      return t('ui.acct.pwUpper');
    }
    if (!/\d/.test(password)) {
      return t('ui.acct.pwNumber');
    }
    if (!/[!@#$%^&*]/.test(password)) {
      return t('ui.acct.pwSpecial');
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
    // this tab changed the session (e.g. a new profile photo): re-read it
    const handleSessionUpdated = () => {
      setImageLoaded(false);
      setImageError(false);
      setCurrentUserData(getUserData());
    };
    window.addEventListener(SESSION_UPDATED, handleSessionUpdated);

    return () => {
      window.removeEventListener(SESSION_UPDATED, handleSessionUpdated);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [userSessionCustom]);

  // Page titles shown after the E-HRMS wordmark: the same (translated) name as the page's sidebar item
  // Phones: the top bar shows the page name (from the page's own header, else its menu item).
  const phone = usePhone();
  // Inside the mobile app: no "download the app", no browser web push
  const inApp = useInApp();
  const pageTitle = usePageTitle((s) => s.title);
  const pageBack = usePageBack((s) => s.back);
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
      : pathname === '/approvals'
      ? t('nav.approvals') // known before the menu (and its roles) has loaded
      : navMatch
      ? t(`nav.${navMatch.label}`)
      : '');
  // Browser tab "<page> · E-HRMS", so open tabs and the history can be told apart
  const tabTitle =
    phoneTitle ||
    (pathname.startsWith('/signin')
      ? t('common.signIn')
      : pathname === '/signup/company'
      ? t('signup.companyTitle')
      : pathname === '/signup/employee'
      ? t('signup.employeeTitle')
      : pathname.startsWith('/signup')
      ? t('common.signUp')
      : pathname === '/account'
      ? t('profile.settingsTitle')
      : '');
  useTabTitle(tabTitle);
  // Desktop: the same page name next to the logo, on every page that has one
  const right: string | undefined = tabTitle
    ? tabTitle.toUpperCase()
    : undefined;
  // The phone Settings page (app/(summary)/account) shows who is signed in and calls these
  // actions; they stay here, where their dialogs live. A ref keeps the store free of re-renders.
  const accountActions = useRef({
    handleLogout,
    onOpen,
    openMobileAppPopup,
    t
  });
  accountActions.current = { handleLogout, onOpen, openMobileAppPopup, t };
  const setAccountMenu = useAccountMenu((s) => s.setMenu);
  const accountPhoto =
    imageError || !currentUserData?.prfl_PHTG
      ? '/default_profile.png'
      : currentUserData.prfl_PHTG;
  const accountRole = currentUserData?.platformAdmin
    ? t('nav.platformAdmin')
    : t(
        `nav.roleLabel.${
          ['HR_ADMIN', 'CEO', 'MANAGER_ADMIN'].find(
            (r) => reduxUserRoles?.includes(r)
          ) || 'USER'
        }`
      );
  useEffect(() => {
    if (!isAuthenticated) {
      setAccountMenu(null);
      return;
    }
    const a = accountActions.current;
    setAccountMenu({
      name: currentUserData?.flnm || 'User',
      email: currentUserData?.eml,
      role: accountRole,
      photo: accountPhoto,
      openAccount: () => accountActions.current.onOpen(),
      logout: () => accountActions.current.handleLogout(),
      openAllMenus: showMenuButton ? () => setMobileOpen(true) : undefined,
      openMobileApp: inApp
        ? undefined
        : () => accountActions.current.openMobileAppPopup(),
      resetDemo: MOCK_MODE
        ? () => {
            // demo only: back to the sample data, then sign in again
            resetMockData();
            toast.success(a.t('demo.resetDone'));
            accountActions.current.handleLogout();
          }
        : undefined
    });
  }, [
    isAuthenticated,
    currentUserData?.flnm,
    currentUserData?.eml,
    accountRole,
    accountPhoto,
    showMenuButton,
    inApp,
    setAccountMenu,
    setMobileOpen
  ]);

  if (sessionLoading) {
    return (
      <div className="supports-backdrop-blur:bg-background/60 fixed left-0 right-0 top-0 z-header border-b border-border bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <nav className="flex h-16 items-center justify-between px-4">
          <div className="hidden lg:block">
            <span className="flex items-center gap-2 text-base font-semibold text-foreground">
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
    <div className="supports-backdrop-blur:bg-background/60 fixed left-0 right-0 top-0 z-header border-b border-border bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur">
      <nav className="flex h-16 items-center justify-between px-4">
        <div className="hidden lg:block">
          <span className="flex items-center gap-3 text-sm font-semibold text-muted-foreground">
            <ProductWordmark size={32} />
            {right && <span aria-hidden className="h-5 w-px bg-border" />}
            {right}
            {pathname === '/' && (
              <Popover open={isPoliciesOpen} onOpenChange={setIsPoliciesOpen}>
                <PopoverTrigger asChild>
                  {/* opens on click / tap / Enter; hover is an extra */}
                  <button
                    type="button"
                    aria-label={t('leaveTip.title')}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-gray-100 hover:text-primary-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5"
                    onMouseEnter={() => setIsPoliciesOpen(true)}
                    onMouseLeave={() => setIsPoliciesOpen(false)}
                  >
                    <InfoCircle
                      variant="Outline"
                      size="20"
                      color="currentColor"
                    />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  className="w-auto max-w-sm p-0"
                  side="bottom"
                  align="start"
                  sideOffset={8}
                  onMouseEnter={() => setIsPoliciesOpen(true)}
                  onMouseLeave={() => setIsPoliciesOpen(false)}
                >
                  <div className="max-w-sm p-4">
                    <h3 className="mb-3 text-base font-semibold text-foreground">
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
                  </div>
                </PopoverContent>
              </Popover>
            )}
          </span>
        </div>
        {/* Phones: the page name in place of the menu button and logo */}
        {isAuthenticated && phone ? (
          <div className="flex min-w-0 flex-1 items-center gap-1 pr-3">
            {pageBack && (
              <Link
                href={pageBack.href}
                aria-label={pageBack.label}
                className="-ml-2 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-secondary-fg hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5"
              >
                <ArrowLeft size={22} color="currentColor" aria-hidden />
              </Link>
            )}
            <h1 className="line-clamp-1 min-w-0 flex-1 break-all text-lg font-bold text-foreground">
              {phoneTitle}
            </h1>
          </div>
        ) : (
          /* Small screens: the sidebar is hidden, so the menu opens from here */
          <div className="flex items-center gap-2 lg:!hidden">
            {isAuthenticated && showMenuButton && (
              <button
                type="button"
                aria-label={t('nav.openMenu')}
                onClick={() => setMobileOpen(true)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-secondary-fg hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5 md:!hidden"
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
              {!phone && <LanguageSwitcher />}
              {!phone && (
                <div
                  aria-hidden
                  className="hidden h-6 w-px bg-border sm:block"
                />
              )}
              {/* Notification Panel */}
              <NotificationPanel />

              {/* Phones: the avatar opens the Settings page, as in mobile apps */}
              {phone ? (
                <Link
                  href="/account"
                  aria-label={t('profile.settingsTitle')}
                  className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Avatar
                    className="flex-shrink-0"
                    src={accountPhoto}
                    showFallback={!imageLoaded || imageError}
                    name={
                      currentUserData?.flnm?.charAt(0)?.toUpperCase() || 'U'
                    }
                  />
                </Link>
              ) : (
                /* Computers: profile dropdown */
                <DropdownMenu
                  open={isDropdownOpen}
                  onOpenChange={setIsDropdownOpen}
                >
                  <DropdownMenuTrigger asChild>
                    <User
                      as="button"
                      aria-label={t('nav.accountMenu')}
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
                      description={accountRole}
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
                        <p className="truncate text-sm font-semibold text-foreground">
                          {currentUserData?.flnm || 'User'}
                        </p>
                        {currentUserData?.eml && (
                          <p className="truncate text-xs text-muted-foreground">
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
                      {currentUserData?.platformAdmin && (
                        <DropdownMenuItem
                          className="cursor-pointer gap-2.5 px-2 py-2"
                          onClick={() => setTwoFaOpen(true)}
                        >
                          <ShieldCheck className="h-4 w-4 text-gray-500 dark:text-gray-400" />
                          <span className="dark:text-white">
                            {t('twofa.menu')}
                          </span>
                        </DropdownMenuItem>
                      )}
                      {/* set-up: done on a computer (lib/device.ts), so not on phones */}
                      {hasRole('HR_ADMIN') && !phone && (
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
                  <div className="flex flex-col items-center justify-center">
                    <ThemeToggle />
                  </div>
                </DropdownMenu>
              )}
              {currentUserData?.platformAdmin && (
                <AuthenticatorDialog isOpen={twoFaOpen} onClose={closeTwoFa} />
              )}
            </>
          ) : (
            // no session: language only
            <div className="flex items-center gap-2">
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
          placement="auto"
          scrollBehavior="inside"
          classNames={{
            base: 'rounded-2xl',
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
                    alt={t('ui.acct.photo')}
                  />
                  <h3 className="mt-4 text-base font-semibold text-foreground">
                    {currentUserData?.flnm}
                  </h3>
                  <p className="text-sm font-normal text-muted-foreground">
                    {currentUserData?.jbcl_NM}
                  </p>
                </ModalHeader>
                <ModalBody className="custom-scroll min-h-0 flex-1 gap-0 overflow-y-auto px-6">
                  <Divider className="my-2" />
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">
                        {t('ui.acct.department')}
                      </span>
                      <span className="break-words text-right text-sm font-medium text-foreground">
                        {currentUserData?.dvsn_NM}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">
                        {t('ui.acct.email')}
                      </span>
                      <span className="break-words text-right text-sm font-medium text-foreground">
                        {currentUserData?.eml}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">
                        {t('ui.acct.phone')}
                      </span>
                      <span className="break-words text-right text-sm font-medium text-foreground">
                        {currentUserData?.clph_NO}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">
                        {t('ui.acct.manager1')}
                      </span>
                      <span className="break-words text-right text-sm font-medium text-foreground">
                        {managers[0]?.managerName || '-'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">
                        {t('ui.acct.manager2')}
                      </span>
                      <span className="break-words text-right text-sm font-medium text-foreground">
                        {managers[1]?.managerName || '-'}
                      </span>
                    </div>
                    {/* Browser web push; the mobile app cannot receive it, so the row is hidden there */}
                    {!inApp && (
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-muted-foreground">
                          {t('ui.acct.push')}
                        </span>
                        <div className="flex items-center gap-2">
                          {!isSupported ? (
                            <span className="text-xs text-muted-foreground">
                              {t('ui.acct.pushUnsupported')}
                            </span>
                          ) : (
                            <Switch
                              color="success"
                              aria-label={t('ui.acct.push')}
                              checked={isSubscribed}
                              onCheckedChange={async (checked) => {
                                try {
                                  if (checked) {
                                    await subscribe();
                                    toast.success(t('ui.acct.pushOn'));
                                  } else {
                                    await unsubscribe();
                                    toast.success(t('ui.acct.pushOff'));
                                  }
                                } catch (error: any) {
                                  toast.error(
                                    error?.message || t('ui.acct.pushFailed')
                                  );
                                }
                              }}
                              disabled={isPushLoading}
                            />
                          )}
                        </div>
                      </div>
                    )}

                    <div className="space-y-2">
                      <Divider className="my-2" />
                      <label
                        htmlFor="acct-new-password"
                        className="text-sm font-semibold text-foreground"
                      >
                        {t('ui.acct.setNewPassword')}
                      </label>
                      <div className="flex gap-2">
                        <div className="relative mt-2 w-full">
                          <div className="relative">
                            <Input
                              id="acct-new-password"
                              size="md"
                              variant="bordered"
                              type={isPasswordVisible ? 'password' : 'text'}
                              fullWidth
                              required
                              classNames={{ input: 'pr-8' }}
                              value={password}
                              placeholder={
                                password || isPasswordFocused
                                  ? ''
                                  : t('ui.acct.newPassword')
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
                              aria-describedby={
                                passwordError
                                  ? 'acct-password-error'
                                  : undefined
                              }
                            />
                            {/* the field is masked while isPasswordVisible is true (old naming) */}
                            <button
                              type="button"
                              aria-label={
                                isPasswordVisible
                                  ? t('common.showPassword')
                                  : t('common.hidePassword')
                              }
                              className="absolute inset-y-0 right-0 z-10 flex w-10 items-center justify-center rounded-r-lg text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              onClick={togglePasswordVisibility}
                            >
                              {!isPasswordVisible ? (
                                <EyeOff className="h-5 w-5" aria-hidden />
                              ) : (
                                <Eye className="h-5 w-5" aria-hidden />
                              )}
                            </button>
                          </div>
                        </div>
                        <Button
                          size="md"
                          color="primary"
                          className={cn(
                            'mt-2 h-10 shrink-0 rounded-lg',
                            isButtonSendCodeDisable &&
                              'cursor-not-allowed bg-gray-200 text-gray-600 dark:bg-white/10 dark:text-gray-300'
                          )}
                          disabled={isButtonSendCodeDisable}
                          onClick={sendOtp}
                        >
                          {loadingBtn ? (
                            <Spinner size="sm" className="text-current" />
                          ) : (
                            t('ui.acct.verify')
                          )}
                        </Button>
                      </div>
                      {
                        <p
                          id="acct-password-error"
                          className="text-xs font-medium text-danger-text"
                          role="alert"
                        >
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
                            className="h-5 w-5 shrink-0 cursor-pointer rounded border-input accent-red-600"
                          />
                          <label
                            htmlFor="removeAccountConfirm"
                            className="cursor-pointer py-1 text-sm font-medium text-foreground"
                          >
                            {t('ui.acct.confirmDelete')}
                          </label>
                        </div>
                        <div className="flex justify-center">
                          <Button
                            size="md"
                            color="danger"
                            className="h-10 w-full rounded-lg disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-600 dark:disabled:bg-white/10 dark:disabled:text-gray-300"
                            onClick={sendRemoveAccountOtp}
                            disabled={
                              isRemoveAccountLoading ||
                              !isRemoveAccountConfirmed
                            }
                          >
                            {isRemoveAccountLoading ? (
                              <Spinner size="sm" className="text-current" />
                            ) : (
                              t('ui.acct.deleteAccount')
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
        <AccountOtpDialog
          isOpen={otpPopUp}
          onOpenChange={setOtpPopUp}
          title={t('ui.acct.otpTitle')}
          code={pinValues.join('')}
          onCodeChange={handleOtpCode}
          onResend={resendOtp}
          resending={mloading && attempt > 0}
        />

        {/* Remove Account OTP Modal */}
        <AccountOtpDialog
          isOpen={removeAccountOtpPopUp}
          onOpenChange={setRemoveAccountOtpPopUp}
          title={t('ui.acct.removeOtpTitle')}
          code={removeAccountPinValues.join('')}
          onCodeChange={handleRemoveAccountOtpCode}
          onResend={resendRemoveAccountOtp}
          resending={mloading && attempt > 0}
        />

        <MobileAppDialog open={mobileAppOpen} onOpenChange={setMobileAppOpen} />
      </>
    </div>
  );
}
