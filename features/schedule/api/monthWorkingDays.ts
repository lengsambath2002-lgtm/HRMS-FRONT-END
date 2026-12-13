import ihttps from '@/lib/api/ihttp';

export interface MonthWorkingDaysRecord {
  year: number;
  month: number;
  workingDays: number;
  id?: number;
}

// list all months working days
export const getMonthWorkingDays = () => {
  return ihttps.get(`admin/month-working-days`);
};

// get by year and months
export const getMonthWorkingDaysByYearAndMonth = (
  year: number,
  month: number
) => {
  return ihttps.get(`admin/month-working-days/year/${year}/month/${month}`);
};
/** Returns working days configuration for each month of the given year */
export const getMonthWorkingDaysByYear = (year: number) => {
  return ihttps.get(`admin/month-working-days/year/${year}`);
};

// Set working days for a month. Working days must be 1-31. Use for both create and update.
export const setMonthWorkingDays = (
  year: number,
  month: number,
  workingDays: number
) => {
  return ihttps.put(
    `admin/month-working-days/year/${year}/month/${month}?workingDays=${workingDays}`
  );
};

//delete working days for a month revert to default 22
export const deleteMonthWorkingDays = (year: number, month: number) => {
  return ihttps.delete(`admin/month-working-days/year/${year}/month/${month}`);
};

/** Batch: create/update multiple months for one year. Body: { year, months: [{ month, workingDays }, ...] }. */
export const setMonthWorkingDaysBatch = (
  year: number,
  months: { month: number; workingDays: number }[]
) => {
  return ihttps.put(`admin/month-working-days/batch`, { year, months });
};
