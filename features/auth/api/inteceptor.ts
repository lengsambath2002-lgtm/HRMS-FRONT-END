// ** HRMS backend API clients (auth, session, sign-up and LMS endpoints)
import { installMock } from '@/lib/mock';
import axios, {
  AxiosError,
  AxiosResponse,
  InternalAxiosRequestConfig
} from 'axios';
export const API_URL = process.env.apiUrl;
// Always use IP address for local API (attendance check-in/check-out)
export const LOCAL_API_URL = process.env.LOCAL_API_URL;
let token: any;
if (typeof window !== 'undefined') {
  // token = localStorage.getItem('tid')
}
const ihttp = installMock(
  axios.create({
    baseURL: API_URL
  })
);

export const api = installMock(
  axios.create({
    baseURL: API_URL
  })
);

export const api_local = installMock(
  axios.create({
    baseURL: LOCAL_API_URL
  })
);

async function requestInterceptor(config: InternalAxiosRequestConfig) {
  if (!token) {
    return Promise.reject('missing access token');
  }
  config.headers['Authorization'] = `Bearer ${token}`;
  config.headers['Content-Type'] = 'application/json';
  return config;
}

async function requestInterceptorFormData(config: InternalAxiosRequestConfig) {
  if (!token) {
    return Promise.reject('missing access token');
  }
  config.headers['Authorization'] = `Bearer ${token}`;
  config.headers['Content-Type'] = 'multipart/form-data';
  return config;
}

async function responseInterceptor(value: AxiosResponse<any, any>) {
  return value;
}

async function responseErrorInterceptor({ status, code, ...err }: AxiosError) {
  const isNotWorkError = code == 'ERR_NETWORK';
  if (isNotWorkError) {
    try {
      window.location.pathname = '/offline';
    } catch {}
  }
  return Promise.reject({ ...err, status, code });
}

ihttp.interceptors.request.use(requestInterceptor);
ihttp.interceptors.response.use(responseInterceptor, responseErrorInterceptor);

export const ihttpFormData = installMock(
  axios.create({
    baseURL: API_URL
  })
);

ihttpFormData.interceptors.request.use(requestInterceptorFormData);
ihttpFormData.interceptors.response.use(
  responseInterceptor,
  responseErrorInterceptor
);
export default ihttp;
