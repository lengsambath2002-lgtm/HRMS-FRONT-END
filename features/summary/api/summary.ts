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

/** GET /v1/me/home: the dashboard's data in one call (each part null when it fails). */
export type HomeData = {
  /** payload of GET /summary?year */
  summary: any;
  /** payload of GET /summary/overtime_balance?month&year (null when there is no record) */
  overtimeBalance: any;
  /** payload of GET /summary/attendance-penalty */
  penalty: any[] | null;
  /** payload of GET /v1/checkin/me */
  checkinToday: any;
  /** active announcements (HR admins who are not managers: all of them) */
  announcements: any[] | null;
  /** today's team leave (the old team-calendar shape: user, startDate, endDate, leaveTypeName, shifts) */
  teamLeave: any[] | null;
};

export const getHome = async (params: {
  year: number;
  month: number;
  monthYear: number;
  penaltyFrom: string;
  penaltyTo: string;
  from: string;
  to: string;
  dvsn_CD?: string;
}) => {
  await initializeSession();
  const query: Record<string, string | number> = { ...params };
  if (!params.dvsn_CD) delete query.dvsn_CD;
  return ihttps.get<{ payload: HomeData }>('v1/me/home', { params: query });
};
