'use client';
import { PageSkeleton } from '@/components/ui/skeletons';

// While a sign-in or sign-up page opens.
export default function Loading() {
  return <PageSkeleton kind="auth" />;
}
