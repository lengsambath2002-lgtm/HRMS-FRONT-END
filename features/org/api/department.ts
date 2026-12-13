import ihttps from '@/lib/api/ihttp';

export const getDepartmentOrganization = (request: any) => {
  return ihttps.get(`admin/department/organization/${request}`);
};

export const findAllDepartment = async () => {
  return ihttps.get(`admin/department/organization/findAllDepartment`);
};
