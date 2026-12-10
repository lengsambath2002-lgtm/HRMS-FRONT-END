import axios from 'axios';
import ihttps from './ihttp';
import ihttp, { api } from './BizWeb/inteceptor';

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
  // The ihttps interceptor will automatically add the Authorization header
  // So we don't need to pass it here
  return ihttps.get('/summary/logInUser');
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
