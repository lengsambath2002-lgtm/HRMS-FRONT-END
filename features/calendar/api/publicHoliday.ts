import ihttps from '@/lib/api/ihttp';

// Sync public holidays by year (year as query param per API)
export const syncPublicHoliday = async (year: number) => {
  return ihttps.post(`/public_holidays/sync`, null, {
    params: { year }
  });
};
