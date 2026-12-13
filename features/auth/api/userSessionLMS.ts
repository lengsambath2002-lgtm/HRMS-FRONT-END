/** Create by sarayuth */

// useSession.ts
import { useEffect } from 'react';
import { useUserSession } from '@/features/auth/api/UserSession';
import { getSession } from '@/lib/api/ihttp'; // Import your getSession function

export const useSessionManagement = () => {
  const { setUserSession } = useUserSession();

  useEffect(() => {
    const initializeSession = async () => {
      const token = localStorage.getItem('tid');
      if (!token) {
        setUserSession(null);
        window.location.href = '/signin'; // Redirect to signin page
        return;
      }

      const sessionData = await getSession();
      if (sessionData) {
        setUserSession(sessionData); // Set the user session if available
      }
    };

    initializeSession();
  }, [setUserSession]);
};
