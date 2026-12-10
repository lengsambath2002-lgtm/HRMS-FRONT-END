// ** BizWeb-Portal API
import axios, {
  AxiosError,
  AxiosResponse,
  InternalAxiosRequestConfig
} from 'axios';
export const API_URL = process.env.apiUrl;
export const API_ADM_URL = process.env.apiAdmUrl;
// Always use IP address for local API (attendance check-in/check-out)
export const LOCAL_API_URL = process.env.LOCAL_API_URL;
let token: any;
if (typeof window !== 'undefined') {
  // token = localStorage.getItem('tid')
}
const ihttp = axios.create({
  baseURL: API_URL
});

export const api = axios.create({
  baseURL: API_URL
});

export const api_adm = axios.create({
  baseURL: API_ADM_URL
});
export const api_local = axios.create({
  baseURL: LOCAL_API_URL
});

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
      window.location.pathname = '/error';
    } catch {}
  }
  return Promise.reject({ ...err, status, code });
}

ihttp.interceptors.request.use(requestInterceptor);
ihttp.interceptors.response.use(responseInterceptor, responseErrorInterceptor);

export const ihttpFormData = axios.create({
  baseURL: API_URL
});

ihttpFormData.interceptors.request.use(requestInterceptorFormData);
ihttpFormData.interceptors.response.use(
  responseInterceptor,
  responseErrorInterceptor
);
export default ihttp;
