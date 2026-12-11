'use client';
import RequestReview from '@/components/requests/RequestReview';

/** Leave requests to review (HR and managers). */
export default function Page() {
  return <RequestReview kind="leave" />;
}
