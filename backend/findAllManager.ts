import ihttps from './ihttp';

export const getAllManagerAdmin = async () => {
  return ihttps.get(`admin/manage-user/findAlluserManager`);
};
