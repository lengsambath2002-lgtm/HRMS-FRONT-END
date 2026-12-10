import ihttps from './ihttp';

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
  bizplayId: string,
  requestBody: {
    month: number;
    year: number;
    monthlyLimitHours: number;
  }
) => {
  const response = await ihttps.put(
    `/admin/overtime_balance/user/${bizplayId}`,
    requestBody
  );
  return response.data;
};

// Initialize overtime balance (month/year + job type limits)
export const initializeOvertimeBalance = async (requestBody: {
  year: number;
  month: number;
  swMonthlyLimitHours: number;
  nonSwMonthlyLimitHours: number;
}) => {
  const response = await ihttps.post(`/admin/overtime_balance/initialize`, {
    requestBody
  });
  return response.data;
};
