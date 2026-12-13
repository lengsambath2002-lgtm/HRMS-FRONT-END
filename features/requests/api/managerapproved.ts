import ihttps from '@/lib/api/ihttp';

/**
 * The signed-in user's approvers for a kind of request. Approval workflows can differ per type,
 * so overtime screens must ask for OVERTIME (the backend checks approvers against the same type).
 */
export const getApprover = (requestType: 'LEAVE' | 'OVERTIME' = 'LEAVE') => {
  return ihttps.get(`summary/getManagerApprover?requestType=${requestType}`);
};
