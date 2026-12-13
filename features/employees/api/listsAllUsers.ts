import ihttps from '@/lib/api/ihttp';

export const listAllUsers = async (role: any) => {
  if (!role) throw new Error('Role is required');
  return ihttps.get(`admin/user_management/get/all/user/role/${role}`);
};
