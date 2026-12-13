import axios from 'axios';
import { sharedRequest } from '@/lib/sharedRequest';
import ihttps from '@/lib/api/ihttp';
import ihttp, { api } from '@/features/auth/api/inteceptor';

// User login
export const authenticateUser = (
  userId: string,
  password: any,
  useInttId: any
) => {
  return api.post('/api/v1/auth/credentials', {
    userId,
    password,
    useInttId
  });
};

// // For check admin admin HR or user
// export const getLoggedInUserSummary = (token: string) => {
//   return axios.get('https://wehr.kosign.dev/api/summary/logInUser', {
//     headers: {
//       Authorization: `Bearer ${token}`,
//       Accept: '*/*'
//     }
//   });
// };

// For check admin admin HR or user
export const getLoggedInUserSummary = (token: string) => {
  // The ihttps interceptor adds the Authorization header. The header and the sidebar both ask on every
  // page load: share one request between them (short window, so profile changes still show at once).
  const key = `logInUser:${token || localStorage.getItem('tid') || ''}`;
  return sharedRequest(key, () => ihttps.get('/summary/logInUser'), 3000);
};

// Login with LMS
export const loginWithLMSApp = async (
  userId: string,
  password: string,
  useInttId: string
) => {
  const payload = {
    userId,
    password,
    useInttId
  };

  try {
    const response = await api.post('/api/v1/auth/credentials', payload);
    return response.data;
  } catch (error: any) {
    console.error('Error logging in:', error);
    throw error; // Rethrow the error to handle it in the calling function
  }
};
