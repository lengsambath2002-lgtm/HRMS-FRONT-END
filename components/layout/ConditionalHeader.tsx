'use client';

import { usePathname } from 'next/navigation';
import Header from './header';

export default function ConditionalHeader() {
  const pathname = usePathname();

  // Hide header on terms and conditions page
  if (pathname === '/term_and_conditions' || pathname === '/attendance-scan') {
    return null;
  }

  return <Header />;
}
