'use client';
import { RouteSkeleton } from '@/components/ui/skeletons';

// While a signed-in page opens: a skeleton shaped like that page (components/ui/skeletons).
export default function Loading() {
  return <RouteSkeleton />;
}
