'use client';
/**
 * Request (phone tab and side menu): everything the employee sent, leave, overtime and HR's forms, in one
 * list with a kind filter (?doc=leave|overtime|forms).
 */
import MyRequests from '@/features/requests/components/MyRequests';

export default function MyRequestsHub() {
  return <MyRequests />;
}
