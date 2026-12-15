// ihttp.ts
import { installMock } from '@/lib/mock';
import { sharedRequest } from '@/lib/sharedRequest';
import { viaBootstrap } from '@/lib/api/bootstrap';
import axios, {
  AxiosError,
  AxiosResponse,
  InternalAxiosRequestConfig
} from 'axios';
import toast from 'react-hot-toast';
import { api } from '@/features/auth/api/inteceptor';

let session: any = '';
let token: string | null = null;

// LMS API
export const API_URL = process.env.API_URL;
// Create an Axios instance with a base URL
const ihttps = installMock(
  axios.create({
    baseURL: API_URL
  })
);

export async function getListUsers() {
  const tid = localStorage.getItem('tid');
  return api.get(`/api/v1/auth/list-users`, {
    headers: {
      Authorization: `Bearer ${tid}`,
      'Content-Type': 'application/json'
    }
  });
}
// HR: approve a sign-up request in one step. The server creates the employee and the
// login together, so a failure leaves neither half-done.
export async function approveSignupRequest(employee: Record<string, any>) {
  const token = localStorage.getItem('tid');
  return api.post('/api/v1/auth/approve-request', employee, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
  });
}
/** One item of a batch reply, in request order: { id, ok, error, result? }. */
export type BatchResult<T = any> = {
  id: string;
  ok: boolean;
  error: string | null;
  result?: T;
};

// HR: approve several sign-up requests in one call (each on its own; one failure does not stop the rest)
export async function approveSignupRequests(employees: Record<string, any>[]) {
  const token = localStorage.getItem('tid');
  return api.post<{ payload: BatchResult[]; message: string }>(
    '/api/v1/auth/approve-requests',
    employees,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    }
  );
}
// HR: reject a sign-up request or remove an account's access
export async function removeUserRequest(login_id: string) {
  const token = localStorage.getItem('tid');
  return api.delete(
    `/api/v1/auth/remove-request/${encodeURIComponent(login_id)}`,
    {
      headers: {
        Authorization: `Bearer ${token}`
      }
    }
  );
}
//Remove-auth
export async function removeAuth(login_id: string) {
  const token = localStorage.getItem('tid');
  return api.delete(
    `/api/v1/auth/remove-auth/${encodeURIComponent(login_id)}`,
    {
      headers: {
        Authorization: `Bearer ${token}`
      }
    }
  );
}

// HR: issue a temporary password (emailed to the employee; also unlocks the account)
export async function resetUserPassword(userId: string) {
  const token = localStorage.getItem('tid');
  return api.post(
    `/api/v1/auth/admin/reset-password/${encodeURIComponent(userId)}`,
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
  return api.get(`/api/v1/auth/users/${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
}

// Function to get session data from the API
export async function getSession() {
  try {
    const tid = localStorage.getItem('tid');
    // signed out (sign-in and sign-up pages): no session, and nothing wrong
    if (!tid) return null;
    // several components ask for the session while a page loads: the page load's
    // /v1/me/bootstrap answers them; later, one /v1/session request per token, shared for 10 s
    return await viaBootstrap('session', () =>
      sharedRequest(
        `session:${tid}`,
        () =>
          api.get(`/api/v1/session`, {
            headers: {
              Authorization: `Bearer ${tid}`,
              'Content-Type': 'application/json'
            }
          }),
        10_000
      )
    );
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

// A page fires several requests at once; only the first 401 should redirect.
let redirectingToSignin = false;

// Response error interceptor
async function responseErrorInterceptor({ response }: AxiosError) {
  if (response?.status === 401 && !redirectingToSignin) {
    redirectingToSignin = true;
    // Drop the rejected token so the sign-in page starts clean, then go there without a popup.
    token = null;
    for (const key of ['tid', 'authToken', 'access']) {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    }
    window.location.replace('/signin');
  }
  return Promise.reject(response);
}

// Set up interceptors
ihttps.interceptors.request.use(requestInterceptor);
ihttps.interceptors.response.use(responseInterceptor, responseErrorInterceptor);

export default ihttps;

/* how to call */
