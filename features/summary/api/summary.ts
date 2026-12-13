import ihttps, { initializeSession } from '@/lib/api/ihttp';

export const getSummary = async (year: number) => {
  await initializeSession(); // Initializes session
  return ihttps.get(`summary?year=${year}`);
};

export const getOvertimeBalance = async (request: any) => {
  await initializeSession();
  return ihttps.get(
    `summary/overtime_balance?month=${request.month}&year=${request.year}`
  );
};

//Calculates annual leave penalty based on late check-ins, early check-outs and missed scans within a date range
export const calculateAnnualLeavePenalty = async (
  startDate: string,
  endDate: string
) => {
  await initializeSession();
  return ihttps.get(
    `summary/attendance-penalty?startDate=${startDate}&endDate=${endDate}`
  );
};
