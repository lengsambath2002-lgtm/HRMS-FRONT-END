import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import ErrorPage from '@/app/error/page';
import { useSelector } from 'react-redux';
import { RootState } from '@/app/service/Redux/store/store';
import { useUserSession } from '@/backend/BizWeb/UserSession';
import LoadingModal from '@/app/loading/page';
import { getSession } from '@/backend/ihttp';
import { showToast } from '@/backend/leaveManage';
import { useSessionManagement } from '@/backend/userSessionLMS';

const ProtectedRoute = (WrappedComponent: any) => {
  const ComponentWithAuth = (props: any) => {
    const [authenticated, setAuthenticated] = useState(false);
    const [errorModalOpen, setErrorModalOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const router = useRouter();
    const session = useSelector((state: RootState) => state.usersLMS.session); // Redux session state
    const { userSessionCustom, loading: sessionLoading } = useUserSession(); // Custom hook session

    useEffect(() => {
      const checkAuthentication = async () => {
        try {
          // Wait for session to be loaded from localStorage/sessionStorage
          if (sessionLoading) {
            return; // Still loading, don't do anything yet
          }

          // Add a small delay to ensure localStorage/sessionStorage is fully accessible
          // For cross-tab scenarios, we might need a bit more time
          await new Promise((resolve) => setTimeout(resolve, 200));

          // Check if user has a token in localStorage
          let token =
            typeof window !== 'undefined' ? localStorage.getItem('tid') : null;

          // Also check if there's session data in localStorage/sessionStorage
          const status =
            typeof window !== 'undefined'
              ? localStorage.getItem('isSave') || ''
              : '';
          let serializedSession: any;
          if (status === 'true') {
            serializedSession =
              typeof window !== 'undefined'
                ? localStorage.getItem('access') || ''
                : '';
          } else {
            serializedSession =
              typeof window !== 'undefined'
                ? sessionStorage.getItem('access') || ''
                : '';
          }

          let hasSessionData = false;
          try {
            if (serializedSession) {
              const deserializedSession = JSON.parse(serializedSession);
              hasSessionData = !!deserializedSession;
            }
          } catch (error) {
            // Invalid JSON, treat as no session data
            hasSessionData = false;
          }

          // If we don't have authentication data yet, try one more time after a short delay
          if (!token && !hasSessionData && !userSessionCustom) {
            await new Promise((resolve) => setTimeout(resolve, 300));

            // Re-check authentication data
            token =
              typeof window !== 'undefined'
                ? localStorage.getItem('tid')
                : null;

            if (status === 'true') {
              serializedSession =
                typeof window !== 'undefined'
                  ? localStorage.getItem('access') || ''
                  : '';
            } else {
              serializedSession =
                typeof window !== 'undefined'
                  ? sessionStorage.getItem('access') || ''
                  : '';
            }

            try {
              if (serializedSession) {
                const deserializedSession = JSON.parse(serializedSession);
                hasSessionData = !!deserializedSession;
              }
            } catch (error) {
              hasSessionData = false;
            }
          }

          // If we have any authentication data, set as authenticated
          if (userSessionCustom || token || hasSessionData) {
            setAuthenticated(true);
            // Don't redirect to home page - let the user stay on their current page
            // Only call getSession if we don't already have userSessionCustom
            if (!userSessionCustom) {
              await getSession();
            }
          } else {
            // If no authentication data found, check if we're on a protected route
            // and redirect to signin only if we're not already there
            const currentPath = window.location.pathname;
            if (currentPath !== '/signin' && currentPath !== '/signup') {
              setAuthenticated(false);
              router.push('/signin');
            } else {
              // If we're on signin or signup page, just set as not authenticated
              setAuthenticated(false);
            }
          }
        } catch (error) {
          showToast(`Error fetching session: ${error}`);
        } finally {
          setIsLoading(false);
        }
      };

      checkAuthentication();
    }, [userSessionCustom, sessionLoading, router]);

    const handleCloseErrorModal = () => {
      setErrorModalOpen(false);
    };

    return (
      <>
        {/* <ErrorPage isOpen={errorModalOpen} onClose={handleCloseErrorModal} /> */}
        <LoadingModal isOpen={errorModalOpen} onClose={handleCloseErrorModal} />

        {/* Show loading while checking authentication */}
        {isLoading || sessionLoading ? (
          <div className="flex min-h-screen items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-gray-900"></div>
          </div>
        ) : (
          /* Render wrapped component if authenticated */
          authenticated && <WrappedComponent {...props} />
        )}
      </>
    );
  };

  ComponentWithAuth.displayName = `WithAuth(${getDisplayName(
    WrappedComponent
  )})`;

  return ComponentWithAuth;
};

const getDisplayName = (WrappedComponent: any) => {
  return WrappedComponent.displayName || WrappedComponent.name || 'Component';
};

export default ProtectedRoute;
