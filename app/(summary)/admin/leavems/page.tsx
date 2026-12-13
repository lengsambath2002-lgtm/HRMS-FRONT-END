'use client';
import RequestReview from '@/features/requests/components/RequestReview';

/** Leave requests to review (HR and managers). */
export default function Page() {
  return <RequestReview kind="leave" />;
}
