'use client';
import React, { useState, useEffect, useRef } from 'react';
import {
  Input,
  Button,
  Checkbox,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter
} from '@nextui-org/react';
import { useUserSession } from '@/features/auth/api/UserSession';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { useDispatch } from 'react-redux';
import { ButtonSpinner } from '@/components/ui/button';
import CodeInput from '@/features/auth/components/CodeInput';
import { Key, Lock1, MobileProgramming, Sms } from 'iconsax-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import PasswordField from '@/features/auth/components/PasswordField';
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
import AuthShell, {
  PasswordRules,
  authInputClassNames,
  authLinkClass,
  authPrimaryButton,
  passwordMeetsRules
} from '@/features/auth/components/AuthShell';
import { getSetupStatus } from '@/features/employees/api/management';
import { showToast } from '@/features/leave/api/leaveManage';

/** Platform admins start on Companies, their main job; everyone else on Summary. */
const homeAfterSignIn = (session: any) =>
  session?.platformAdmin ? '/platform/companies' : '/';

const Signin = () => {
  const { t, lang } = useI18n();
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
  const [mloading, setMLoading] = useState(false);
  const [isOtpVerifying, setIsOtpVerifying] = useState(false);
  // the last wrong code's message, shown under the code boxes (cleared as soon as the code changes)
  const [otpError, setOtpError] = useState('');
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
        clearPins();
        setOtpPopUp(true);
        setLoadingBtn(false);
      } else {
        toast.error(t('signin.serverError'));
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
    setOtpError('');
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
    setOtpError('');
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
          toast.success(t('signin.otpVerified'));
        } else {
          setIsOtpVerifying(false);
          isVerificationBlocked.current = false;
          setLastOtpSubmitted('');
          toast.error(resData?.message || t('signin.otpVerifyFailed'));
          setOtpError(resData?.message || t('signin.otpVerifyFailed'));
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
        toast.success(response.data.message);
        setOtpPopUp(false);
        setIsOtpVerifying(false);
        router.push(homeAfterSignIn(sessionData));
      } else {
        setIsOtpVerifying(false);
        toast.error(response.data.message);
        setOtpError(response.data.message || t('signin.otpVerifyFailed'));
      }
    } catch (error: any) {
      setIsOtpVerifying(false);
      isVerificationBlocked.current = false;
      setLastOtpSubmitted(''); // Reset to allow re-submission after error
      toast.error(
        `${error.response?.data?.message || t('signin.otpVerifyFailed')}`
      );
      setOtpError(error.response?.data?.message || t('signin.otpVerifyFailed'));

      // Clear fields only if OTP came from paste, keep fields if typed
      if (isFromPaste.current) {
        setPinValues(['', '', '', '', '', '']);
        previousPinValuesRef.current = ['', '', '', '', '', ''];
        currentInputRef.current = ['', '', '', '', '', ''];
      }
    }
  };

  // Handle OTP Input Change: one field (OtpInput) holding the 6 digits
  const handleOtpChange = (code: string) => {
    const previous = pinValues.join('');
    if (code !== previous) setOtpError('');
    // If user is clearing digits, reset the verification state to allow new input
    if (code.length < previous.length) {
      setIsOtpVerifying(false);
      isVerificationBlocked.current = false;
    } else if (isOtpVerifying || isVerificationBlocked.current) {
      // Don't allow input changes while OTP verification is in progress
      return;
    }
    const newPinValues = Array.from({ length: 6 }, (_, i) => code[i] ?? '');
    setPinValues(newPinValues);
    previousPinValuesRef.current = [...newPinValues];
    currentInputRef.current = [...newPinValues];
    // Several digits at once: the code was pasted (or filled in by the phone)
    isFromPaste.current = code.length - previous.length > 1;
    if (/^\d{6}$/.test(code)) {
      // Clear any existing timeout
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
      // Set a new timeout to debounce rapid changes
      debounceTimeoutRef.current = setTimeout(() => {
        handleOtpVerify(code);
      }, 300);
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
    setOtpError('');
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
                ? t('signin.otpFailed')
                : t('signin.serverError'))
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
              ? t('signin.otpFailed')
              : t('signin.notRegistered'))
        );
      });
  };

  // Store the session returned by the backend and go to the dashboard
  const completeLogin = (sessionData: any) => {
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
        toast(response.data.message || t('signin.setNewPassword'));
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
      toast.error(t('signin.sessionExpired'));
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
      toast.error(err?.response?.data?.message || t('signin.updateFailed'));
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
          setOtpError('');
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

  const spinner = <ButtonSpinner className="h-5 w-5" />;
  const modalClassNames = {
    closeButton:
      'top-3 right-3 h-10 w-10 flex items-center justify-center rounded-lg text-secondary-fg hover:bg-gray-100 dark:hover:bg-white/5 data-[focus-visible=true]:ring-2 data-[focus-visible=true]:ring-ring',
    header: 'flex flex-col gap-1 px-4 pt-5 pb-0 pr-14 sm:px-6',
    body: 'px-4 py-4 sm:px-6',
    footer: 'px-4 pb-5 pt-0 sm:px-6'
  };

  return (
    <>
      <AuthShell
        title={t('signin.title')}
        subtitle={t('signin.subtitle')}
        footer={
          <>
            {t('signin.noAccount')}{' '}
            <Link href="/signup" className={authLinkClass}>
              {t('signin.createAccount')}
            </Link>
          </>
        }
      >
        {/* Password / email-code switch (Radix tabs: arrow keys, roles) */}
        <Tabs
          value={showOtpTab ? 'otp' : 'password'}
          onValueChange={(v) =>
            (v === 'otp') !== showOtpTab && handleLoginIdClick()
          }
        >
          <TabsList
            aria-label={t('signin.methodLabel')}
            className="grid min-h-12 w-full grid-cols-2 rounded-xl p-1"
          >
            <TabsTrigger
              value="password"
              className="min-h-10 rounded-lg text-sm font-semibold"
            >
              {t('signin.password')}
            </TabsTrigger>
            <TabsTrigger
              value="otp"
              className="min-h-10 rounded-lg text-sm font-semibold"
            >
              {t('signin.emailCodeTab')}
            </TabsTrigger>
          </TabsList>

          {!showOtpTab ? (
            // Password Login Form
            <TabsContent value="password" className="mt-6">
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
                <div className="flex flex-col gap-1">
                  <PasswordField
                    label={t('signin.password')}
                    autoComplete="current-password"
                    isRequired
                    validationBehavior="aria"
                    isInvalid={tried && !password}
                    errorMessage={t('signin.passwordRequired')}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-x-3">
                    <Checkbox
                      size="sm"
                      isSelected={rememberMe}
                      onValueChange={onChangeRemember}
                      color="primary"
                      classNames={{ base: 'min-h-10' }}
                    >
                      <span className="text-sm text-secondary-fg">
                        {t('signin.rememberMe')}
                      </span>
                    </Checkbox>
                    <button
                      type="button"
                      className={`min-h-10 text-sm ${authLinkClass}`}
                      onClick={handleForgotPassword}
                    >
                      {t('signin.forgot')}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  isDisabled={loadingBtn}
                  aria-busy={loadingBtn || undefined}
                  className={authPrimaryButton}
                  startContent={loadingBtn ? spinner : undefined}
                >
                  {loadingBtn ? t('signin.signingIn') : t('signin.signIn')}
                </Button>
              </form>
            </TabsContent>
          ) : (
            // OTP Login Form
            <TabsContent value="otp" className="mt-6">
              <form
                className="flex flex-col gap-4"
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!id.trim()) return setTried(true);
                  if (!loadingBtn) sendOtpCode();
                }}
              >
                <div className="flex items-start gap-3 rounded-xl bg-primary-soft p-3.5 text-sm leading-6 text-secondary-fg">
                  <Sms
                    size={20}
                    variant="Bulk"
                    color="currentColor"
                    aria-hidden
                    className="mt-0.5 shrink-0 text-primary-text"
                  />
                  <p>{t('signin.emailCodeHint')}</p>
                </div>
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
                <Checkbox
                  size="sm"
                  isSelected={rememberMe}
                  onValueChange={onChangeRemember}
                  color="primary"
                  classNames={{ base: 'min-h-10 -mt-1' }}
                >
                  <span className="text-sm text-secondary-fg">
                    {t('signin.rememberMe')}
                  </span>
                </Checkbox>
                <Button
                  type="submit"
                  isDisabled={loadingBtn}
                  aria-busy={loadingBtn || undefined}
                  className={authPrimaryButton}
                  startContent={loadingBtn ? spinner : undefined}
                >
                  {loadingBtn ? t('signin.sending') : t('signin.sendCode')}
                </Button>
              </form>
            </TabsContent>
          )}
        </Tabs>

        {/* Sign in with Google */}
        {process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID && googleMode !== 'none' && (
          <>
            <div className="my-6 flex items-center gap-3">
              <div aria-hidden className="h-px flex-1 bg-border" />
              <span className="text-xs font-medium uppercase text-muted-foreground">
                {t('signin.or')}
              </span>
              <div aria-hidden className="h-px flex-1 bg-border" />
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
                <p className="mt-2 text-center text-xs text-muted-foreground">
                  {t('signin.googleBrowserHint')}
                </p>
              </>
            )}
            {googleLoading && (
              <p
                role="status"
                className="mt-2 flex items-center justify-center gap-2 text-sm text-muted-foreground"
              >
                <ButtonSpinner />
                {t('signin.signingIn')}
              </p>
            )}
          </>
        )}
      </AuthShell>

      {/* Google account in several companies: choose one */}
      <Modal
        isOpen={!!googleChoice}
        onOpenChange={(open) => !open && setGoogleChoice(null)}
        size="md"
        placement="auto"
        scrollBehavior="inside"
        classNames={modalClassNames}
      >
        <ModalContent>
          <ModalHeader>
            <h2 className="text-lg font-semibold text-foreground">
              {t('signin.googleChooseTitle')}
            </h2>
            <p className="text-sm font-normal text-muted-foreground">
              {t('signin.googleChooseHint', {
                email: googleChoice?.email || ''
              })}
            </p>
          </ModalHeader>
          <ModalBody>
            <ul className="flex flex-col gap-2">
              {googleChoice?.companies.map((c) => (
                <li key={`${c.orgId}-${c.userId}`}>
                  <button
                    type="button"
                    disabled={googleLoading}
                    onClick={() =>
                      googleChoice &&
                      loginWithGoogle(googleChoice.idToken, c.orgId)
                    }
                    className="flex w-full items-center gap-3 rounded-lg border border-border p-3 text-left transition-colors duration-150 hover:border-indigo-300 hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                  >
                    <span
                      aria-hidden
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft font-bold text-primary-text"
                    >
                      {c.companyName.trim().charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-semibold text-foreground">
                        {c.companyName}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {c.fullName ? `${c.fullName} · ` : ''}
                        {c.userId}
                      </span>
                    </span>
                    {c.pending && (
                      <span className="shrink-0 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning-text">
                        {t('signin.googlePending')}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </ModalBody>
        </ModalContent>
      </Modal>

      {/* One-time code: email code sign-in, platform-admin second step, forgot password */}
      <Modal
        size="md"
        isOpen={otpPopUp}
        onOpenChange={setOtpPopUp}
        placement="auto"
        scrollBehavior="inside"
        classNames={modalClassNames}
      >
        <ModalContent>
          {(onClose: () => void) => (
            <>
              <ModalHeader className="items-center pr-4 text-center sm:pr-6">
                <DialogIcon>
                  {secondMethod === 'APP' ? (
                    <MobileProgramming
                      size={26}
                      variant="Bulk"
                      color="currentColor"
                    />
                  ) : (
                    <Sms size={26} variant="Bulk" color="currentColor" />
                  )}
                </DialogIcon>
                <h2 className="mt-3 text-xl font-semibold leading-snug text-foreground">
                  {secondMethod === 'APP'
                    ? t('signin.appShort')
                    : t('signin.otpTitle')}
                </h2>
                <p className="text-sm font-normal leading-6 text-muted-foreground">
                  {secondMethod === 'APP'
                    ? t('signin.appHint')
                    : t('signin.otpHint')}
                </p>
              </ModalHeader>
              <ModalBody className="gap-3">
                <CodeInput
                  key={pinInputKey}
                  value={pinValues.join('')}
                  onChange={handleOtpChange}
                  label={
                    secondMethod === 'APP'
                      ? t('twofa.codeLabel')
                      : t('signin.codeLabel')
                  }
                  hideLabel
                  centered
                  errorMessage={otpError || undefined}
                  description={
                    isOtpVerifying ? (
                      <span className="inline-flex items-center gap-2">
                        <ButtonSpinner />
                        {t('signin.verifying')}
                      </span>
                    ) : undefined
                  }
                  autoFocus
                />
                <div
                  aria-live="polite"
                  className="flex flex-wrap items-center justify-center gap-x-2 text-sm text-secondary-fg"
                >
                  {secondMethod === 'APP' ? (
                    secondCanEmail && (
                      <button
                        type="button"
                        onClick={sendEmailInstead}
                        disabled={mloading}
                        className={`inline-flex min-h-10 items-center gap-2 text-center text-sm ${authLinkClass}`}
                      >
                        {mloading && <ButtonSpinner />}
                        {mloading
                          ? t('common.loading')
                          : t('signin.emailInstead')}
                      </button>
                    )
                  ) : (
                    <>
                      <span>{t('signin.notReceived')}</span>
                      <button
                        type="button"
                        onClick={resendOtp}
                        disabled={mloading}
                        className={`inline-flex min-h-10 items-center gap-2 text-sm ${authLinkClass}`}
                      >
                        {mloading && <ButtonSpinner />}
                        {mloading ? t('common.loading') : t('signin.resend')}
                      </button>
                    </>
                  )}
                </div>
              </ModalBody>
              <ModalFooter className="justify-center border-t border-border pt-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex min-h-10 items-center rounded-lg px-2 text-sm font-medium text-secondary-fg hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {t('signin.backToSignIn')}
                </button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>

      {/* Forgot Password Modal */}
      <Modal
        size="md"
        isOpen={forgotPasswordModalOpen}
        onOpenChange={setForgotPasswordModalOpen}
        placement="auto"
        scrollBehavior="inside"
        classNames={modalClassNames}
      >
        <ModalContent>
          {(onClose: () => void) => (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                if (!forgotResendLoading) handleContinueForgotPassword();
              }}
            >
              <ModalHeader>
                <DialogIcon>
                  <Key size={26} variant="Bulk" color="currentColor" />
                </DialogIcon>
                <h2 className="mt-3 text-xl font-semibold leading-snug text-foreground">
                  {t('signin.forgotTitle')}
                </h2>
                <p className="text-sm font-normal leading-6 text-muted-foreground">
                  {t('signin.forgotHint')}
                </p>
              </ModalHeader>
              <ModalBody>
                <Input
                  label={t('signin.idOrEmail')}
                  value={id}
                  onChange={handleUserId}
                  type="text"
                  autoComplete="username"
                  isRequired
                  autoFocus
                  classNames={authInputClassNames}
                />
              </ModalBody>
              <ModalFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="bordered"
                  onPress={onClose}
                  className="h-12 rounded-xl border border-input bg-background text-sm font-medium text-foreground sm:h-11"
                >
                  {t('signin.backToSignIn')}
                </Button>
                <Button
                  type="submit"
                  isDisabled={forgotResendLoading}
                  aria-busy={forgotResendLoading || undefined}
                  startContent={
                    forgotResendLoading ? <ButtonSpinner /> : undefined
                  }
                  className={`${authPrimaryButton} sm:h-11 sm:w-auto sm:px-6 sm:text-sm`}
                >
                  {t('common.continue')}
                </Button>
              </ModalFooter>
            </form>
          )}
        </ModalContent>
      </Modal>

      {/* Enter new password modal (after OTP verified in forgot flow) */}
      <Modal
        size="md"
        isOpen={newPasswordModalOpen}
        onOpenChange={setNewPasswordModalOpen}
        placement="auto"
        scrollBehavior="inside"
        classNames={modalClassNames}
      >
        <ModalContent>
          {/* A real form: Enter saves, and new-password fields keep the browser from
              filling in a saved (old) password that the page cannot see */}
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (!isUpdatingPassword) handleSubmitNewPassword();
            }}
          >
            <ModalHeader>
              <DialogIcon>
                <Lock1 size={26} variant="Bulk" color="currentColor" />
              </DialogIcon>
              <h2 className="mt-3 text-xl font-semibold leading-snug text-foreground">
                {t('signin.changeTitle')}
              </h2>
              <p className="text-sm font-normal leading-6 text-muted-foreground">
                {isForcedPasswordChange
                  ? t('signin.forcedHint')
                  : t('signin.updateHint')}
              </p>
            </ModalHeader>
            <ModalBody className="gap-4">
              {/* the account, for password managers */}
              <input
                type="text"
                name="username"
                autoComplete="username"
                value={id}
                readOnly
                hidden
              />
              <PasswordField
                label={t('signin.newPassword')}
                name="new-password"
                autoComplete="new-password"
                isRequired
                value={newPassword}
                onValueChange={setNewPassword}
                visible={isNewPasswordVisible}
                onVisibleChange={setIsNewPasswordVisible}
                isInvalid={newPasswordTried && !passwordMeetsRules(newPassword)}
              />
              <PasswordRules
                password={newPassword}
                showMissing={newPasswordTried}
              />
              <PasswordField
                label={t('signin.confirmPassword')}
                name="confirm-password"
                autoComplete="new-password"
                isRequired
                noToggle
                visible={isNewPasswordVisible}
                onVisibleChange={setIsNewPasswordVisible}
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
            </ModalBody>
            <ModalFooter>
              <Button
                type="submit"
                isDisabled={isUpdatingPassword}
                aria-busy={isUpdatingPassword || undefined}
                className={authPrimaryButton}
                startContent={isUpdatingPassword ? spinner : undefined}
              >
                {t('signin.saveNewPassword')}
              </Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>
    </>
  );
};

export default Signin;

/** Round icon at the top of the sign-in dialogs. */
function DialogIcon({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden
      className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary-text"
    >
      {children}
    </span>
  );
}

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
    'flex min-h-12 w-full items-center justify-center gap-3 rounded-lg border border-input bg-background px-4 text-sm font-medium text-foreground transition-colors duration-150 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-60 dark:hover:bg-white/5';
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
