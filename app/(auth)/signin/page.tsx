'use client';
import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import {
  Input,
  Button,
  Checkbox,
  Modal,
  ModalContent,
  ModalBody
} from '@nextui-org/react';
import { HStack, PinInput, PinInputField } from '@chakra-ui/react';
import { useUserSession } from '@/features/auth/api/UserSession';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { useDispatch } from 'react-redux';
import { Eye, EyeOffIcon, Loader2 } from 'lucide-react';
import { get_session } from '@/app/service/Redux/userDataSlice';
import {
  credentials,
  login,
  authorized,
  forgotPassword,
  otpConfirm,
  resetPassword,
  googleSignIn,
  totpVerify
} from '@/features/auth/api/signin';
import GoogleSignInButton from '@/features/auth/components/GoogleSignInButton';
import DemoAccounts from '@/features/auth/components/DemoAccounts';
import {
  APP_GOOGLE_RETURN_URL,
  hasNativeGoogleSignIn,
  isEmbeddedWebView,
  listenForAppGoogleCredential,
  requestNativeGoogleSignIn
} from '@/lib/appBridge';
import toast from 'react-hot-toast';
import { getSession } from '@/lib/api/ihttp';
import AppLogo from '@/components/brand/AppLogo';
import AuthShell, {
  PasswordRules,
  authInputClassNames,
  authPrimaryButton,
  passwordMeetsRules
} from '@/features/auth/components/AuthShell';
import { getSetupStatus } from '@/features/employees/api/management';
import { sessionReq } from '@/features/auth/api/session';
import { showToast } from '@/features/leave/api/leaveManage';

/** Platform admins start on Companies, their main job; everyone else on Summary. */
const homeAfterSignIn = (session: any) =>
  session?.platformAdmin ? '/platform/companies' : '/';

const Signin = () => {
  const { t, lang } = useI18n();
  const [showPassword, setShowPassword] = useState(false);
  const [loadingBtn, setLoadingBtn] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  // Google sign-in: in a normal browser Google's own button; inside the mobile app (a WebView,
  // where Google blocks sign-in) through the app, or not at all. See lib/appBridge.ts.
  const [googleMode, setGoogleMode] = useState<
    'browser' | 'app-native' | 'app-browser' | 'none'
  >('browser');
  // the Google email belongs to accounts in several companies: the person picks one
  const [googleChoice, setGoogleChoice] = useState<{
    idToken: string;
    email: string;
    companies: {
      orgId: string;
      companyName: string;
      userId: string;
      fullName?: string;
      pending?: boolean;
    }[];
  } | null>(null);
  // Company of the account being signed in, once the backend has told us (no fixed default)
  const [orgHint, setOrgHint] = useState<string | undefined>(undefined);
  const rememberOrg = (res: any) => {
    const org =
      res?.data?.payload?.use_intt_id || res?.data?.payload?.useInttId;
    if (org) setOrgHint(org);
  };
  const [id, setId] = useState('');
  const [password, setPassword] = useState('');
  const { userSessionCustom, setUserSession } = useUserSession();
  const router = useRouter();
  const [rememberMe, setRememberMe] = useState(false);
  const [showOtpTab, setShowOtpTab] = useState(false);
  const [signInLoading, setSignInLoading] = useState(false);
  const [otpPopUp, setOtpPopUp] = useState(false);
  // Second sign-in step of a platform admin: authenticator app code, or the emailed code
  const [secondMethod, setSecondMethod] = useState<'APP' | 'EMAIL'>('EMAIL');
  const [secondCanEmail, setSecondCanEmail] = useState(false);
  useEffect(() => {
    if (!otpPopUp) setSecondMethod('EMAIL');
  }, [otpPopUp]);
  const [pinValues, setPinValues] = useState(['', '', '', '', '', '']);
  const previousPinValuesRef = useRef(['', '', '', '', '', '']);
  const [pinInputKey, setPinInputKey] = useState(0);
  const currentInputRef = useRef(['', '', '', '', '', '']);
  const [attempt, setAttempt] = useState(0);
  const [mloading, setMLoading] = useState(false);
  const [isOtpVerifying, setIsOtpVerifying] = useState(false);
  const [lastOtpSubmitted, setLastOtpSubmitted] = useState('');
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isVerificationBlocked = useRef(false);
  const isFromPaste = useRef(false);
  // set when Sign in is pressed with an empty field: the field then says what is missing
  const [tried, setTried] = useState(false);
  const [forgotPasswordModalOpen, setForgotPasswordModalOpen] = useState(false);
  const [forgotResendLoading, setForgotResendLoading] = useState(false);
  const [isForgotPasswordOtpFlow, setIsForgotPasswordOtpFlow] = useState(false);
  const [newPasswordModalOpen, setNewPasswordModalOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [isNewPasswordVisible, setIsNewPasswordVisible] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  // Set by a save attempt: from then on, unmet rules and a mismatch are shown in red
  const [newPasswordTried, setNewPasswordTried] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  // True when the user signed in with a temporary password and must choose a new one
  const [isForcedPasswordChange, setIsForcedPasswordChange] = useState(false);
  const dispatch = useDispatch();

  const togglePasswordVisibility = () => {
    setShowPassword(!showPassword);
  };
  // Requesting Session
  const sessionFunc = (data: any) => {
    const headers = {
      Authorization: `Bearer ${data.token}`
    };
    sessionReq(
      {
        userId: data.userId,
        use_intt_id: data.use_intt_id,
        token: data.token,
        eml: data.eml,
        flnm: data.flnm,
        dvsn_CD: data.dvsn_CD,
        jbcl_NM: data.jbcl_NM,
        dvsn_NM: data.dvsn_NM,
        clph_NO: data.clph_NO,
        prfl_PHTG: data.prfl_PHTG
      },
      headers
    );
  };

  const onChangeRemember = (isSelected: boolean) => {
    setRememberMe(isSelected);
    if (typeof window !== 'undefined') {
      localStorage.setItem('isSave', isSelected.toString());
    }
  };

  const handleUserId = (e: React.ChangeEvent<HTMLInputElement>) => {
    setId(e.target.value);
    setOrgHint(undefined); // a different ID may belong to a different company
  };

  const handleLoginIdClick = () => {
    setShowOtpTab(!showOtpTab);
  };

  const sendOtpCode = async () => {
    if (!id || id.trim() === '') {
      toast.error(t('signin.idRequired'));
      return;
    }

    setLoadingBtn(true);

    try {
      // The same answer whether or not the ID exists, so the page never tells which IDs are real.
      const res = await login({ userId: id.trim(), useInttId: orgHint });
      rememberOrg(res);

      if (res.status === 200) {
        toast.success(t('signin.otpSentGeneric'));
        setOtpPopUp(true);
        setLoadingBtn(false);
      } else {
        toast.error('Internal Server Error.');
        setLoadingBtn(false);
      }
    } catch (error: any) {
      setLoadingBtn(false);
      toast.error(error?.response?.data?.message || t('signin.otpFailed'));
    }
  };

  /** Platform admins: after the right password, finish signing in with the emailed code. */
  const openSecondStep = (payload: any) => {
    setIsForgotPasswordOtpFlow(false);
    setLastOtpSubmitted('');
    const app = payload?.method === 'APP';
    setOtpPopUp(true);
    setSecondMethod(app ? 'APP' : 'EMAIL');
    setSecondCanEmail(
      Array.isArray(payload?.methods) && payload.methods.includes('EMAIL')
    );
    if (app) return; // the pop-up itself says to open the app
    toast.success(
      payload?.eml
        ? t('signin.secondStepTo', { email: payload.eml })
        : t('signin.secondStep'),
      { duration: 6000 }
    );
  };

  const clearPins = () => {
    setPinValues(['', '', '', '', '', '']);
    previousPinValuesRef.current = ['', '', '', '', '', ''];
    currentInputRef.current = ['', '', '', '', '', ''];
    setLastOtpSubmitted('');
    setIsOtpVerifying(false);
    isVerificationBlocked.current = false;
  };

  /** Lost phone: switch the second step to a code sent by email. */
  const sendEmailInstead = async () => {
    try {
      setMLoading(true);
      const res = await login({ userId: id.trim(), useInttId: orgHint });
      clearPins();
      setSecondMethod('EMAIL');
      const eml = res?.data?.payload?.eml;
      toast.success(
        eml ? t('signin.secondStepTo', { email: eml }) : t('signin.secondStep'),
        { duration: 6000 }
      );
    } catch (error: any) {
      toast.error(error?.response?.data?.message || t('signin.otpFailed'));
    } finally {
      setMLoading(false);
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

    if (!id || id.trim() === '') {
      toast.error(t('signin.idRequired'));
      return;
    }
    setIsOtpVerifying(true);
    isVerificationBlocked.current = true;
    setLastOtpSubmitted(otp);
    try {
      if (isForgotPasswordOtpFlow) {
        // Forgot password: use otp-confirm API (step 2)
        const response = await otpConfirm({
          userId: id.trim(),
          useInttId: orgHint,
          otpCode: otp
        });
        const resData = (response as any)?.data;
        if (response.status === 200 && resData !== false) {
          setIsForgotPasswordOtpFlow(false);
          setOtpPopUp(false);
          setIsOtpVerifying(false);
          setNewPasswordModalOpen(true);
          setNewPassword('');
          setConfirmPassword('');
          setIsNewPasswordVisible(false);
          setNewPasswordTried(false);
          toast.success('OTP verified. Enter your new password.');
        } else {
          setIsOtpVerifying(false);
          isVerificationBlocked.current = false;
          setLastOtpSubmitted('');
          toast.error(resData?.message || 'OTP verification failed.');
        }
        return;
      }

      // Login: authenticator app code, or the emailed code (verify API)
      const response =
        secondMethod === 'APP'
          ? await totpVerify({
              userId: id.trim(),
              useInttId: orgHint,
              code: otp
            })
          : await authorized({
              userId: id.trim(),
              useInttId: orgHint,
              optCode: otp
            });

      if (response.status === 200 && response.data?.payload) {
        const sessionData = response.data.payload;
        setUserSession(sessionData);
        dispatch(get_session(sessionData));
        const status = localStorage.getItem('isSave') || 'false';
        if (status === 'true') {
          localStorage.setItem('access', JSON.stringify(sessionData));
        } else {
          sessionStorage.setItem('access', JSON.stringify(sessionData));
        }
        localStorage.setItem('access', JSON.stringify(sessionData));
        localStorage.setItem('tid', sessionData.token);
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('justLoggedIn', 'true');
        }
        sessionFunc(response.data.payload);
        toast.success(response.data.message);
        setOtpPopUp(false);
        setIsOtpVerifying(false);
        router.push(homeAfterSignIn(sessionData));
      } else {
        setIsOtpVerifying(false);
        toast.error(response.data.message);
      }
    } catch (error: any) {
      setIsOtpVerifying(false);
      isVerificationBlocked.current = false;
      setLastOtpSubmitted(''); // Reset to allow re-submission after error
      toast.error(
        `${error.response?.data?.message || 'OTP verification failed'}`
      );

      // Clear fields only if OTP came from paste, keep fields if typed
      if (isFromPaste.current) {
        setPinValues(['', '', '', '', '', '']);
        previousPinValuesRef.current = ['', '', '', '', '', ''];
        currentInputRef.current = ['', '', '', '', '', ''];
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

    // Only allow single digits
    if (value && !/^\d$/.test(value)) {
      return;
    }

    // Update pin values
    const newPinValues = [...pinValues];
    newPinValues[index] = value;
    setPinValues(newPinValues);
    // Update refs
    previousPinValuesRef.current = [...newPinValues];
    currentInputRef.current = [...newPinValues];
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
    if (pastedData.length >= 6) {
      // Take only first 6 digits
      const otpDigits = pastedData.substring(0, 6).split('');
      setPinValues(otpDigits);
      previousPinValuesRef.current = [...otpDigits];
      currentInputRef.current = [...otpDigits];

      // Mark that this OTP came from paste
      isFromPaste.current = true;
      // Clear any existing timeout
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
      // Set a new timeout to debounce rapid changes
      debounceTimeoutRef.current = setTimeout(() => {
        handleOtpVerify(otpDigits.join(''));
      }, 300);
    } else if (pastedData.length > 0) {
      // Handle partial paste
      const newPinValues = [...pinValues];
      for (let i = 0; i < Math.min(pastedData.length, 6); i++) {
        newPinValues[i] = pastedData[i];
      }
      setPinValues(newPinValues);
      previousPinValuesRef.current = [...newPinValues];
      currentInputRef.current = [...newPinValues];
    }
  };
  const resendOtp = () => {
    if (!id) {
      toast.error(t('signin.idRequired'));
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
    currentInputRef.current = ['', '', '', '', '', ''];
    setLastOtpSubmitted(''); // Reset last submitted OTP
    setPinInputKey((prev) => prev + 1);
    setIsOtpVerifying(false); // Reset verification state
    isVerificationBlocked.current = false; // Unblock input
    isFromPaste.current = false; // Reset paste flag

    setMLoading(true);

    const sendRequest = isForgotPasswordOtpFlow
      ? forgotPassword({ userId: id.trim(), useInttId: orgHint })
      : login({ userId: id.trim(), useInttId: orgHint });

    sendRequest
      .then((res: any) => {
        rememberOrg(res);
        const success =
          res.status === 200 &&
          (!isForgotPasswordOtpFlow || res.data !== false);
        if (success) {
          toast.success(t('signin.otpSentGeneric'));
          setOtpPopUp(true);
          setMLoading(false);
        } else {
          toast.error(
            res?.data?.message ||
              (isForgotPasswordOtpFlow
                ? 'Failed to send OTP.'
                : 'Internal Server Error.')
          );
          setOtpPopUp(false);
          setMLoading(false);
        }
      })
      .catch((error: any) => {
        setOtpPopUp(false);
        setMLoading(false);
        toast.error(
          error?.response?.data?.message ||
            (isForgotPasswordOtpFlow
              ? 'Failed to resend OTP.'
              : 'This user is not registered yet.')
        );
      });
  };

  // Store the session returned by the backend and go to the dashboard
  const completeLogin = (sessionData: any) => {
    sessionFunc(sessionData);
    setUserSession(sessionData);
    dispatch(get_session(sessionData));
    const status = localStorage.getItem('isSave') || 'false';
    if (status === 'true') {
      localStorage.setItem('access', JSON.stringify(sessionData));
    } else {
      sessionStorage.setItem('access', JSON.stringify(sessionData));
    }
    localStorage.setItem('access', JSON.stringify(sessionData));
    localStorage.setItem('tid', sessionData.token);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('justLoggedIn', 'true');
    }
    router.push(homeAfterSignIn(sessionData));
  };

  useEffect(() => {
    if (!isEmbeddedWebView()) setGoogleMode('browser');
    else if (hasNativeGoogleSignIn()) setGoogleMode('app-native');
    else if (APP_GOOGLE_RETURN_URL) setGoogleMode('app-browser');
    else setGoogleMode('none');
  }, []);

  // The app hands over the Google ID token with window.cohrGoogleCredential(idToken)
  const loginWithGoogleRef = useRef<(t: string) => void>(() => {});
  useEffect(
    () =>
      listenForAppGoogleCredential((token) =>
        loginWithGoogleRef.current(token)
      ),
    []
  );

  // Google returned an ID token: the backend verifies it and signs in the matching HRMS account
  const loginWithGoogle = async (idToken: string, orgId?: string) => {
    setGoogleLoading(true);
    try {
      const response = await googleSignIn({ idToken, useInttId: orgId });
      if (response?.data?.payload?.chooseCompany) {
        setGoogleChoice({
          idToken,
          email: response.data.payload.email,
          companies: response.data.payload.companies || []
        });
      } else if (response?.data?.payload?.secondStepRequired) {
        // Platform admins: Google was the first step; now the code we emailed them
        setGoogleChoice(null);
        setId(response.data.payload.userId || '');
        rememberOrg(response);
        openSecondStep(response.data.payload);
      } else if (response?.status === 200 && response?.data?.payload?.token) {
        setGoogleChoice(null);
        completeLogin(response.data.payload);
      } else {
        toast.error(response?.data?.message || t('signin.googleFailed'));
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || t('signin.googleFailed'));
    } finally {
      setGoogleLoading(false);
    }
  };

  loginWithGoogleRef.current = (token: string) => loginWithGoogle(token);

  const loginWithCredential = async (e: React.FormEvent) => {
    e.preventDefault();
    // "Remember me" keeps the user ID only; a password is never stored in the browser.
    if (rememberMe) {
      localStorage.setItem('rememberMe', 'true');
      localStorage.setItem('user_id', id.trim());
    } else {
      localStorage.removeItem('rememberMe');
      localStorage.removeItem('user_id');
    }
    setLoadingBtn(true);

    try {
      const response = await credentials({
        userId: id.trim(),
        password: password.trim(),
        useInttId: orgHint
      });

      rememberOrg(response);
      if (
        response?.status === 200 &&
        response?.data?.payload?.mustChangePassword
      ) {
        // Signed in with a temporary password: a new password is required first
        setIsForcedPasswordChange(true);
        setNewPassword('');
        setConfirmPassword('');
        setNewPasswordTried(false);
        setNewPasswordModalOpen(true);
        toast(response.data.message || 'Please set a new password.');
      } else if (response?.data?.payload?.secondStepRequired) {
        // Platform admins: the password was right; now the code we emailed them
        openSecondStep(response.data.payload);
      } else if (response?.status === 200 && response?.data?.payload) {
        completeLogin(response.data.payload);
      } else {
        toast.error(response?.data?.message);
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message);
    } finally {
      setLoadingBtn(false);
    }
  };

  const handleSubmitNewPassword = async () => {
    if (!id?.trim()) {
      toast.error('Session expired. Please start again.');
      return;
    }
    setNewPasswordTried(true);
    if (!passwordMeetsRules(newPassword) || confirmPassword !== newPassword) {
      return;
    }
    setIsUpdatingPassword(true);
    try {
      await resetPassword({
        userId: id.trim(),
        useInttId: orgHint,
        newPassword
      });
      setNewPasswordModalOpen(false);
      if (isForcedPasswordChange) {
        // Continue signing in with the new password
        setIsForcedPasswordChange(false);
        setPassword(newPassword);
        const loginRes = await credentials({
          userId: id.trim(),
          password: newPassword,
          useInttId: orgHint
        });
        toast.success(t('signin.passwordChanged'));
        if (loginRes?.data?.payload?.secondStepRequired) {
          openSecondStep(loginRes.data.payload);
        } else if (loginRes?.data?.payload?.token) {
          completeLogin(loginRes.data.payload);
        }
      } else {
        toast.success(t('signin.passwordReset'));
      }
      setNewPassword('');
      setConfirmPassword('');
      setIsNewPasswordVisible(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update password.');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  //forgot password
  const handleForgotPassword = () => {
    setForgotPasswordModalOpen(true);
  };
  const handleContinueForgotPassword = () => {
    if (!id || id.trim() === '') {
      toast.error(t('signin.idRequired'));
      return;
    }
    setForgotResendLoading(true);
    forgotPassword({ userId: id.trim(), useInttId: orgHint })
      .then((res: any) => {
        rememberOrg(res);
        if (res.status === 200 && res.data !== false) {
          toast.success(t('signin.otpSentGeneric'));
          setForgotPasswordModalOpen(false);
          setIsForgotPasswordOtpFlow(true);
          setPinValues(['', '', '', '', '', '']);
          previousPinValuesRef.current = ['', '', '', '', '', ''];
          currentInputRef.current = ['', '', '', '', '', ''];
          setPinInputKey((prev) => prev + 1);
          setLastOtpSubmitted('');
          setIsOtpVerifying(false);
          isVerificationBlocked.current = false;
          setOtpPopUp(true);
        } else {
          toast.error(res?.data?.message);
        }
      })
      .catch((error: any) => {
        toast.error(error?.response?.data?.message);
      })
      .finally(() => {
        setForgotResendLoading(false);
      });
  };

  // Fresh install (no platform admin yet): go to the first-run setup page
  useEffect(() => {
    getSetupStatus()
      .then((r) => r.data?.payload?.setupRequired && router.replace('/setup'))
      .catch(() => undefined);
  }, [router]);

  useEffect(() => {
    const checkSession = async () => {
      // Older versions saved the password here in plain text: remove it.
      localStorage.removeItem('user_pwd');
      localStorage.removeItem('user+pwd');
      const remember = localStorage.getItem('rememberMe');
      if (remember == 'true') {
        const savedId = localStorage.getItem('user_id');
        if (savedId) setId(savedId);
        setRememberMe(true);
      }
      if (userSessionCustom) {
        router.push(homeAfterSignIn(userSessionCustom));
      }
    };
    checkSession();
  }, [router]);

  return (
    <>
      <AuthShell
        title={t('signin.title')}
        subtitle={t('signin.subtitle')}
        footer={
          <>
            {t('signin.noAccount')}{' '}
            <Link
              href="/signup"
              className="font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              {t('signin.createAccount')}
            </Link>
          </>
        }
      >
        {/* Password / email-code switch */}
        <div
          role="tablist"
          className="mb-6 grid grid-cols-2 rounded-xl bg-gray-100 p-1 text-sm font-medium dark:bg-white/[0.06]"
        >
          {[
            { otp: false, label: t('signin.password') },
            { otp: true, label: t('signin.emailCodeTab') }
          ].map((tab) => (
            <button
              key={String(tab.otp)}
              type="button"
              role="tab"
              aria-selected={showOtpTab === tab.otp}
              onClick={() => showOtpTab !== tab.otp && handleLoginIdClick()}
              className={`rounded-lg py-2 transition ${
                showOtpTab === tab.otp
                  ? 'bg-white text-gray-900 shadow-sm dark:bg-white/[0.12] dark:text-white'
                  : 'text-gray-500 hover:text-gray-700 dark:text-gray-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {!showOtpTab ? (
          // Password Login Form
          <form
            className="flex flex-col gap-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (!id.trim() || !password) return setTried(true);
              if (!loadingBtn) loginWithCredential(e);
            }}
          >
            <DemoAccounts
              onPick={(demoId, demoPassword) => {
                setId(demoId);
                setPassword(demoPassword);
                setOrgHint(undefined);
              }}
            />
            <Input
              label={t('signin.idOrEmail')}
              value={id}
              onChange={handleUserId}
              type="text"
              autoComplete="username"
              isRequired
              validationBehavior="aria"
              isInvalid={tried && !id.trim()}
              errorMessage={t('signin.idRequired')}
              classNames={authInputClassNames}
            />
            <Input
              label={t('signin.password')}
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              isRequired
              validationBehavior="aria"
              isInvalid={tried && !password}
              errorMessage={t('signin.passwordRequired')}
              classNames={authInputClassNames}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              endContent={
                <button
                  type="button"
                  onClick={togglePasswordVisibility}
                  aria-label={
                    showPassword
                      ? t('common.hidePassword')
                      : t('common.showPassword')
                  }
                  className="text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? (
                    <EyeOffIcon className="h-5 w-5" />
                  ) : (
                    <Eye className="h-5 w-5" />
                  )}
                </button>
              }
            />

            <div className="flex items-center justify-between">
              <Checkbox
                size="sm"
                isSelected={rememberMe}
                onValueChange={onChangeRemember}
                color="primary"
              >
                <span className="text-sm text-gray-600 dark:text-gray-300">
                  {t('signin.rememberMe')}
                </span>
              </Checkbox>
              <button
                type="button"
                className="text-sm font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
                onClick={handleForgotPassword}
              >
                {t('signin.forgot')}
              </button>
            </div>

            <Button
              type="submit"
              isDisabled={loadingBtn}
              className={`mt-1 ${authPrimaryButton}`}
              startContent={
                loadingBtn ? (
                  <Loader2
                    className="h-5 w-5 shrink-0 animate-spin"
                    aria-hidden
                  />
                ) : undefined
              }
            >
              {loadingBtn ? t('signin.signingIn') : t('signin.signIn')}
            </Button>
          </form>
        ) : (
          // OTP Login Form
          <form
            className="flex flex-col gap-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (!id.trim()) return setTried(true);
              if (!loadingBtn) sendOtpCode();
            }}
          >
            <Input
              label={t('signin.idOrEmail')}
              value={id}
              onChange={handleUserId}
              type="text"
              autoComplete="username"
              isRequired
              validationBehavior="aria"
              isInvalid={tried && !id.trim()}
              errorMessage={t('signin.idRequired')}
              classNames={authInputClassNames}
              description={t('signin.emailCodeHint')}
            />
            <Checkbox
              size="sm"
              isSelected={rememberMe}
              onValueChange={onChangeRemember}
              color="primary"
            >
              <span className="text-sm text-gray-600 dark:text-gray-300">
                {t('signin.rememberMe')}
              </span>
            </Checkbox>
            <Button
              type="submit"
              isDisabled={loadingBtn}
              className={`mt-1 ${authPrimaryButton}`}
              startContent={
                loadingBtn ? (
                  <Loader2
                    className="h-5 w-5 shrink-0 animate-spin"
                    aria-hidden
                  />
                ) : undefined
              }
            >
              {loadingBtn ? t('signin.sending') : t('signin.sendCode')}
            </Button>
          </form>
        )}

        {/* Sign in with Google */}
        {process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID && googleMode !== 'none' && (
          <>
            <div className="my-6 flex items-center gap-3">
              <div className="h-px flex-1 bg-gray-200 dark:bg-white/10" />
              <span className="text-xs font-medium uppercase tracking-wider text-gray-400">
                {t('signin.or')}
              </span>
              <div className="h-px flex-1 bg-gray-200 dark:bg-white/10" />
            </div>
            {googleMode === 'browser' && (
              <GoogleSignInButton
                onCredential={(token) => loginWithGoogle(token)}
                locale={lang}
                disabled={googleLoading || loadingBtn}
              />
            )}
            {googleMode === 'app-native' && (
              <AppGoogleButton
                label={t('signin.googleApp')}
                disabled={googleLoading || loadingBtn}
                onClick={() => requestNativeGoogleSignIn()}
              />
            )}
            {googleMode === 'app-browser' && (
              <>
                <AppGoogleButton
                  label={t('signin.googleBrowser')}
                  disabled={googleLoading || loadingBtn}
                  href="/signin/google-app"
                />
                <p className="mt-2 text-center text-xs text-gray-500">
                  {t('signin.googleBrowserHint')}
                </p>
              </>
            )}
            {googleLoading && (
              <p className="mt-2 flex items-center justify-center gap-2 text-sm text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                {t('signin.signingIn')}
              </p>
            )}
          </>
        )}
      </AuthShell>
      <Modal
        isOpen={!!googleChoice}
        onOpenChange={(open) => !open && setGoogleChoice(null)}
        size="md"
      >
        <ModalContent>
          <ModalBody className="gap-3 py-6">
            <h2 className="text-lg font-semibold">
              {t('signin.googleChooseTitle')}
            </h2>
            <p className="text-sm text-gray-500">
              {t('signin.googleChooseHint', {
                email: googleChoice?.email || ''
              })}
            </p>
            <div className="flex flex-col gap-2">
              {googleChoice?.companies.map((c) => (
                <button
                  key={`${c.orgId}-${c.userId}`}
                  type="button"
                  disabled={googleLoading}
                  onClick={() =>
                    googleChoice &&
                    loginWithGoogle(googleChoice.idToken, c.orgId)
                  }
                  className="flex items-center gap-3 rounded-xl border border-gray-200 p-3 text-left transition hover:border-indigo-300 hover:bg-indigo-50/50 disabled:opacity-60 dark:border-gray-700 dark:hover:bg-indigo-950/30"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 font-bold text-indigo-700 dark:bg-indigo-900 dark:text-indigo-200">
                    {c.companyName.trim().charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-gray-800 dark:text-gray-100">
                      {c.companyName}
                    </span>
                    <span className="block truncate text-xs text-gray-500">
                      {c.fullName ? `${c.fullName} · ` : ''}
                      {c.userId}
                    </span>
                  </span>
                  {c.pending && (
                    <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                      {t('signin.googlePending')}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </ModalBody>
        </ModalContent>
      </Modal>

      {/* OTP Modal */}
      <Modal
        backdrop="blur"
        size="2xl"
        isOpen={otpPopUp}
        onOpenChange={setOtpPopUp}
        hideCloseButton
        className="w-full max-w-[450px]"
      >
        <ModalContent>
          {(onClose: any) => (
            <>
              <ModalBody>
                <div className="flex flex-col items-center justify-center gap-4 p-4">
                  <AppLogo variant="product" size={56} />
                  <p className="text-center text-black dark:text-white">
                    {secondMethod === 'APP'
                      ? t('signin.appTitle')
                      : t('signin.otpTitle')}
                  </p>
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
                  {secondMethod === 'APP' ? (
                    secondCanEmail && (
                      <button
                        type="button"
                        onClick={sendEmailInstead}
                        disabled={mloading}
                        className="text-[14px] text-primary underline"
                      >
                        {mloading
                          ? t('common.loading')
                          : t('signin.emailInstead')}
                      </button>
                    )
                  ) : (
                    <p className="flex items-center justify-center text-[14px] text-black dark:text-white">
                      {t('signin.notReceived')}
                      {attempt <= 0 ? (
                        <div
                          className="ml-2 cursor-pointer text-primary underline"
                          onClick={resendOtp}
                        >
                          {t('signin.resend')}
                        </div>
                      ) : (
                        <span
                          onClick={resendOtp}
                          className="ml-2 cursor-pointer text-primary underline"
                        >
                          {mloading ? (
                            <span className="flex items-center gap-2">
                              <Loader2
                                className="h-4 w-4 shrink-0 animate-spin text-blue-600"
                                aria-hidden
                              />
                              {t('common.loading')}
                            </span>
                          ) : (
                            t('signin.resend')
                          )}
                        </span>
                      )}
                    </p>
                  )}
                </div>
              </ModalBody>
            </>
          )}
        </ModalContent>
      </Modal>

      {/* Forgot Password Modal */}
      <Modal
        backdrop="blur"
        size="2xl"
        isOpen={forgotPasswordModalOpen}
        onOpenChange={setForgotPasswordModalOpen}
        hideCloseButton
        className="w-full max-w-[450px]"
      >
        <ModalContent>
          {(onClose: any) => (
            <>
              <ModalBody>
                <div className="flex flex-col items-center justify-center gap-4">
                  <p className="text-lg font-bold text-black dark:text-white">
                    {t('signin.forgotTitle')}
                  </p>
                </div>
                <div className="flex flex-col items-center justify-center gap-4">
                  <p className="font-lg text-[14px] text-black dark:text-white">
                    {t('signin.forgotHint')}
                  </p>
                </div>
                <Input
                  label={t('signin.idOrEmail')}
                  value={id}
                  onChange={handleUserId}
                  type="text"
                  size="md"
                  required
                  className="rounded-medium focus:ring-2 focus:ring-blue-500 dark:border dark:bg-background"
                />
                <Button
                  color="primary"
                  size="lg"
                  className="mb-4 h-10 w-full rounded-lg py-3 font-semibold"
                  onClick={handleContinueForgotPassword}
                >
                  {forgotResendLoading ? (
                    <div
                      className="h-4 w-4 animate-spin rounded-full border-b-2 border-blue-600"
                      aria-hidden
                    />
                  ) : (
                    t('common.continue')
                  )}
                </Button>
              </ModalBody>
            </>
          )}
        </ModalContent>
      </Modal>

      {/* Enter new password modal (after OTP verified in forgot flow) */}
      <Modal
        backdrop="blur"
        size="2xl"
        isOpen={newPasswordModalOpen}
        onOpenChange={setNewPasswordModalOpen}
        className="w-full max-w-[450px]"
      >
        <ModalContent>
          {(onClose: any) => (
            <>
              <ModalBody className="pb-6 pt-6">
                {/* A real form: Enter saves, and new-password fields keep the browser from
                    filling in a saved (old) password that the page cannot see */}
                <form
                  noValidate
                  className="flex flex-col gap-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!isUpdatingPassword) handleSubmitNewPassword();
                  }}
                >
                  <div>
                    <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                      {t('signin.changeTitle')}
                    </h2>
                    <p className="mt-1 text-sm leading-6 text-gray-500 dark:text-gray-400">
                      {isForcedPasswordChange
                        ? t('signin.forcedHint')
                        : t('signin.updateHint')}
                    </p>
                  </div>
                  {/* the account, for password managers */}
                  <input
                    type="text"
                    name="username"
                    autoComplete="username"
                    value={id}
                    readOnly
                    hidden
                  />
                  <div className="flex flex-col gap-2">
                    <Input
                      label={t('signin.newPassword')}
                      name="new-password"
                      type={isNewPasswordVisible ? 'text' : 'password'}
                      autoComplete="new-password"
                      isRequired
                      classNames={authInputClassNames}
                      value={newPassword}
                      onValueChange={setNewPassword}
                      isInvalid={
                        newPasswordTried && !passwordMeetsRules(newPassword)
                      }
                      endContent={
                        <button
                          type="button"
                          onClick={() =>
                            setIsNewPasswordVisible(!isNewPasswordVisible)
                          }
                          aria-label={
                            isNewPasswordVisible
                              ? t('common.hidePassword')
                              : t('common.showPassword')
                          }
                          className="text-gray-400 hover:text-gray-600"
                        >
                          {isNewPasswordVisible ? (
                            <EyeOffIcon className="h-5 w-5" />
                          ) : (
                            <Eye className="h-5 w-5" />
                          )}
                        </button>
                      }
                    />
                    <PasswordRules
                      password={newPassword}
                      showMissing={newPasswordTried}
                    />
                  </div>
                  <Input
                    label={t('signin.confirmPassword')}
                    name="confirm-password"
                    type={isNewPasswordVisible ? 'text' : 'password'}
                    autoComplete="new-password"
                    isRequired
                    classNames={authInputClassNames}
                    value={confirmPassword}
                    onValueChange={setConfirmPassword}
                    isInvalid={
                      (newPasswordTried || confirmPassword.length > 0) &&
                      confirmPassword !== newPassword &&
                      (newPasswordTried ||
                        confirmPassword.length >= newPassword.length)
                    }
                    errorMessage={t('common.passwordsMismatch')}
                  />
                  <Button
                    type="submit"
                    isDisabled={isUpdatingPassword}
                    className={`mt-1 ${authPrimaryButton}`}
                    startContent={
                      isUpdatingPassword ? (
                        <Loader2
                          className="h-5 w-5 shrink-0 animate-spin"
                          aria-hidden
                        />
                      ) : undefined
                    }
                  >
                    {t('signin.saveNewPassword')}
                  </Button>
                </form>
              </ModalBody>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  );
};

export default Signin;

/** Google-style button used inside the mobile app, where Google's own button cannot sign in. */
function AppGoogleButton({
  label,
  disabled,
  onClick,
  href
}: {
  label: string;
  disabled?: boolean;
  onClick?: () => void;
  href?: string;
}) {
  const className =
    'flex h-11 w-full items-center justify-center gap-3 rounded-md border border-gray-300 bg-white text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-60 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100';
  const logo = (
    <svg aria-hidden viewBox="0 0 48 48" className="h-5 w-5">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
  if (href)
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener"
        aria-disabled={disabled}
        className={
          className + (disabled ? ' pointer-events-none opacity-60' : '')
        }
      >
        {logo}
        {label}
      </a>
    );
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={className}
    >
      {logo}
      {label}
    </button>
  );
}
