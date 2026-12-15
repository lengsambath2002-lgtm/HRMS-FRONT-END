'use client';
import { createContext, useContext, useState, useEffect } from 'react';
import { SESSION_UPDATED } from '@/lib/sessionUpdate';

interface UserSessionContextType {
  userSessionCustom: any;
  setUserSession: (session: any) => void;
  loading: boolean;
}

const UserSessionContext = createContext<UserSessionContextType | undefined>(
  undefined
);

export const UserSessionProvider = ({
  children
}: {
  children: React.ReactNode;
}) => {
  const [userSessionCustom, setUserSessionState] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchUserSession = async () => {
      if (typeof window !== 'undefined') {
        // Always check localStorage first for cross-tab compatibility
        let serializedSession: any = localStorage.getItem('access') || '';

        // If not in localStorage, check sessionStorage as fallback
        if (!serializedSession) {
          const status = localStorage.getItem('isSave') || '';
          if (status === 'true') {
            serializedSession = localStorage.getItem('access') || '';
          } else {
            serializedSession = sessionStorage.getItem('access') || '';
          }
        }

        try {
          if (serializedSession) {
            const deserializedSession = JSON.parse(serializedSession);
            // Only set the session if it has valid data
            if (
              deserializedSession &&
              typeof deserializedSession === 'object'
            ) {
              setUserSessionState(deserializedSession);
            } else {
              setUserSessionState(null);
            }
          } else {
            setUserSessionState(null);
          }
        } catch (error) {
          // If parsing fails, clear the session
          setUserSessionState(null);
        } finally {
          setLoading(false);
        }
      }
    };

    // Fetch session data immediately without delay
    fetchUserSession();

    // Listen for storage changes to sync session across tabs
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'access' || e.key === 'tid' || e.key === 'isSave') {
        // If access is cleared (logout), immediately clear the session
        if (e.key === 'access' && (e.newValue === null || e.newValue === '')) {
          setUserSessionState(null);
          setLoading(false);
        } else {
          fetchUserSession();
        }
      }
    };

    window.addEventListener('storage', handleStorageChange);
    // this tab changed the stored session (e.g. a new profile photo): read it again
    const handleSessionUpdated = () => fetchUserSession();
    window.addEventListener(SESSION_UPDATED, handleSessionUpdated);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener(SESSION_UPDATED, handleSessionUpdated);
    };
  }, []);

  const setUserSession = (session: any) => {
    if (typeof window !== 'undefined') {
      // Always store in localStorage for cross-tab compatibility
      localStorage.setItem('access', JSON.stringify(session));

      // Also store in sessionStorage as backup based on isSave flag
      const status = localStorage.getItem('isSave') || '';
      if (status === 'true') {
        localStorage.setItem('access', JSON.stringify(session));
      } else {
        sessionStorage.setItem('access', JSON.stringify(session));
      }
    }
    setUserSessionState(session);
  };

  const contextValue: UserSessionContextType = {
    userSessionCustom,
    setUserSession,
    loading
  };

  return (
    <UserSessionContext.Provider value={contextValue}>
      {children}
    </UserSessionContext.Provider>
  );
};

export const useUserSession = () => {
  const context = useContext(UserSessionContext);
  if (!context) {
    throw new Error('useUserSession must be used within a UserSessionProvider');
  }
  return context;
};
