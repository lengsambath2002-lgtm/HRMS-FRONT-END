import axios from 'axios';
import { sharedRequest } from '@/lib/sharedRequest';
import { viaBootstrap } from '@/lib/api/bootstrap';
import ihttps from '@/lib/api/ihttp';
import ihttp, { api } from '@/features/auth/api/inteceptor';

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
  // The page load's /v1/me/bootstrap carries the same User object (its `user` part).
  const key = `logInUser:${token || localStorage.getItem('tid') || ''}`;
  return viaBootstrap('user', () =>
    sharedRequest(key, () => ihttps.get('/summary/logInUser'), 3000)
  );
};
