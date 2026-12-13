import ihttps from '@/lib/api/ihttp';

// Get all users overtime balance by month and year
export const getAllUsersOvertimeBalances = async (
  month: number,
  year: number
) => {
  const response = await ihttps.get(
    `/admin/overtime_balance/users?month=${month}&year=${year}`
  );
  return response.data;
};

// Update overtime balance monthly limit for employee
export const updateOvertimeBalance = async (
  loginId: string,
  requestBody: {
    month: number;
    year: number;
    monthlyLimitHours: number;
  }
) => {
  const response = await ihttps.put(
    `/admin/overtime_balance/user/${loginId}`,
    requestBody
  );
  return response.data;
};

// Initialize overtime balance (month/year + job type limits)
export const initializeOvertimeBalance = async (requestBody: {
  year?: number;
  month?: number;
  /** Instead of year/month: the period (YYYY-MM-DD); each month inside it gets its own limit. */
  startDate?: string;
  endDate?: string;
  /** Monthly limit per job type code for this month. */
  limitsByJobType: Record<string, number>;
}) => {
  const response = await ihttps.post(
    `/admin/overtime_balance/initialize`,
    requestBody
  );
  return response.data;
};

/** Active employees with no record in a started month: { started, missing: names[] }. */
export const missingOvertimePeople = async (year: number, month: number) => {
  const response = await ihttps.get(`/admin/overtime_balance/missing`, {
    params: { year, month }
  });
  return response.data?.payload as { started: boolean; missing: string[] };
};

/** Remove the company's overtime balances for one month (to start it again). */
export const deleteOvertimeMonth = async (year: number, month: number) => {
  const response = await ihttps.delete(
    `/admin/overtime_balance/${year}/${month}`
  );
  return response.data;
};
