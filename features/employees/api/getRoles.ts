import ihttps from '@/lib/api/ihttp';

export const getRoles = async () => {
  return ihttps.get(`admin/user_management/get/roles`);
};
export const getPositions = async () => {
  return ihttps.get(`/summary/positions`);
};
