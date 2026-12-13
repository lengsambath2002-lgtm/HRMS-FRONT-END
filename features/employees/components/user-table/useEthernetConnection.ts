import { useEffect, useState } from 'react';

// Custom hook to detect local network connection
export const useEthernetConnection = (type: string) => {
  const [isEthernet, setIsEthernet] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Only check connection for attendance tab
    if (type !== 'attendance') {
      setIsEthernet(false);
      setIsLoading(false);
      return;
    }

    const checkConnection = async () => {
      try {
        // Check if user is on company network by verifying IP address
        try {
          const response = await fetch('https://api.ipify.org?format=json');
          const data = await response.json();
          const userIP = data.ip;

          // Get company LAN IP from environment variable
          const companyLAN = process.env.NEXT_PUBLIC_COMPANY_LAN;
          const companyLAN2 = process.env.NEXT_PUBLIC_COMPANY_LAN2;

          // Check if IP matches company network
          const isCompanyNetwork = companyLAN ? userIP === companyLAN : false;
          const isCompanyNetwork2 = companyLAN2
            ? userIP === companyLAN2
            : false;
          setIsEthernet(isCompanyNetwork || isCompanyNetwork2);
        } catch (ipError) {
          setIsEthernet(false);
        }
      } catch (error) {
        setIsEthernet(false);
      } finally {
        setIsLoading(false);
      }
    };

    // Check only once when component mounts
    checkConnection();
  }, [type]);

  return { isEthernet, isLoading };
};
