import { AxiosRequestConfig } from 'axios';
import { api } from '@/features/auth/api/inteceptor';

export const sessionReq = (
  form: any,
  headers: AxiosRequestConfig['headers']
) => {
  const requestOptions: AxiosRequestConfig = {
    headers: headers
  };
  return api.post(`/api/v1/session`, form, requestOptions);
};
