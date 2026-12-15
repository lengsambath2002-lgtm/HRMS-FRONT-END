import ihttps from '@/lib/api/ihttp';
import { viaBootstrap } from '@/lib/api/bootstrap';

/**
 * The signed-in user's approvers for a kind of request. Approval workflows can differ per type,
 * so overtime screens must ask for OVERTIME (the backend checks approvers against the same type).
 */
export const getApprover = (requestType: 'LEAVE' | 'OVERTIME' = 'LEAVE') => {
  const own = () =>
    ihttps.get(`summary/getManagerApprover?requestType=${requestType}`);
  // the page load's /v1/me/bootstrap carries the LEAVE approvers (the header asks on every page)
  return requestType === 'LEAVE' ? viaBootstrap('approvers', own) : own();
};
