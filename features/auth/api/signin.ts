import { api } from '@/features/auth/api/inteceptor';

export const login = (form: any) => {
  return api.post(`/api/v1/auth/send-otp`, form).catch((error) => {
    throw error;
  });
};

export const authorized = (form: any) => {
  return api.post(`/api/v1/auth/verify`, form).catch((error) => {
    throw error;
  });
};

// Second sign-in step with an authenticator app code (after the password or Google)
export const totpVerify = (form: {
  userId: string;
  useInttId?: string;
  code: string;
}) => api.post(`/api/v1/auth/totp/verify`, form);

// Sign in with a Google ID token (verified by the backend)
export const googleSignIn = (form: { idToken: string; useInttId?: string }) => {
  return api.post(`/api/v1/auth/google`, form);
};

export const credentials = (form: any) => {
  return api.post(`/api/v1/auth/credentials`, form).catch((error) => {
    throw error;
  });
};

// Locked accounts of the signed-in HR admin's company
export const getLockAccount = () => {
  const token = localStorage.getItem('tid');
  return api.get(`/api/v1/auth/lock-account`, {
    headers: { Authorization: `Bearer ${token}` }
  });
};

export const resetAuthCount = (userId: string) => {
  const token = localStorage.getItem('tid');
  return api.delete(`/api/v1/auth/reset-lock/${encodeURIComponent(userId)}`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
};

// HR: unlock several accounts in one call; payload lists { id, ok, error } per user ID
export const resetAuthCounts = (userIds: string[]) => {
  const token = localStorage.getItem('tid');
  return api.post(`/api/v1/auth/reset-locks`, userIds, {
    headers: { Authorization: `Bearer ${token}` }
  });
};

// Signed in only: answers for your own account (or HR about their own company)
export const isAccountSync = (userId: string, useInttId?: string) => {
  return api.get(`/api/v1/empl/account/${encodeURIComponent(userId)}`, {
    params: useInttId ? { useInttId } : undefined,
    headers: { Authorization: `Bearer ${localStorage.getItem('tid')}` }
  });
};

export const detailUser = (userId: string, useInttId?: string) => {
  return api.get(`/api/v1/auth/users/${encodeURIComponent(userId)}`, {
    params: useInttId ? { useInttId } : undefined
  });
};

export const updateNewPassword = async (
  userId: any,
  useInttId: any,
  newPassword: any,
  token: any
) => {
  try {
    const res = await api.put(
      '/api/v1/auth/new-password',
      {
        userId,
        useInttId,
        newPassword
      },
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );
    return res.data;
  } catch (error) {
    throw error;
  }
};
//for forgot password
export const forgotPassword = async (form: any) => {
  return api.post(`/api/v1/auth/forgot-password`, form).catch((error) => {
    throw error;
  });
};

// confirm OTP for forgot-password flow (step 2)
export const otpConfirm = async (form: {
  userId: string;
  useInttId?: string; // optional: the backend finds the company from the login ID
  otpCode: string;
}) => {
  return api.post(`/api/v1/auth/otp-confirm`, form).catch((error) => {
    throw error;
  });
};

//reset password (step 3: after otp-confirm)
export const resetPassword = async (form: {
  userId: string;
  useInttId?: string;
  newPassword: string;
}) => {
  return api
    .post(`/api/v1/auth/reset-password`, {
      userId: form.userId,
      useInttId: form.useInttId,
      newPassword: form.newPassword
    })
    .catch((error) => {
      throw error;
    });
};
