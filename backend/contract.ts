import ihttps from './ihttp';

export const getAllContract = async () => {
  return ihttps.get(`admin/user_management/getAllContract`);
};
