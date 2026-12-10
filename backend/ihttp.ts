// ihttp.ts
import axios, {
  AxiosError,
  AxiosResponse,
  InternalAxiosRequestConfig
} from 'axios';
import toast from 'react-hot-toast';
import { api, api_adm } from './BizWeb/inteceptor';

let session: any = '';
let token: string | null = null;

// Key
export const KEY = process.env.KEY;
// LMS API
export const API_URL = process.env.API_URL;
// Create an Axios instance with a base URL
const ihttps = axios.create({
  baseURL: API_URL
});

export async function getListUsers() {
  const tid = localStorage.getItem('tid');
  return api.get('/api/v1/auth/list-users/666121c2bf39f079789ff754/UTLZ_590', {
    headers: {
      Authorization: `Bearer ${tid}`,
      'Content-Type': 'application/json'
    }
  });
}
// Assign role to user in admin
export async function AssignRoleAdmin(
  userId: string,
  use_intt_id: string,
  appId: string
) {
  const tid = localStorage.getItem('tid');
  if (!tid) {
    throw new Error('No authentication token found');
  }
  return api_adm.post(
    `/api/v1/admin/assign`,
    {
      userId: userId,
      use_intt_id: use_intt_id,
      appId: appId
    },
    {
      headers: {
        Authorization: `Bearer ${tid}`,
        'Content-Type': 'application/json'
      }
    }
  );
}
//Remove admin
export async function RemoveAdmin(
  userId: string,
  use_intt_id: string,
  appId: string
) {
  const tid = localStorage.getItem('tid');
  if (!tid) {
    throw new Error('No authentication token found');
  }
  return api_adm.put(
    `/api/v1/admin/status`,
    {
      userId: userId,
      use_intt_id: use_intt_id,
      appId: appId
    },
    {
      headers: {
        Authorization: `Bearer ${tid}`,
        'Content-Type': 'application/json'
      }
    }
  );
}
export async function approveUser(bizplay_id: string) {
  const token = localStorage.getItem('tid');
  return api.delete(
    `/api/v1/auth/approve/${bizplay_id}/666121c2bf39f079789ff754/UTLZ_590`,
    {
      headers: {
        Authorization: `Bearer ${token}`
      }
    }
  );
}
// export async function removeUserRequest1(bizplay_id: string) {
//   return ihttps.delete(
//     `https://bizweb.kosign.dev/api/v1/auth/remove-request/${bizplay_id}/665ed4e91b3c7501fff1277f/UTLZ_590`
//   );
// }
// Remove a user's BizWeb app access request so they can no longer log in
export async function removeUserRequest(bizplay_id: string) {
  const token = localStorage.getItem('tid');
  return api.delete(
    `/api/v1/auth/remove-request/${bizplay_id}/666121c2bf39f079789ff754/UTLZ_590`,
    {
      headers: {
        Authorization: `Bearer ${token}`
      }
    }
  );
}
//Remove-auth
export async function removeAuth(bizplay_id: string) {
  const token = localStorage.getItem('tid');
  return api.delete(`/api/v1/auth/remove-auth/${bizplay_id}/UTLZ_590`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
}

// HR: issue a temporary password (emailed to the employee; also unlocks the account)
export async function resetUserPassword(userId: string, useInttId = 'UTLZ_590') {
  const token = localStorage.getItem('tid');
  return api.post(
    `/api/v1/auth/admin/reset-password/${userId}/${useInttId}`,
    {},
    { headers: { Authorization: `Bearer ${token}` } }
  );
}

// Tell HR how the temporary password reached the employee
export function notifyTemporaryPassword(payload: any, userLabel?: string) {
  if (!payload?.temporaryPassword) return;
  const who = userLabel || payload.userId;
  const message = payload.emailSent
    ? `A temporary password was emailed to ${who}.`
    : `Email could not be sent. Give ${who} this temporary password: ${payload.temporaryPassword}`;
  // Keep the message on screen long enough to copy the password
  payload.emailSent
    ? toast.success(message, { duration: 6000 })
    : toast(message, { duration: 60000 });
}

export async function getUserRequestById(userId: string) {
  const token = localStorage.getItem('tid');
  return api.get(`/api/v1/auth/users/${userId}/UTLZ_590`, {
    headers: { Authorization: `Bearer ${token}` }
  });
}

// Function to get session data from the API
export async function getSession() {
  try {
    const tid = localStorage.getItem('tid');
    const key = KEY || '';
    if (!tid) {
      throw new Error('No authentication token found');
    }
    if (!key) {
      throw new Error('Key Invalid!');
    }

    //   const headers = {
    //     Authorization: `Bearer ${tid}`,
    //     'Content-Type': 'application/json'
    //   };

    //   const url = new URL('https://bizweb.kosign.dev/api/v1/session');
    //   url.searchParams.append('token', tid);
    //   url.searchParams.append('key', KEY || '');

    //   const res = await fetch(url.toString(), {
    //     headers,
    //     method: 'GET'
    //   });

    //   if (!res.ok) {
    //     if (res.status === 500) {
    //       throw new Error('Internal Server Error');
    //     }
    //     throw new Error(`HTTP error! status: ${res.status}`);
    //   }

    //   const data = await res.json();

    //   if (!data.payload) {
    //     throw new Error('Invalid session data received');
    //   }

    //   session = data.payload;
    //   return session;
    // } catch (error) {
    //   console.error(
    //     'Error fetching session:',
    //     error instanceof Error ? error.message : 'Unknown error'
    //   );
    //   // Don't show alert here - let the caller handle the error
    //   return null;
    return await api.get(`/api/v1/session`, {
      params: {
        token: tid,
        key: key
      },
      headers: {
        Authorization: `Bearer ${tid}`,
        'Content-Type': 'application/json'
      }
    });
  } catch (error) {
    console.error('Error fetching session:', error);
    return null;
  }
}

// Initialize session
export async function initializeSession() {
  if (typeof window !== 'undefined') {
    token = localStorage.getItem('tid');
    if (!token) {
      window.location.href = 'signin';
      return null; // or redirect to login
    }
    return await getSession();
  }
}

// Update the global token variable
export function updateToken(newToken: string) {
  token = newToken;
}

// Request interceptor
async function requestInterceptor(config: InternalAxiosRequestConfig) {
  if (!token) {
    return Promise.reject('Missing access token');
  }
  config.headers['Authorization'] = `Bearer ${token}`;
  config.headers['Content-Type'] = 'application/json';
  return config;
}

// Response interceptor
async function responseInterceptor(value: AxiosResponse<any, any>) {
  return value;
}

// Response error interceptor
async function responseErrorInterceptor({ response }: AxiosError) {
  if (response?.status === 401) {
    alert('Session expired. Please log in again.');
    window.location.href = '/signin';
  }
  return Promise.reject(response);
}

// Set up interceptors
ihttps.interceptors.request.use(requestInterceptor);
ihttps.interceptors.response.use(responseInterceptor, responseErrorInterceptor);

export default ihttps;

/* how to call */
