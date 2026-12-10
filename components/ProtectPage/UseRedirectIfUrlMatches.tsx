import { useRouter } from 'next/router';
import { useEffect } from 'react';

const UseRedirectIfUrlMatches = () => {
  const router = useRouter();

  // Make by sarayuth

  useEffect(() => {
    const current_url = window.location.href;
    if (current_url === 'http://localhost:3001/') {
      router.push('/login');
    } else {
      router.push('http://localhost:3000/');
    }
  }, [router]);
};

export default UseRedirectIfUrlMatches;
