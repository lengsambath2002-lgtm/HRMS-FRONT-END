import axios from 'axios';
import ihttp, { api } from './inteceptor';
import { headers } from 'next/headers';
import toast from 'react-hot-toast';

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

export const incrementAuthCount = (form: any) => {
  return api.post(`/api/v1/auth/lock-count`, form).catch((error) => {
    throw error;
  });
};

export const credentials = (form: any) => {
  return api.post(`/api/v1/auth/credentials`, form).catch((error) => {
    throw error;
  });
};

// login with social
export const social = (form: any) => {
  return api.post(`/api/v1/auth/social`, form).catch((error) => {
    throw error;
  });
};

export const checkAuthCountById = (userId: any, useInttId: any) => {
  return api
    .get(`/api/v1/auth/lock-count/${userId}/${useInttId}`)
    .catch((error) => {
      throw error;
    });
};
export const getLockAccount = (appId: string, useInttId: string) => {
  return api.get(`/api/v1/auth/lock-account/${appId}/${useInttId}`);
};

export const resetAuthCount = (userId: string, useInttId: string) => {
  const token = localStorage.getItem('tid');
  return api.delete(`/api/v1/auth/reset-lock/${userId}/${useInttId}`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
};

export const isAccountSync = (userId: any, useInttId: any) => {
  return api.get(`/api/v1/empl/account/${userId}/${useInttId}`);
};

// check email is synchronize
export const isAccountSyncEml = async (eml: any, useInttId: any) => {
  return api.get(`/api/v1/empl/account/${useInttId}`, {
    params: {
      eml: eml
    }
  });
};

export const detailUser = (userId: any, useInttId: any) => {
  return api.get(`/api/v1/auth/users/${userId}/${useInttId}`);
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
export const getAppsList = async (
  userId: string,
  inttId: string,
  token: string
) => {
  return await api.get(`/api/v1/app/list-app/${userId}/${inttId}`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
};
export const requestAppAccess = async (
  appId: string,
  useInttId: string,
  userId: string
) => {
  try {
    const res = await api.post(
      '/api/v1/auth/request',
      {
        appId,
        useInttId,
        userId
      },
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        }
      }
    );
    return res.data;
  } catch (error) {
    toast.error('Failed to request access');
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
  useInttId: string;
  otpCode: string;
}) => {
  return api.post(`/api/v1/auth/otp-confirm`, form).catch((error) => {
    throw error;
  });
};

//reset password (step 3: after otp-confirm)
export const resetPassword = async (form: {
  userId: string;
  useInttId: string;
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
