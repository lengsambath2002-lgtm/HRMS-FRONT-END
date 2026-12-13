'use client';
import RequestReview from '@/features/requests/components/RequestReview';

/** Overtime requests to review (HR and managers). */
export default function Page() {
  return <RequestReview kind="overtime" />;
}
