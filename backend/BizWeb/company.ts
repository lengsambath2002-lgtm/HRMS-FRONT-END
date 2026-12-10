import ihttp, { api } from './inteceptor';

// List company
export const companyList = () => {
  return api.get(`api/v1/companies/allCompanies`);
};
