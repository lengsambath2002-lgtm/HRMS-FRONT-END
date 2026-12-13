import ihttps from '@/lib/api/ihttp';

// Get all holidays
export const getAllHolidays = async (startDate: string, endDate: string) => {
  return ihttps.get(`/holidays/get/all/holidays`, {
    params: {
      start_date: startDate,
      end_date: endDate
    }
  });
};

// Sync public holidays by year (year as query param per API)
export const syncPublicHoliday = async (year: number) => {
  return ihttps.post(`/public_holidays/sync`, null, {
    params: { year }
  });
};
