import ihttps from '@/lib/api/ihttp';

export const getAllContract = async () => {
  return ihttps.get(`admin/user_management/getAllContract`);
};
