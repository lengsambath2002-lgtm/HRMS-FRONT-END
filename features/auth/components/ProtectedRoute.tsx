import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import ErrorPage from '@/components/modal/ErrorModal';
import { useSelector } from 'react-redux';
import { RootState } from '@/app/service/Redux/store/store';
import { useUserSession } from '@/features/auth/api/UserSession';
import LoadingModal from '@/components/modal/LoadingModal';
import { getSession } from '@/lib/api/ihttp';
import { showToast } from '@/features/leave/api/leaveManage';
import { useSessionManagement } from '@/features/auth/api/userSessionLMS';
import { RouteSkeleton } from '@/components/ui/skeletons';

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

          // localStorage / sessionStorage are synchronous: no need to wait before reading them (a fixed
          // 200 ms wait here delayed every page). If nothing is found, the check below retries once.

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
          // the page's skeleton below the top bar, instead of a spinner on a blank screen
          <div className="h-screen overflow-hidden pt-[calc(4rem+env(safe-area-inset-top))]">
            <RouteSkeleton />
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
