import ihttps from '@/lib/api/ihttp';

export const findAllDepartment = async () => {
  return ihttps.get(`admin/department/organization/findAllDepartment`);
};
