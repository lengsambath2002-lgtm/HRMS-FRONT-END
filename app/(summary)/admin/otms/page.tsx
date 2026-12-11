'use client';
import RequestReview from '@/components/requests/RequestReview';

/** Overtime requests to review (HR and managers). */
export default function Page() {
  return <RequestReview kind="overtime" />;
}
