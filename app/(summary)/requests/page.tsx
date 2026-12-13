'use client';
import { Suspense } from 'react';
import MyRequestsHub from '@/features/requests/components/MyRequestsHub';

export default function MyRequestsPage() {
  // MyRequestsHub reads ?type=, which Next.js needs inside a Suspense boundary
  return (
    <Suspense fallback={null}>
      <MyRequestsHub />
    </Suspense>
  );
}
